from __future__ import annotations

from typing import Any, Dict, List

from fastapi import APIRouter, Depends, status

from ...core.security import get_current_user
from ...database import get_database
from ...models.improvement import (
    AgentConfigVersionResponse,
    ImprovementProposalResponse,
    ProposalReviewRequest,
    RollbackRequest,
)
from ...services.improvement_service import ImprovementService

router = APIRouter(prefix="/api/evolution", tags=["evolution"])


def _serialize_proposal(doc: Dict[str, Any]) -> ImprovementProposalResponse:
    return ImprovementProposalResponse(
        id=str(doc["_id"]),
        title=doc["title"],
        description=doc["description"],
        failure_cluster=doc["failure_cluster"],
        proposed_change=doc["proposed_change"],
        generated_tests=doc.get("generated_tests", []),
        validation_status=doc["validation_status"],
        approval_status=doc["approval_status"],
        version=doc["version"],
        operator_note=doc.get("operator_note", ""),
        created_at=doc["created_at"],
        approved_at=doc.get("approved_at"),
    )


def _serialize_version(doc: Dict[str, Any]) -> AgentConfigVersionResponse:
    return AgentConfigVersionResponse(
        id=str(doc["_id"]),
        version=doc["version"],
        configuration=doc["configuration"],
        active=bool(doc.get("active", False)),
        created_at=doc["created_at"],
        approved_by=doc.get("approved_by", "system"),
    )


@router.get("/failures")
def list_failures(
    _current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> Dict[str, List[Dict[str, Any]]]:
    items = ImprovementService(db).list_failures()
    return {
        "failures": [
            {
                "id": str(f["_id"]),
                "session_id": f["session_id"],
                "failure_type": f["failure_type"],
                "user_intent": f["user_intent"],
                "expected_result": f["expected_result"],
                "actual_result": f["actual_result"],
                "sanitized_context": f.get("sanitized_context", {}),
                "created_at": f["created_at"].isoformat(),
            }
            for f in items
        ]
    }


@router.get("/proposals", response_model=List[ImprovementProposalResponse])
def list_proposals(
    _current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> List[ImprovementProposalResponse]:
    return [_serialize_proposal(p) for p in ImprovementService(db).list_proposals()]


@router.post(
    "/analyze",
    response_model=ImprovementProposalResponse,
    status_code=status.HTTP_201_CREATED,
)
def analyze_failures(
    _current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> ImprovementProposalResponse:
    proposal = ImprovementService(db).generate_proposal_from_failures()
    return _serialize_proposal(proposal)


@router.post(
    "/proposals/{proposal_id}/approve",
    response_model=ImprovementProposalResponse,
)
def approve_proposal(
    proposal_id: str,
    payload: ProposalReviewRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> ImprovementProposalResponse:
    updated = ImprovementService(db).approve_proposal(
        proposal_id=proposal_id,
        operator_note=payload.operator_note,
        approved_by=current_user["email"],
    )
    return _serialize_proposal(updated)


@router.post(
    "/proposals/{proposal_id}/reject",
    response_model=ImprovementProposalResponse,
)
def reject_proposal(
    proposal_id: str,
    payload: ProposalReviewRequest,
    _current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> ImprovementProposalResponse:
    updated = ImprovementService(db).reject_proposal(
        proposal_id=proposal_id,
        operator_note=payload.operator_note,
    )
    return _serialize_proposal(updated)


@router.get("/versions", response_model=List[AgentConfigVersionResponse])
def list_versions(
    _current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> List[AgentConfigVersionResponse]:
    return [_serialize_version(v) for v in ImprovementService(db).list_versions()]


@router.post("/rollback", response_model=AgentConfigVersionResponse)
def rollback_version(
    payload: RollbackRequest,
    _current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> AgentConfigVersionResponse:
    restored = ImprovementService(db).rollback(payload.version)
    return _serialize_version(restored)
