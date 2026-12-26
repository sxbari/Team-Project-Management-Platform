"""Task lists, editing, assignment, work submission and review."""
from django.http import JsonResponse
from django.utils import timezone

from .helpers import ApiError, body, endpoint, instant, member, notify, number, record, task_access, text
from .models import Task


def task_info(task):
    return {
        "id": task.id, "task_name": task.task_name, "description": task.description,
        "team_id": task.team_id, "team_name": task.team.team_name,
        "project_id": task.project_id, "project_name": task.project.name if task.project else None,
        "created_by": task.created_by_id, "created_at": task.created_at,
        "assigned_to": task.assigned_to_id,
        "assigned_to_username": task.assigned_to.username if task.assigned_to else None,
        "deadline": task.deadline, "priority": task.priority,
        "status": task.status, "completed_at": task.completed_at,
    }


def task_list(rows, legacy=False):
    items = [task_info(t) for t in rows.select_related("team", "assigned_to", "project")]
    return JsonResponse(items, safe=False) if legacy else JsonResponse({"tasks": items})


def mine(request):
    teams = request.user.memberships.filter(status="approved", team__is_active=True)
    return Task.objects.filter(assigned_to=request.user, team_id__in=teams.values("team_id"))


@endpoint("GET")
def my_tasks(request):
    return task_list(mine(request).order_by("deadline", "id"))


@endpoint("GET")
def task_history(request):
    return task_list(mine(request).filter(status="completed").order_by("-completed_at"))


@endpoint("GET")
def team_tasks(request, team_id):
    return task_list(member(request, team_id).team.tasks.order_by("deadline", "id"))


@endpoint("GET")
def team_assigned_tasks(request, team_id):
    team = member(request, team_id, leader=True).team
    return task_list(team.tasks.filter(created_by=request.user).order_by("deadline"))


def set_assignee(task, uid):
    if uid is not None and not task.team.memberships.filter(user_id=number(uid), status="approved").exists():
        raise ApiError("Select an approved team member.")
    task.assigned_to_id = uid


def write_task(request, task, data):
    creating = task.pk is None
    previous = task.assigned_to_id
    if task.status in ("review", "completed"):
        raise ApiError("Review or reopen this task before editing it.", 409)
    if creating or "task_name" in data:
        task.task_name = text(data, "task_name", 150)
    if creating or "description" in data:
        task.description = text(data, "description")
    if creating or "deadline" in data:
        task.deadline = instant(data.get("deadline"))
    if "priority" in data:
        if data["priority"] not in ("low", "medium", "high"):
            raise ApiError("Invalid priority.")
        task.priority = data["priority"]
    if "project_id" in data:
        pid = data["project_id"]
        if pid is not None and not task.team.projects.filter(pk=number(pid)).exists():
            raise ApiError("Select a project in this team.")
        task.project_id = pid
    if "assigned_to" in data:
        set_assignee(task, data["assigned_to"])
    task.save()
    action = "created" if creating else "updated"
    record(task.team, request.user, action, f"{request.user.username} {action} {task}.", task)
    if previous != task.assigned_to_id:
        notify(task.team, request.user, "Task assigned", f"{task.team} assigned you {task}.", [task.assigned_to_id])
        notify(task.team, request.user, "Assignment changed", f"You are no longer assigned to {task}.", [previous])
    elif not creating:
        notify(task.team, request.user, "Task updated", f"{request.user.username} updated {task}.", [previous])
    return JsonResponse(task_info(task), status=201 if creating else 200)


@endpoint("GET", "POST")
def assigned_tasks_list_create(request):
    # Keep the original endpoint and apply the same rules as the team board.
    if request.method == "GET":
        return task_list(mine(request).order_by("deadline"), legacy=True)
    data = body(request)
    team = member(request, data.get("team_id"), leader=True).team
    data.setdefault("assigned_to", request.user.id)
    return write_task(request, Task(team=team, created_by=request.user), data)


@endpoint("POST")
def create_team_task(request, team_id):
    team = member(request, team_id, leader=True).team
    return write_task(request, Task(team=team, created_by=request.user), body(request))


@endpoint("GET")
def task_detail(request, task_id):
    task, leader = task_access(request, task_id)
    submissions = task.submissions.select_related("submitted_by").order_by("-submitted_at")
    return JsonResponse({**task_info(task), "is_leader": leader, "submissions": [
        {"id": sub.id, "submitted_by": sub.submitted_by_id, "username": sub.submitted_by.username,
         "description": sub.description, "submitted_at": sub.submitted_at,
         "review_status": sub.review_status, "feedback": sub.feedback}
        for sub in submissions
    ]})


@endpoint("PUT")
def update_task(request, task_id):
    task, _ = task_access(request, task_id, leader=True)
    return write_task(request, task, body(request))


@endpoint("POST")
def assign_task(request, task_id):
    task, _ = task_access(request, task_id, leader=True)
    data = body(request)
    if "user_id" not in data:
        raise ApiError("A user ID or null is required.")
    return write_task(request, task, {"assigned_to": data["user_id"]})


@endpoint("POST")
def update_task_status(request, task_id):
    task, leader = task_access(request, task_id)
    if not leader and task.assigned_to_id != request.user.id:
        raise ApiError("Only the assignee or leader may change status.", 403)
    status = body(request).get("status")
    if status not in ("pending", "inprogress"):
        raise ApiError("Use submission and review to complete work.")
    if task.status == "review" or (task.status == "completed" and not leader):
        raise ApiError("This task is waiting for a leader's decision.", 409)
    task.status = status
    task.completed_at = None
    task.save(update_fields=["status", "completed_at"])
    record(task.team, request.user, "status", f"{request.user.username} moved {task} to {task.get_status_display()}.", task)
    return JsonResponse(task_info(task))


@endpoint("POST")
def submit_task(request, task_id):
    task, _ = task_access(request, task_id)
    if task.assigned_to_id != request.user.id:
        raise ApiError("Only the assignee may submit work.", 403)
    if task.status not in ("pending", "inprogress"):
        raise ApiError("This task has already been submitted.", 409)
    submission = task.submissions.create(submitted_by=request.user, description=text(body(request), "description", 5000))
    task.status = "review"
    task.save(update_fields=["status"])
    record(task.team, request.user, "submitted", f"{request.user.username} submitted {task}.", task)
    notify(task.team, request.user, "Review needed", f"{task} is ready for review in {task.team}.", leaders=True)
    return JsonResponse({"id": submission.id, "review_status": submission.review_status}, status=201)


@endpoint("POST")
def review_task_submission(request, task_id):
    task, _ = task_access(request, task_id, leader=True)
    data = body(request)
    decision = data.get("review_status")
    if decision not in ("approved", "rejected"):
        raise ApiError("Choose approve or request changes.")
    sub = task.submissions.get(pk=number(data.get("submission_id")), review_status="pending")
    sub.feedback = text(data, "feedback", 5000, required=decision == "rejected")
    sub.review_status = decision
    sub.save(update_fields=["feedback", "review_status"])
    task.status = "completed" if decision == "approved" else "inprogress"
    task.completed_at = timezone.now() if decision == "approved" else None
    task.save(update_fields=["status", "completed_at"])
    record(task.team, request.user, decision, f"{request.user.username} {decision} the submission for {task}.", task)
    notify(task.team, request.user, "Work approved" if decision == "approved" else "Changes requested",
           f"{task} · {sub.feedback or task.team.team_name}", [sub.submitted_by_id])
    return JsonResponse({"id": sub.id, "review_status": decision, "feedback": sub.feedback})
