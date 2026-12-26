"""Session authentication and account endpoints."""
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import IntegrityError
from django.http import JsonResponse
from django.middleware.csrf import get_token

from .helpers import ApiError, body, endpoint, text


@endpoint("GET", public=True)
def csrf_token_view(request):
    return JsonResponse({"csrfToken": get_token(request)})


@endpoint("POST", public=True)
def register(request):
    data = body(request)
    username = text(data, "username", 150)
    email = text(data, "email", 254).lower()
    password = data.get("password")
    if not isinstance(password, str) or not password or len(password) > 1024:
        raise ApiError("Enter a password of up to 1024 characters.")
    user = User(username=username, email=email)
    if User.objects.filter(email__iexact=email).exists():
        raise ApiError("That email is already registered.", 409)
    try:
        user.full_clean(exclude=["password"])
        validate_password(password, user)
        user.set_password(password)
        user.save()
    except ValidationError as exc:
        raise ApiError(" ".join(exc.messages))
    except IntegrityError:
        raise ApiError("That username is taken.", 409)
    return JsonResponse({"message": "Account created."}, status=201)


@endpoint("POST", public=True)
def login_view(request):
    data = body(request)
    password = data.get("password")
    if not isinstance(password, str) or not password or len(password) > 1024:
        raise ApiError("Enter your password.")
    user = authenticate(request, username=text(data, "username", 150), password=password)
    if not user:
        raise ApiError("Incorrect username or password.", 401)
    login(request, user)
    return JsonResponse(profile(user))


def profile(user):
    return {"id": user.id, "username": user.username, "email": user.email}


@endpoint("GET")
def current_user(request):
    return JsonResponse(profile(request.user))


@endpoint("POST")
def logout_user(request):
    logout(request)
    return JsonResponse({"message": "Signed out."})
