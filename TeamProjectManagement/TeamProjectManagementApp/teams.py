"""Teams, membership requests, projects and activity."""
from django.db import IntegrityError
from django.http import JsonResponse
from django.utils import timezone

from .helpers import ApiError, body, endpoint, member, notify, number, record, text
from .models import Membership, Project, Team


def team_info(team):
    return {"team_id": team.id, "team_name": team.team_name,
            "team_description": team.description, "created_at": team.created_at}


def person(membership):
    return {"id": membership.id, "user_id": membership.user_id,
            "username": membership.user.username, "role": membership.role.lower(),
            "joined_at": membership.joined_at, "status": membership.status}


@endpoint("GET", "POST", public=True)
def team_list_create(request):
    if request.method == "GET":
        return JsonResponse(list(Team.objects.filter(is_active=True).values()), safe=False)
    if not request.user.is_authenticated:
        raise ApiError("Sign in to create a team.", 401)
    data = body(request)
    team = Team.objects.create(team_name=text(data, "team_name", 100),
                               description=text(data, "description"))
    Membership.objects.create(user=request.user, team=team, role="leader", status="approved")
    record(team, request.user, "created", f"{request.user.username} created the team.")
    return JsonResponse(team_info(team), status=201)


@endpoint("GET")
def my_teams(request):
    rows = request.user.memberships.filter(status="approved", team__is_active=True).select_related("team")
    return JsonResponse({"teams": [
        {**team_info(row.team), "role": row.role.lower(), "joined_at": row.joined_at}
        for row in rows.order_by("team__team_name")
    ]})


@endpoint("GET")
def explore_teams(request):
    active = request.user.memberships.filter(status__in=["approved", "pending"])
    teams = Team.objects.filter(is_active=True).exclude(pk__in=active.values("team_id"))
    return JsonResponse({"teams": [team_info(team) for team in teams.order_by("team_name")]})


@endpoint("GET")
def my_requests(request):
    rows = request.user.memberships.exclude(role__iexact="leader").exclude(status="left")
    return JsonResponse({"requests": [
        {"id": row.pk, "team_id": row.team_id, "team_name": row.team.team_name, "status": row.status}
        for row in rows.select_related("team").order_by("-id")
    ]})


def apply_to_team(request, team_id):
    team = Team.objects.get(pk=number(team_id), is_active=True)
    try:
        row = Membership.objects.create(team=team, user=request.user)
    except IntegrityError:
        raise ApiError("You've already joined or have a pending request.", 409)
    notify(team, request.user, "Join request", f"{request.user.username} wants to join {team}.", leaders=True)
    return JsonResponse(person(row), status=201)


@endpoint("POST")
def send_request(request):
    return apply_to_team(request, body(request).get("team_id"))


@endpoint("GET", "POST")
def team_membership_list_create(request, team_id):
    if request.method == "POST":
        return apply_to_team(request, team_id)
    team = member(request, team_id, leader=True).team
    return JsonResponse(list(team.memberships.values()), safe=False)


@endpoint("GET", "PUT")
def team_data(request, team_id):
    access = member(request, team_id, leader=request.method == "PUT")
    team = access.team
    if request.method == "PUT":
        data = body(request)
        team.team_name = text(data, "team_name", 100)
        team.description = text(data, "description")
        team.save()
        record(team, request.user, "updated", f"{request.user.username} updated the team.")
    return JsonResponse({**team_info(team), "role": access.role.lower()})


@endpoint("GET")
def team_members(request, team_id):
    team = member(request, team_id).team
    rows = team.memberships.filter(status="approved").select_related("user").order_by("user__username")
    return JsonResponse({"details": [person(row) for row in rows]})


@endpoint("GET")
def team_join_requests(request, team_id):
    team = member(request, team_id, leader=True).team
    rows = team.memberships.filter(status="pending").select_related("user").order_by("id")
    return JsonResponse({"requests": [person(row) for row in rows]})


def decide(request, membership_id, decision):
    row = Membership.objects.select_for_update().get(pk=number(membership_id))
    team = member(request, row.team_id, leader=True).team
    if row.status != "pending":
        raise ApiError("This request has already been handled.", 409)
    row.status = decision
    row.joined_at = timezone.now()
    row.save(update_fields=["status", "joined_at"])
    record(team, request.user, decision,
           f"{request.user.username} {decision} the request from {row.user.username}.")
    notify(team, request.user, f"Request {decision}",
           f"Your request to join {team} was {decision}.", [row.user_id])
    return JsonResponse(person(row))


@endpoint("POST")
def approve_join_request(request, membership_id):
    return decide(request, membership_id, "approved")


@endpoint("POST")
def reject_join_request(request, membership_id):
    return decide(request, membership_id, "rejected")


def leave(request, row):
    if row.role.lower() == "leader":
        raise ApiError("A leader must stay with their team.")
    team = row.team
    if team.tasks.filter(assigned_to=row.user, status="review").exists():
        raise ApiError("Review this member's submissions before removing them or leaving.", 409)
    team.tasks.filter(assigned_to=row.user).exclude(status="completed").update(assigned_to=None)
    row.status = "left"
    row.save(update_fields=["status"])
    record(team, request.user, "left", f"{row.user.username} left the team.")
    notify(team, request.user, "Team membership", f"You are no longer a member of {team}.", [row.user_id])
    return JsonResponse({"message": "Membership ended."})


@endpoint("POST")
def member_leave(request, team_id):
    return leave(request, member(request, team_id))


@endpoint("POST")
def remove_team_member(request, team_id, membership_id):
    team = member(request, team_id, leader=True).team
    row = team.memberships.get(pk=number(membership_id), status="approved")
    return leave(request, row)


@endpoint("GET")
def team_activity(request, team_id):
    team = member(request, team_id).team
    entries = team.activities.select_related("user").order_by("-created_at", "-id")
    return JsonResponse({"activities": [
        {"id": entry.id, "username": entry.user.username if entry.user else None,
         "task_id": entry.task_id, "description": entry.description,
         "action": entry.action, "created_at": entry.created_at}
        for entry in entries[:200]
    ]})


def project_info(project):
    return {"id": project.id, "name": project.name, "description": project.description}


@endpoint("GET", "POST")
def projects(request, team_id):
    team = member(request, team_id, leader=request.method == "POST").team
    if request.method == "GET":
        return JsonResponse({"projects": [project_info(p) for p in team.projects.order_by("name")]})
    data = body(request)
    project = team.projects.create(name=text(data, "name", 100),
                                   description=text(data, "description", required=False))
    record(team, request.user, "project_created", f"{request.user.username} created {project}.")
    return JsonResponse(project_info(project), status=201)


@endpoint("PUT", "DELETE")
def project_detail(request, project_id):
    project = Project.objects.get(pk=number(project_id))
    team = member(request, project.team_id, leader=True).team
    if request.method == "DELETE":
        record(team, request.user, "project_removed", f"{request.user.username} removed {project}.")
        project.delete()  # SET_NULL keeps every task on the team board.
        return JsonResponse({"message": "Project removed. Tasks kept."})
    data = body(request)
    project.name = text(data, "name", 100)
    project.description = text(data, "description", required=False)
    project.save()
    record(team, request.user, "project_updated", f"{request.user.username} updated {project}.")
    return JsonResponse(project_info(project))
