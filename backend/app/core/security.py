from __future__ import annotations

import hashlib
import hmac
import secrets
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from typing import Any, Deque, Dict, Optional

import jwt
from fastapi import Depends, Header, Request

from ..config import Settings, get_settings
from ..database import get_database
from .exceptions import AuthenticationError, AuthorizationError, FridayError


def hash_secret(plain: str) -> str:
    salt = secrets.token_bytes(16)
    derived = hashlib.scrypt(
        plain.encode("utf-8"),
        salt=salt,
        n=2**14,
        r=8,
        p=1,
        dklen=32,
    )
    return f"scrypt${salt.hex()}${derived.hex()}"


def verify_secret(plain: str, stored_hash: str) -> bool:
    try:
        scheme, salt_hex, hash_hex = stored_hash.split("$", 2)
        if scheme != "scrypt":
            return False
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(hash_hex)
        derived = hashlib.scrypt(
            plain.encode("utf-8"),
            salt=salt,
            n=2**14,
            r=8,
            p=1,
            dklen=32,
        )
        return hmac.compare_digest(derived, expected)
    except Exception:
        return False


def create_access_token(
    user_id: str,
    email: str,
    settings: Optional[Settings] = None,
) -> str:
    cfg = settings or get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "email": email,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=cfg.jwt_exp_minutes)).timestamp()),
    }
    return jwt.encode(payload, cfg.jwt_secret, algorithm=cfg.jwt_algorithm)


def decode_access_token(
    token: str,
    settings: Optional[Settings] = None,
) -> Dict[str, Any]:
    cfg = settings or get_settings()
    try:
        return jwt.decode(
            token,
            cfg.jwt_secret,
            algorithms=[cfg.jwt_algorithm],
        )
    except jwt.ExpiredSignatureError as exc:
        raise AuthenticationError("Access token has expired.") from exc
    except jwt.InvalidTokenError as exc:
        raise AuthenticationError("Invalid authentication token.") from exc


def get_current_user(
    authorization: Optional[str] = Header(default=None),
    db: Any = Depends(get_database),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise AuthenticationError("Missing Bearer authentication token.")
    token = authorization.split(" ", 1)[1].strip()
    payload = decode_access_token(token, settings=settings)
    user_id = payload.get("sub")
    if not user_id:
        raise AuthenticationError("Invalid token subject.")

    from bson import ObjectId

    try:
        oid = ObjectId(user_id)
    except Exception as exc:
        raise AuthenticationError("Malformed user identifier in token.") from exc

    user = db["users"].find_one({"_id": oid})
    if not user:
        raise AuthenticationError("Authenticated user no longer exists.")
    return user


def resolve_user_role(
    user: Dict[str, Any],
    settings: Optional[Settings] = None,
) -> str:
    cfg = settings or get_settings()
    email = str(user.get("email") or "").strip().lower()
    if user.get("role") == "admin" or (email and email in cfg.admin_email_set):
        return "admin"
    return "user"


def require_admin(
    current_user: Dict[str, Any] = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> Dict[str, Any]:
    if resolve_user_role(current_user, settings=settings) != "admin":
        raise AuthorizationError(
            "Administrator access is required for this resource."
        )
    return current_user


class InMemoryRateLimiter:
    """Lightweight sliding-window rate limiter keyed by client IP + path."""

    def __init__(self, max_requests: int = 90, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)

    def check(self, key: str) -> None:
        now = time.monotonic()
        q = self._hits[key]
        cutoff = now - self.window_seconds
        while q and q[0] < cutoff:
            q.popleft()
        if len(q) >= self.max_requests:
            raise FridayError(
                "Rate limit exceeded. Please wait briefly before retrying.",
                code="RATE_LIMITED",
                status_code=429,
            )
        q.append(now)


rate_limiter = InMemoryRateLimiter()


def enforce_rate_limit(request: Request) -> None:
    client_host = request.client.host if request.client else "unknown"
    rate_limiter.check(f"{client_host}:{request.url.path}")
