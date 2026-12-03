from __future__ import annotations

from typing import Any, Dict, List

from fastapi import APIRouter, Depends

from ...core.security import get_current_user
from ...database import get_database
from ...repositories.call_repository import CallRepository

router = APIRouter(prefix="/api/conversations", tags=["conversations"])


def _serialize_conversation(c: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": str(c["_id"]),
        "session_id": c["session_id"],
        "language": c.get("language", "Hinglish"),
        "status": c.get("status", "active"),
        "messages": c.get("messages", []),
        "started_at": c["started_at"].isoformat(),
        "updated_at": c["updated_at"].isoformat(),
    }


@router.get("")
def list_conversations(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> Dict[str, List[Dict[str, Any]]]:
    repo = CallRepository(db)
    items = repo.list_conversations(user_id=str(current_user["_id"]))
    return {"conversations": [_serialize_conversation(c) for c in items]}


@router.get("/{session_id}")
def get_conversation(
    session_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> Dict[str, Any]:
    repo = CallRepository(db)
    c = repo.get_conversation_by_session(
        session_id=session_id,
        user_id=str(current_user["_id"]),
    )
    return _serialize_conversation(c)
