from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from bson import ObjectId
from pymongo import DESCENDING
from pymongo.database import Database

from ..core.exceptions import AuthorizationError, NotFoundError


class CallRepository:
    def __init__(self, db: Database) -> None:
        self.conversations = db["conversations"]
        self.calls = db["calls"]
        self.escalations = db["escalations"]
        self.tool_events = db["tool_events"]

    def get_or_create_conversation(
        self,
        *,
        user_id: str,
        session_id: str,
        language: str,
    ) -> Dict[str, Any]:
        existing = self.conversations.find_one({"session_id": session_id})
        if existing:
            if existing.get("user_id") != user_id:
                raise AuthorizationError("Session belongs to a different user.")
            return existing

        now = datetime.now(timezone.utc)
        doc = {
            "user_id": user_id,
            "session_id": session_id,
            "messages": [],
            "language": language,
            "started_at": now,
            "updated_at": now,
            "status": "active",
        }
        res = self.conversations.insert_one(doc)
        return self.conversations.find_one({"_id": res.inserted_id}) or doc

    def append_messages(
        self,
        *,
        user_id: str,
        session_id: str,
        new_messages: List[Dict[str, Any]],
        status: str = "active",
    ) -> Dict[str, Any]:
        now = datetime.now(timezone.utc)
        self.conversations.update_one(
            {"session_id": session_id, "user_id": user_id},
            {
                "$push": {"messages": {"$each": new_messages}},
                "$set": {"updated_at": now, "status": status},
            },
        )
        updated = self.conversations.find_one({"session_id": session_id, "user_id": user_id})
        if not updated:
            raise NotFoundError("Conversation session not found.")
        return updated

    def list_conversations(self, user_id: str, limit: int = 30) -> List[Dict[str, Any]]:
        return list(
            self.conversations.find({"user_id": user_id})
            .sort("updated_at", DESCENDING)
            .limit(limit)
        )

    def get_conversation_by_session(self, session_id: str, user_id: str) -> Dict[str, Any]:
        doc = self.conversations.find_one({"session_id": session_id})
        if not doc:
            raise NotFoundError(f"Conversation session '{session_id}' not found.")
        if doc.get("user_id") != user_id:
            raise AuthorizationError("You do not own this conversation session.")
        return doc

    def log_call_record(
        self,
        *,
        user_id: str,
        session_id: str,
        transcript: str,
        intent: str,
        resolution_status: str,
        duration: float,
        token_usage: Optional[Dict[str, int]],
        estimated_cost: Optional[float],
        latency_ms: float,
    ) -> Dict[str, Any]:
        now = datetime.now(timezone.utc)
        doc = {
            "user_id": user_id,
            "session_id": session_id,
            "transcript": transcript,
            "intent": intent,
            "resolution_status": resolution_status,
            "duration": duration,
            "token_usage": token_usage,
            "estimated_cost": estimated_cost,
            "latency_ms": latency_ms,
            "created_at": now,
        }
        res = self.calls.insert_one(doc)
        return self.calls.find_one({"_id": res.inserted_id}) or doc

    def list_calls(self, user_id: str, limit: int = 50) -> List[Dict[str, Any]]:
        return list(
            self.calls.find({"user_id": user_id})
            .sort("created_at", DESCENDING)
            .limit(limit)
        )

    def log_tool_event(
        self,
        *,
        session_id: str,
        tool_name: str,
        arguments: Dict[str, Any],
        execution_status: str,
        result: Dict[str, Any],
        latency_ms: float,
    ) -> Dict[str, Any]:
        now = datetime.now(timezone.utc)
        doc = {
            "session_id": session_id,
            "tool_name": tool_name,
            "arguments": arguments,
            "execution_status": execution_status,
            "result": result,
            "latency_ms": latency_ms,
            "created_at": now,
        }
        res = self.tool_events.insert_one(doc)
        return self.tool_events.find_one({"_id": res.inserted_id}) or doc

    def create_escalation(
        self,
        *,
        user_id: str,
        session_id: str,
        reason: str,
        conversation_summary: str,
        priority: str = "medium",
    ) -> Dict[str, Any]:
        now = datetime.now(timezone.utc)
        doc = {
            "user_id": user_id,
            "session_id": session_id,
            "reason": reason.strip(),
            "conversation_summary": conversation_summary.strip(),
            "priority": priority,
            "status": "open",
            "created_at": now,
            "resolved_at": None,
        }
        res = self.escalations.insert_one(doc)
        created = self.escalations.find_one({"_id": res.inserted_id})
        if not created:
            raise RuntimeError("Failed to verify created escalation record.")
        return created

    def list_escalations(self, user_id: str, limit: int = 50) -> List[Dict[str, Any]]:
        return list(
            self.escalations.find({"user_id": user_id})
            .sort("created_at", DESCENDING)
            .limit(limit)
        )

    def resolve_escalation(self, escalation_id: str, user_id: str) -> Dict[str, Any]:
        if not ObjectId.is_valid(escalation_id):
            raise NotFoundError("Invalid escalation ID.")
        oid = ObjectId(escalation_id)
        doc = self.escalations.find_one({"_id": oid})
        if not doc:
            raise NotFoundError("Escalation record not found.")
        if doc.get("user_id") != user_id:
            raise AuthorizationError("You do not own this escalation record.")
        now = datetime.now(timezone.utc)
        self.escalations.update_one(
            {"_id": oid, "user_id": user_id},
            {"$set": {"status": "reviewed", "resolved_at": now}},
        )
        return self.escalations.find_one({"_id": oid}) or doc
