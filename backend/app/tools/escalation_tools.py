from __future__ import annotations

from typing import Any, Dict

from pymongo.database import Database

from ..services.escalation_service import EscalationService


def tool_create_escalation(
    db: Database,
    *,
    user_id: str,
    session_id: str,
    reason: str,
    conversation_summary: str,
    priority: str = "medium",
) -> Dict[str, Any]:
    service = EscalationService(db)
    created = service.create_escalation(
        user_id=user_id,
        session_id=session_id,
        reason=reason,
        conversation_summary=conversation_summary,
        priority=priority,
    )
    return {
        "id": str(created["_id"]),
        "session_id": created["session_id"],
        "reason": created["reason"],
        "priority": created["priority"],
        "status": created["status"],
        "created_at": created["created_at"].isoformat(),
    }
