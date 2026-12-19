from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict

from fastapi import APIRouter

from ...config import get_settings
from ...database import check_database_health

router = APIRouter(prefix="/api", tags=["health"])


@router.api_route("/health", methods=["GET", "HEAD"])
def health_check() -> Dict[str, Any]:
    settings = get_settings()
    db_status = check_database_health()
    gemini_configured = bool(settings.gemini_api_key)

    overall_status = (
        "healthy"
        if db_status["connected"] and gemini_configured
        else "degraded_configuration"
    )

    return {
        "status": overall_status,
        "service": settings.app_name,
        "environment": settings.app_env,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "database": db_status,
        "gemini": {
            "configured": gemini_configured,
            "model": settings.gemini_model,
            "detail": (
                "GEMINI_API_KEY configured."
                if gemini_configured
                else "GEMINI_API_KEY is not configured."
            ),
        },
        "voice": {
            "provider": "web_speech_api",
            "gemini_live_ready": False,
        },
    }
