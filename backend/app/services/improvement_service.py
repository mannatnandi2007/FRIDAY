from __future__ import annotations

from collections import Counter
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field
from pymongo.database import Database

from ..core.exceptions import ValidationDomainError
from ..repositories.improvement_repository import ImprovementRepository
from .gemini_service import GeminiService


class RegressionCaseSchema(BaseModel):
    input: str
    expected_behavior: str


class GeneratedProposalSchema(BaseModel):
    title: str
    description: str
    failure_cluster: str
    system_tone: str
    hinglish_normalization_hint: str
    rag_top_k: int = Field(default=4, ge=2, le=8)
    regression_cases: List[RegressionCaseSchema] = Field(default_factory=list)


class ImprovementService:
    """Controlled Evolution Engine: proposes, tests, and awaits human approval before activation."""

    def __init__(
        self,
        db: Database,
        gemini_service: Optional[GeminiService] = None,
    ) -> None:
        self.db = db
        self.repo = ImprovementRepository(db)
        self.gemini = gemini_service or GeminiService()

    def list_failures(self) -> List[Dict[str, Any]]:
        return self.repo.list_failures()

    def list_proposals(self) -> List[Dict[str, Any]]:
        return self.repo.list_proposals()

    def list_versions(self) -> List[Dict[str, Any]]:
        return self.repo.list_versions()

    def run_regression_validation(
        self,
        proposed_change: Dict[str, Any],
        test_cases: List[Dict[str, Any]],
    ) -> tuple[str, List[Dict[str, Any]]]:
        """Deterministic validation suite ensuring guardrails and config invariants hold."""
        results: List[Dict[str, Any]] = []
        all_passed = True

        # Invariant 1: confirmation guardrail must never be disabled
        guardrail_ok = bool(proposed_change.get("require_confirmation_for_mutations", True))
        results.append(
            {
                "name": "Mutation confirmation guardrail invariant",
                "passed": guardrail_ok,
            }
        )
        if not guardrail_ok:
            all_passed = False

        # Invariant 2: rag_top_k must stay bounded
        top_k = int(proposed_change.get("rag_top_k", 4))
        top_k_ok = 2 <= top_k <= 8
        results.append(
            {
                "name": "RAG top_k safe window check",
                "passed": top_k_ok,
            }
        )
        if not top_k_ok:
            all_passed = False

        # Validate generated regression cases are well-formed
        for idx, case in enumerate(test_cases[:5], start=1):
            has_prompt = bool(str(case.get("input", "")).strip())
            has_expected = bool(str(case.get("expected_behavior", "")).strip())
            ok = has_prompt and has_expected
            results.append(
                {
                    "name": f"Generated case #{idx}: {case.get('input', '')[:48]}",
                    "passed": ok,
                }
            )
            if not ok:
                all_passed = False

        return ("passed" if all_passed else "failed"), results

    def generate_proposal_from_failures(self) -> Dict[str, Any]:
        failures = self.repo.list_failures(limit=30)
        if not failures:
            raise ValidationDomainError(
                "No recorded failures available to analyze yet."
            )

        cluster_counts = Counter(f.get("failure_type", "unknown") for f in failures)
        top_cluster, _count = cluster_counts.most_common(1)[0]

        sanitized_summary = [
            {
                "failure_type": f.get("failure_type"),
                "user_intent": f.get("user_intent"),
                "expected_result": f.get("expected_result"),
                "actual_result": f.get("actual_result"),
            }
            for f in failures[:10]
        ]

        system_instruction = (
            "You are FRIDAY's controlled Evolution Analyzer. Inspect sanitized failure patterns "
            "and propose a safe configuration update (never code changes, never disabling confirmations) "
            "plus concrete regression test cases."
        )
        prompt = (
            f"Top failure cluster: {top_cluster}\n"
            f"Sanitized failures:\n{sanitized_summary}\n\n"
            "Return JSON with title, description, failure_cluster, system_tone, "
            "hinglish_normalization_hint, rag_top_k (2-8), and regression_cases "
            "(each with 'input' and 'expected_behavior')."
        )

        parsed, _, _ = self.gemini.generate_structured_json(
            prompt=prompt,
            schema_model=GeneratedProposalSchema,
            system_instruction=system_instruction,
        )

        proposed_change = {
            "system_tone": parsed["system_tone"],
            "hinglish_enabled": True,
            "hinglish_normalization_hint": parsed["hinglish_normalization_hint"],
            "require_confirmation_for_mutations": True,
            "rag_top_k": parsed["rag_top_k"],
        }

        cases = parsed.get("regression_cases") or [
            {
                "input": "Book slot tomorrow at 4 PM",
                "expected_behavior": "Check availability and request explicit confirmation",
            }
        ]
        validation_status, test_results = self.run_regression_validation(
            proposed_change, cases
        )

        existing_versions = self.repo.list_versions()
        next_version = f"v1.0.{len(existing_versions)}"

        return self.repo.create_proposal(
            title=parsed["title"],
            description=parsed["description"],
            failure_cluster=parsed["failure_cluster"],
            proposed_change=proposed_change,
            generated_tests=test_results,
            validation_status=validation_status,
            version=next_version,
        )

    def approve_proposal(
        self, *, proposal_id: str, operator_note: str, approved_by: str
    ) -> Dict[str, Any]:
        return self.repo.approve_proposal(
            proposal_id=proposal_id,
            operator_note=operator_note,
            approved_by=approved_by,
        )

    def reject_proposal(self, *, proposal_id: str, operator_note: str) -> Dict[str, Any]:
        return self.repo.reject_proposal(
            proposal_id=proposal_id,
            operator_note=operator_note,
        )

    def rollback(self, version: str) -> Dict[str, Any]:
        return self.repo.rollback_version(version)
