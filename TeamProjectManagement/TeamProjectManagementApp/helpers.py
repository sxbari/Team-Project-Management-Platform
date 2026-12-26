"""Small pieces shared by the JSON views. All permissions are checked on the server."""
import json
from functools import wraps

from django.core.exceptions import ObjectDoesNotExist
from django.db import transaction
from django.http import JsonResponse
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from .models import ActivityLog, Membership, Notification, Task, Team


class ApiError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def endpoint(*methods, public=False):
    """Reject unsupported requests and roll back related writes together on error."""
    def decorate(view):
        @wraps(view)
        def handle(request, *args, **kwargs):
            try:
                if request.method not in methods:
                    raise ApiError("Method not allowed.", 405)
                if not public and not request.user.is_authenticated:
                    raise ApiError("Please sign in.", 401)
                if request.method == "GET":
                    return view(request, *args, **kwargs)
                with transaction.atomic():
                    return view(request, *args, **kwargs)
            except ApiError as exc:
                return JsonResponse({"error": str(exc)}, status=exc.status)
            except ObjectDoesNotExist:
                return JsonResponse({"error": "Record not found."}, status=404)
        return handle
    return decorate


def body(request):
    try:
        data = json.loads(request.body)
    except (ValueError, UnicodeError):
        raise ApiError("Enter a valid JSON object.")
    if not isinstance(data, dict):
        raise ApiError("A JSON object is required.")
    return data


def text(data, key, limit=500, required=True):
    value = data.get(key, "")
    label = key.replace("_", " ").capitalize()
    if not isinstance(value, str) or (required and not value.strip()):
        raise ApiError(f"{label} is required.")
    if len(value.strip()) > limit:
        raise ApiError(f"{label} must be at most {limit} characters.")
    return value.strip()


def number(value):
    if type(value) is not int or not 0 < value < 2**63:
        raise ApiError("Invalid record ID.")
    return value


def instant(value):
    try:
        parsed = parse_datetime(value) if isinstance(value, str) else None
    except (ValueError, OverflowError):
        parsed = None
    if parsed is None:
        raise ApiError("Enter a valid date and time.")
    return timezone.make_aware(parsed) if timezone.is_naive(parsed) else parsed


def member(request, team_id, leader=False):
    team = Team.objects.get(pk=number(team_id), is_active=True)
    membership = Membership.objects.filter(team=team, user=request.user, status="approved").first()
    if not membership:
        raise ApiError("Approved team membership required.", 403)
    if leader and membership.role.lower() != "leader":
        raise ApiError("Only a team leader can do this.", 403)
    return membership


def task_access(request, task_id, leader=False):
    query = Task.objects.all()
    if request.method != "GET":
        query = query.select_for_update()
    task = query.get(pk=number(task_id))
    access = member(request, task.team_id, leader)
    return task, access.role.lower() == "leader"


def record(team, user, action, description, task=None):
    ActivityLog.objects.create(team=team, user=user, action=action, description=description, task=task)


def notify(team, actor, title, message, recipients=None, leaders=False):
    if recipients is None:
        members = team.memberships.filter(status="approved")
        if leaders:
            members = members.filter(role__iexact="leader")
        recipients = members.values_list("user_id", flat=True)
    Notification.objects.bulk_create([
        Notification(user_id=uid, team=team, title=title[:200], message=message)
        for uid in set(recipients) if uid and uid != actor.id
    ])
