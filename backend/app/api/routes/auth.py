from __future__ import annotations

from typing import Any, Dict

from fastapi import APIRouter, Depends, status

from ...config import Settings, get_settings
from ...core.exceptions import AuthenticationError
from ...core.security import (
    create_access_token,
    enforce_rate_limit,
    get_current_user,
    hash_secret,
    resolve_user_role,
    verify_secret,
)
from ...database import get_database
from ...models.user import (
    AuthTokenResponse,
    UserLoginRequest,
    UserPreferencesUpdate,
    UserProfileResponse,
    UserRegisterRequest,
)
from ...repositories.user_repository import UserRepository

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _serialize_user(
    doc: Dict[str, Any], settings: Settings | None = None
) -> UserProfileResponse:
    role = resolve_user_role(doc, settings=settings)
    return UserProfileResponse(
        id=str(doc["_id"]),
        name=doc["name"],
        email=doc["email"],
        phone=doc.get("phone", ""),
        role="admin" if role == "admin" else "user",
        preferred_language=doc.get("preferred_language", "Hinglish"),
        preferences=doc.get("preferences", {}),
        has_completed_welcome_sequence=bool(
            doc.get("has_completed_welcome_sequence", True)
        ),
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


@router.post(
    "/register",
    response_model=AuthTokenResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(enforce_rate_limit)],
)
def register(
    payload: UserRegisterRequest,
    db: Any = Depends(get_database),
    settings: Settings = Depends(get_settings),
) -> AuthTokenResponse:
    repo = UserRepository(db)
    assigned_role = (
        "admin" if payload.email.strip().lower() in settings.admin_email_set else "user"
    )
    user = repo.create_user(
        name=payload.name,
        email=payload.email,
        phone=payload.phone,
        password_hash=hash_secret(payload.password),
        pin_hash=hash_secret(payload.pin),
        preferred_language=payload.preferred_language,
        role=assigned_role,
    )
    token = create_access_token(str(user["_id"]), user["email"], settings=settings)
    return AuthTokenResponse(
        access_token=token, user=_serialize_user(user, settings=settings)
    )


@router.post(
    "/login",
    response_model=AuthTokenResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
def login(
    payload: UserLoginRequest,
    db: Any = Depends(get_database),
    settings: Settings = Depends(get_settings),
) -> AuthTokenResponse:
    repo = UserRepository(db)
    user = repo.find_by_email(payload.email)
    if not user or not verify_secret(payload.password, user.get("password_hash", "")):
        raise AuthenticationError("Invalid email or password.")
    token = create_access_token(str(user["_id"]), user["email"], settings=settings)
    return AuthTokenResponse(
        access_token=token, user=_serialize_user(user, settings=settings)
    )


@router.get("/me", response_model=UserProfileResponse)
def me(
    current_user: Dict[str, Any] = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> UserProfileResponse:
    return _serialize_user(current_user, settings=settings)


@router.patch("/preferences", response_model=UserProfileResponse)
def update_preferences(
    payload: UserPreferencesUpdate,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
    settings: Settings = Depends(get_settings),
) -> UserProfileResponse:
    repo = UserRepository(db)
    updated = repo.update_preferences(
        str(current_user["_id"]), payload.model_dump(exclude_none=True)
    )
    return _serialize_user(updated, settings=settings)


@router.post("/welcome-complete", response_model=UserProfileResponse)
def complete_welcome_sequence(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
    settings: Settings = Depends(get_settings),
) -> UserProfileResponse:
    repo = UserRepository(db)
    updated = repo.mark_welcome_completed(str(current_user["_id"]))
    return _serialize_user(updated, settings=settings)
