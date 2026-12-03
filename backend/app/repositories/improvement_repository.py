from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from bson import ObjectId
from pymongo import DESCENDING
from pymongo.database import Database

from ..core.exceptions import NotFoundError, ValidationDomainError


class ImprovementRepository:
    def __init__(self, db: Database) -> None:
        self.failures = db["failures"]
        self.improvements = db["improvements"]
        self.agent_configs = db["agent_configs"]

    def log_failure(
        self,
        *,
        session_id: str,
        failure_type: str,
        user_intent: str,
        expected_result: str,
        actual_result: str,
        sanitized_context: Dict[str, Any],
    ) -> Dict[str, Any]:
        now = datetime.now(timezone.utc)
        doc = {
            "session_id": session_id,
            "failure_type": failure_type,
            "user_intent": user_intent,
            "expected_result": expected_result,
            "actual_result": actual_result,
            "sanitized_context": sanitized_context,
            "created_at": now,
        }
        res = self.failures.insert_one(doc)
        return self.failures.find_one({"_id": res.inserted_id}) or doc

    def list_failures(self, limit: int = 50) -> List[Dict[str, Any]]:
        return list(self.failures.find().sort("created_at", DESCENDING).limit(limit))

    def create_proposal(
        self,
        *,
        title: str,
        description: str,
        failure_cluster: str,
        proposed_change: Dict[str, Any],
        generated_tests: List[Dict[str, Any]],
        validation_status: str,
        version: str,
    ) -> Dict[str, Any]:
        now = datetime.now(timezone.utc)
        doc = {
            "title": title,
            "description": description,
            "failure_cluster": failure_cluster,
            "proposed_change": proposed_change,
            "generated_tests": generated_tests,
            "validation_status": validation_status,
            "approval_status": "pending",
            "version": version,
            "operator_note": "",
            "created_at": now,
            "approved_at": None,
        }
        res = self.improvements.insert_one(doc)
        return self.improvements.find_one({"_id": res.inserted_id}) or doc

    def list_proposals(self, limit: int = 50) -> List[Dict[str, Any]]:
        return list(self.improvements.find().sort("created_at", DESCENDING).limit(limit))

    def get_proposal(self, proposal_id: str) -> Dict[str, Any]:
        if not ObjectId.is_valid(proposal_id):
            raise NotFoundError("Invalid proposal ID.")
        doc = self.improvements.find_one({"_id": ObjectId(proposal_id)})
        if not doc:
            raise NotFoundError("Improvement proposal not found.")
        return doc

    def approve_proposal(
        self,
        *,
        proposal_id: str,
        operator_note: str,
        approved_by: str,
    ) -> Dict[str, Any]:
        proposal = self.get_proposal(proposal_id)
        if proposal["validation_status"] != "passed":
            raise ValidationDomainError(
                "Only proposals with passing regression tests can be approved."
            )
        if proposal["approval_status"] == "approved":
            raise ValidationDomainError("Proposal has already been approved.")

        now = datetime.now(timezone.utc)
        self.improvements.update_one(
            {"_id": proposal["_id"]},
            {
                "$set": {
                    "approval_status": "approved",
                    "operator_note": operator_note.strip(),
                    "approved_at": now,
                }
            },
        )

        # Activate new configuration version atomically while preserving history
        self.agent_configs.update_many({"active": True}, {"$set": {"active": False}})
        version = proposal["version"]
        existing_ver = self.agent_configs.find_one({"version": version})
        if existing_ver:
            self.agent_configs.update_one(
                {"_id": existing_ver["_id"]},
                {
                    "$set": {
                        "active": True,
                        "configuration": proposal["proposed_change"],
                        "approved_by": approved_by,
                    }
                },
            )
        else:
            self.agent_configs.insert_one(
                {
                    "version": version,
                    "configuration": proposal["proposed_change"],
                    "active": True,
                    "created_at": now,
                    "approved_by": approved_by,
                }
            )
        return self.get_proposal(proposal_id)

    def reject_proposal(self, proposal_id: str, operator_note: str) -> Dict[str, Any]:
        proposal = self.get_proposal(proposal_id)
        self.improvements.update_one(
            {"_id": proposal["_id"]},
            {
                "$set": {
                    "approval_status": "rejected",
                    "operator_note": operator_note.strip(),
                }
            },
        )
        return self.get_proposal(proposal_id)

    def ensure_baseline_config(self) -> Dict[str, Any]:
        active = self.agent_configs.find_one({"active": True})
        if active:
            return active
        any_cfg = self.agent_configs.find_one(sort=[("created_at", DESCENDING)])
        if any_cfg:
            self.agent_configs.update_one({"_id": any_cfg["_id"]}, {"$set": {"active": True}})
            return self.agent_configs.find_one({"_id": any_cfg["_id"]}) or any_cfg

        now = datetime.now(timezone.utc)
        baseline = {
            "version": "v1.0.0",
            "configuration": {
                "system_tone": "calm, concise, empathetic executive assistant",
                "hinglish_enabled": True,
                "require_confirmation_for_mutations": True,
                "rag_top_k": 4,
            },
            "active": True,
            "created_at": now,
            "approved_by": "system_baseline",
        }
        res = self.agent_configs.insert_one(baseline)
        return self.agent_configs.find_one({"_id": res.inserted_id}) or baseline

    def list_versions(self) -> List[Dict[str, Any]]:
        self.ensure_baseline_config()
        return list(self.agent_configs.find().sort("created_at", DESCENDING))

    def rollback_version(self, version: str) -> Dict[str, Any]:
        target = self.agent_configs.find_one({"version": version})
        if not target:
            raise NotFoundError(f"Configuration version '{version}' was not found.")
        self.agent_configs.update_many({"active": True}, {"$set": {"active": False}})
        self.agent_configs.update_one({"_id": target["_id"]}, {"$set": {"active": True}})
        return self.agent_configs.find_one({"_id": target["_id"]}) or target
