from __future__ import annotations

from typing import Any, Dict, List

from fastapi import APIRouter, Depends, status

from ...core.security import get_current_user
from ...database import get_database
from ...models.conversation import EscalationCreateRequest, EscalationResponse
from ...services.escalation_service import EscalationService

router = APIRouter(prefix="/api/escalations", tags=["escalations"])


def _serialize(doc: Dict[str, Any]) -> EscalationResponse:
    return EscalationResponse(
        id=str(doc["_id"]),
        user_id=doc["user_id"],
        session_id=doc["session_id"],
        reason=doc["reason"],
        conversation_summary=doc["conversation_summary"],
        priority=doc.get("priority", "medium"),
        status=doc["status"],
        created_at=doc["created_at"],
        resolved_at=doc.get("resolved_at"),
    )


@router.get("", response_model=List[EscalationResponse])
def list_escalations(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> List[EscalationResponse]:
    items = EscalationService(db).list_escalations(user_id=str(current_user["_id"]))
    return [_serialize(doc) for doc in items]


@router.post(
    "",
    response_model=EscalationResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_escalation(
    payload: EscalationCreateRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> EscalationResponse:
    created = EscalationService(db).create_escalation(
        user_id=str(current_user["_id"]),
        session_id=payload.session_id,
        reason=payload.reason,
        conversation_summary=payload.conversation_summary,
        priority=payload.priority,
    )
    return _serialize(created)


@router.post("/{escalation_id}/review", response_model=EscalationResponse)
def review_escalation(
    escalation_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> EscalationResponse:
    updated = EscalationService(db).mark_reviewed(
        escalation_id=escalation_id,
        user_id=str(current_user["_id"]),
    )
    return _serialize(updated)
