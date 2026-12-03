from __future__ import annotations

from typing import Any, Dict, List

from pymongo.database import Database

from ..repositories.call_repository import CallRepository
from ..repositories.improvement_repository import ImprovementRepository


class EscalationService:
    def __init__(self, db: Database) -> None:
        self.calls = CallRepository(db)
        self.improvements = ImprovementRepository(db)

    def create_escalation(
        self,
        *,
        user_id: str,
        session_id: str,
        reason: str,
        conversation_summary: str,
        priority: str = "medium",
        failure_type: str = "human_escalation",
        user_intent: str = "unknown",
        expected_result: str = "Task resolved autonomously",
        actual_result: str = "Escalated to human operator",
    ) -> Dict[str, Any]:
        escalation = self.calls.create_escalation(
            user_id=user_id,
            session_id=session_id,
            reason=reason,
            conversation_summary=conversation_summary,
            priority=priority,
        )
        self.improvements.log_failure(
            session_id=session_id,
            failure_type=failure_type,
            user_intent=user_intent,
            expected_result=expected_result,
            actual_result=actual_result,
            sanitized_context={
                "reason": reason,
                "priority": priority,
                "summary": conversation_summary[:300],
            },
        )
        return escalation

    def list_escalations(self, user_id: str) -> List[Dict[str, Any]]:
        return self.calls.list_escalations(user_id=user_id)

    def mark_reviewed(self, escalation_id: str, user_id: str) -> Dict[str, Any]:
        return self.calls.resolve_escalation(escalation_id=escalation_id, user_id=user_id)
