"""Task discussion, private downloads, meeting schedule and personal inbox."""
from pathlib import Path

from django.core.exceptions import ValidationError
from django.core.validators import URLValidator
from django.db import transaction
from django.http import FileResponse, JsonResponse
from django.urls import reverse

from .helpers import ApiError, body, endpoint, instant, member, notify, number, record, task_access, text
from .models import Attachment, Meeting


def comment_info(comment):
    return {"id": comment.id, "username": comment.user.username if comment.user else "Former user",
            "content": comment.content, "created_at": comment.created_at}


@endpoint("GET", "POST")
def task_comments(request, task_id):
    task, _ = task_access(request, task_id)
    if request.method == "GET":
        rows = task.comments.select_related("user").order_by("created_at")
        return JsonResponse({"comments": [comment_info(row) for row in rows]})
    row = task.comments.create(user=request.user, content=text(body(request), "content", 3000))
    record(task.team, request.user, "comment", f"{request.user.username} commented on {task}.", task)
    notify(task.team, request.user, "New comment", f"{request.user.username} commented on {task}.",
           [task.assigned_to_id, task.created_by_id])
    return JsonResponse(comment_info(row), status=201)


def file_info(row):
    return {"id": row.id, "uploaded_by": row.uploaded_by_id,
            "username": row.uploaded_by.username if row.uploaded_by else "Former user",
            "file_name": Path(row.file.name).name, "uploaded_at": row.uploaded_at,
            "url": reverse("delete_attachment", args=[row.pk])}


@endpoint("GET", "POST")
def task_attachments(request, task_id):
    task, _ = task_access(request, task_id)
    if request.method == "GET":
        rows = task.attachments.select_related("uploaded_by").order_by("-uploaded_at")
        return JsonResponse({"attachments": [file_info(row) for row in rows]})
    upload = request.FILES.get("file")
    if not upload or not upload.size or upload.size > 10 * 1024 * 1024:
        raise ApiError("Choose a nonempty file up to 10 MB.")
    attachment = task.attachments.create(uploaded_by=request.user, file=upload)
    record(task.team, request.user, "upload", f"{request.user.username} uploaded a file to {task}.", task)
    return JsonResponse(file_info(attachment), status=201)


@endpoint("GET", "DELETE")
def delete_attachment(request, attachment_id):
    attachment = Attachment.objects.get(pk=number(attachment_id))
    task, leader = task_access(request, attachment.task_id)
    if request.method == "GET":
        try:
            stream = attachment.file.open("rb")
        except FileNotFoundError:
            raise ApiError("File missing from storage.", 404)
        return FileResponse(stream, as_attachment=True, filename=Path(attachment.file.name).name,
                            content_type="application/octet-stream")
    if not leader and attachment.uploaded_by_id != request.user.id:
        raise ApiError("Only the uploader or a leader may remove this file.", 403)
    stored = attachment.file
    attachment.delete()
    transaction.on_commit(lambda: stored.delete(save=False))
    record(task.team, request.user, "file_removed", f"{request.user.username} removed a file from {task}.", task)
    return JsonResponse({"message": "File deleted."})


@endpoint("GET")
def user_notifications(request):
    rows = request.user.notifications.order_by("-created_at", "-id")
    return JsonResponse({"notifications": list(rows.values(
        "id", "team_id", "title", "message", "is_read", "created_at"
    ))})


@endpoint("POST")
def mark_notification_read(request, notification_id=None):
    rows = request.user.notifications
    if notification_id is not None:
        notification = rows.get(pk=number(notification_id))
        rows = rows.filter(pk=notification.id)
    return JsonResponse({"updated": rows.filter(is_read=False).update(is_read=True)})


@endpoint("DELETE")
def delete_notification(request, notification_id):
    request.user.notifications.get(pk=number(notification_id)).delete()
    return JsonResponse({"message": "Notification removed."})


def meeting_info(meeting):
    return {"id": meeting.id, "team_id": meeting.team_id, "title": meeting.title,
            "description": meeting.description, "scheduled_at": meeting.scheduled_at,
            "meeting_link": meeting.meeting_link, "created_by": meeting.created_by_id, "status": meeting.status}


def save_meeting(request, meeting, data):
    new = meeting.pk is None
    if new or "title" in data:
        meeting.title = text(data, "title", 200)
    if "description" in data:
        meeting.description = text(data, "description", 2000, required=False)
    if new or "scheduled_at" in data:
        meeting.scheduled_at = instant(data.get("scheduled_at"))
    if "meeting_link" in data:
        link = data["meeting_link"] or ""
        if link:
            try:
                URLValidator(schemes=["https", "http"])(link)
            except (ValidationError, TypeError):
                raise ApiError("Enter a valid http or https meeting link.")
            if len(link) > 200:
                raise ApiError("Link must be at most 200 characters.")
        meeting.meeting_link = link or None
    if "status" in data:
        if data["status"] not in ("scheduled", "completed", "cancelled"):
            raise ApiError("Invalid meeting status.")
        meeting.status = data["status"]
    meeting.save()
    action = "scheduled" if new else ("updated" if meeting.status == "scheduled" else meeting.status)
    record(meeting.team, request.user, "meeting", f"{request.user.username} {action} {meeting.title}.")
    notify(meeting.team, request.user, f"Meeting {action}", f"{meeting.title} · {meeting.team}")
    return JsonResponse(meeting_info(meeting), status=201 if new else 200)


@endpoint("GET", "POST")
def team_meetings(request, team_id):
    team = member(request, team_id, leader=request.method == "POST").team
    if request.method == "GET":
        rows = team.meetings.order_by("scheduled_at", "id")
        return JsonResponse({"meetings": [meeting_info(m) for m in rows]})
    return save_meeting(request, Meeting(team=team, created_by=request.user), body(request))


@endpoint("GET", "PUT", "DELETE")
def meeting_detail(request, meeting_id):
    meeting = Meeting.objects.get(pk=number(meeting_id))
    member(request, meeting.team_id, leader=request.method != "GET")
    if request.method == "GET":
        return JsonResponse(meeting_info(meeting))
    data = {"status": "cancelled"} if request.method == "DELETE" else body(request)
    return save_meeting(request, meeting, data)
