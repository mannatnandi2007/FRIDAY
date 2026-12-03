from __future__ import annotations

from typing import Any, Dict, List

from fastapi import APIRouter, Depends

from ...core.security import enforce_rate_limit, get_current_user
from ...database import get_database
from ...models.conversation import AgentStructuredResponse, ChatRequest
from ...repositories.call_repository import CallRepository
from ...services.agent_service import AgentService

router = APIRouter(prefix="/api/chat", tags=["chat"])


@router.post(
    "",
    response_model=AgentStructuredResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
def chat_endpoint(
    payload: ChatRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> AgentStructuredResponse:
    agent = AgentService(db)
    return agent.process_message(user=current_user, req=payload)


@router.get("/history")
def chat_history(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> Dict[str, List[Dict[str, Any]]]:
    repo = CallRepository(db)
    items = repo.list_conversations(user_id=str(current_user["_id"]))
    return {
        "conversations": [
            {
                "id": str(c["_id"]),
                "session_id": c["session_id"],
                "language": c.get("language", "Hinglish"),
                "status": c.get("status", "active"),
                "messages": c.get("messages", []),
                "started_at": c["started_at"].isoformat(),
                "updated_at": c["updated_at"].isoformat(),
            }
            for c in items
        ]
    }


@router.get("/{session_id}")
def get_chat_session(
    session_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> Dict[str, Any]:
    repo = CallRepository(db)
    c = repo.get_conversation_by_session(
        session_id=session_id,
        user_id=str(current_user["_id"]),
    )
    return {
        "id": str(c["_id"]),
        "session_id": c["session_id"],
        "language": c.get("language", "Hinglish"),
        "status": c.get("status", "active"),
        "messages": c.get("messages", []),
        "started_at": c["started_at"].isoformat(),
        "updated_at": c["updated_at"].isoformat(),
    }
