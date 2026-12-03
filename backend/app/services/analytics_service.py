from __future__ import annotations

import math
from typing import Any, Dict, List, Optional

from pymongo import DESCENDING
from pymongo.database import Database


def _percentile(sorted_vals: List[float], pct: float) -> Optional[float]:
    if len(sorted_vals) < 5:
        return None
    idx = int(math.ceil((pct / 100.0) * len(sorted_vals))) - 1
    idx = max(0, min(idx, len(sorted_vals) - 1))
    return round(sorted_vals[idx], 2)


class AnalyticsService:
    """Real MongoDB-backed observability and telemetry aggregator (no fabricated metrics)."""

    def __init__(self, db: Database) -> None:
        self.db = db

    def get_overview(self, user_id: str) -> Dict[str, Any]:
        calls = list(self.db["calls"].find({"user_id": user_id}).sort("created_at", DESCENDING))
        conversations_count = self.db["conversations"].count_documents({"user_id": user_id})
        escalations_count = self.db["escalations"].count_documents({"user_id": user_id})
        tool_events = list(self.db["tool_events"].find())

        total_calls = len(calls)
        successful_tasks = sum(
            1 for c in calls if c.get("resolution_status") == "resolved"
        )
        failed_tasks = sum(
            1 for c in calls if c.get("resolution_status") == "failed"
        )
        escalated_calls = sum(
            1 for c in calls if c.get("resolution_status") == "escalated"
        )

        latencies = sorted(
            float(c["latency_ms"])
            for c in calls
            if c.get("latency_ms") is not None
        )
        avg_latency = (
            round(sum(latencies) / len(latencies), 2) if latencies else None
        )
        p95_latency = _percentile(latencies, 95)

        token_totals = [
            c["token_usage"]["total_tokens"]
            for c in calls
            if isinstance(c.get("token_usage"), dict)
            and c["token_usage"].get("total_tokens") is not None
        ]
        total_tokens = sum(token_totals) if token_totals else None

        costs = [
            float(c["estimated_cost"])
            for c in calls
            if c.get("estimated_cost") is not None
        ]
        estimated_cost = round(sum(costs), 6) if costs else None

        tool_latencies = [
            float(t["latency_ms"])
            for t in tool_events
            if t.get("latency_ms") is not None
        ]
        avg_tool_latency = (
            round(sum(tool_latencies) / len(tool_latencies), 2)
            if tool_latencies
            else None
        )

        successful_bookings = self.db["appointments"].count_documents(
            {
                "user_id": user_id,
                "status": {"$in": ["scheduled", "confirmed", "rescheduled"]},
            }
        )
        failed_booking_attempts = self.db["failures"].count_documents(
            {"failure_type": {"$in": ["duplicate_booking", "slot_unavailable"]}}
        )

        completion_rate = (
            round((successful_tasks / total_calls) * 100.0, 1)
            if total_calls > 0
            else None
        )

        return {
            "total_conversations": conversations_count,
            "total_calls": total_calls,
            "successful_task_completions": successful_tasks,
            "failed_tasks": failed_tasks,
            "escalated_interactions": max(escalated_calls, escalations_count),
            "task_completion_rate_pct": completion_rate,
            "average_latency_ms": avg_latency,
            "p95_latency_ms": p95_latency,
            "total_token_usage": total_tokens,
            "estimated_cost_usd": estimated_cost,
            "average_tool_latency_ms": avg_tool_latency,
            "successful_bookings": successful_bookings,
            "failed_booking_attempts": failed_booking_attempts,
        }

    def get_calls(self, user_id: str, limit: int = 50) -> List[Dict[str, Any]]:
        docs = list(
            self.db["calls"]
            .find({"user_id": user_id})
            .sort("created_at", DESCENDING)
            .limit(limit)
        )
        return [
            {
                "id": str(d["_id"]),
                "session_id": d["session_id"],
                "transcript": d.get("transcript", ""),
                "intent": d.get("intent", "unknown"),
                "resolution_status": d.get("resolution_status", "pending"),
                "duration": d.get("duration"),
                "token_usage": d.get("token_usage"),
                "estimated_cost": d.get("estimated_cost"),
                "latency_ms": d.get("latency_ms"),
                "created_at": d["created_at"].isoformat(),
            }
            for d in docs
        ]
