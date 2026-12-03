from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class ProposalReviewRequest(BaseModel):
    operator_note: str = Field(default="", max_length=500)


class RollbackRequest(BaseModel):
    version: str = Field(min_length=2, max_length=40)


class ImprovementProposalResponse(BaseModel):
    id: str
    title: str
    description: str
    failure_cluster: str
    proposed_change: Dict[str, Any]
    generated_tests: List[Dict[str, Any]]
    validation_status: str
    approval_status: str
    version: str
    operator_note: str = ""
    created_at: datetime
    approved_at: Optional[datetime] = None


class AgentConfigVersionResponse(BaseModel):
    id: str
    version: str
    configuration: Dict[str, Any]
    active: bool
    created_at: datetime
    approved_by: str
