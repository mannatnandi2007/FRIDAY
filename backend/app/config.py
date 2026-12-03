from __future__ import annotations

import os
import secrets
from functools import lru_cache
from typing import List

from dotenv import load_dotenv
from pydantic import BaseModel

load_dotenv()


class Settings(BaseModel):
    app_name: str = "FRIDAY AI Backend"
    app_env: str = os.getenv("APP_ENV", "development")
    backend_port: int = int(os.getenv("BACKEND_PORT", "8000"))

    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "").strip()
    gemini_model: str = (
        os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
        or "gemini-3.5-flash-lite"
    )

    mongodb_uri: str = os.getenv("MONGODB_URI", "").strip()
    database_name: str = os.getenv("DATABASE_NAME", "friday_db").strip() or "friday_db"

    jwt_secret: str = os.getenv("JWT_SECRET", "").strip() or secrets.token_urlsafe(32)
    jwt_algorithm: str = "HS256"
    jwt_exp_minutes: int = int(os.getenv("JWT_EXP_MINUTES", "720"))

    frontend_origin: str = os.getenv("FRONTEND_ORIGIN", "http://localhost:5173")
    app_url: str = os.getenv("APP_URL", "").strip()
    admin_emails: str = os.getenv("ADMIN_EMAILS", "").strip()

    @property
    def admin_email_set(self) -> set[str]:
        raw = os.getenv("ADMIN_EMAILS", self.admin_emails)
        return {
            e.strip().lower()
            for e in raw.split(",")
            if e.strip()
        }

    @property
    def cors_origins(self) -> List[str]:
        origins = [
            o.strip().rstrip("/")
            for o in self.frontend_origin.split(",")
            if o.strip()
        ]
        for default_local in ("http://localhost:3000", "http://localhost:5173"):
            if default_local not in origins:
                origins.append(default_local)
        if self.app_url:
            cleaned = self.app_url.rstrip("/")
            if cleaned not in origins:
                origins.append(cleaned)
        return origins


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
