from __future__ import annotations

from typing import Any, Dict, Optional

try:
    from mcp.server.mcpserver import MCPServer
except ImportError:  # pragma: no cover - fallback for mcp < 2.0
    from mcp.server.fastmcp import FastMCP as MCPServer  # type: ignore[no-redef]

from ..database import get_database
from .tool_registry import ToolRegistry

mcp_server = MCPServer("FRIDAY Deterministic Tools")


def _registry() -> ToolRegistry:
    return ToolRegistry(get_database())


@mcp_server.tool(
    description="Check available appointment slots on a given date (YYYY-MM-DD) and verify if a requested time is open."
)
def check_appointment_availability(
    appointment_date: str,
    start_time: Optional[str] = None,
    end_time: Optional[str] = None,
) -> Dict[str, Any]:
    return _registry().execute(
        tool_name="check_appointment_availability",
        arguments={
            "appointment_date": appointment_date,
            "start_time": start_time,
            "end_time": end_time,
        },
    )


@mcp_server.tool(
    description="Book a confirmed appointment after explicit user confirmation and verify persistence in MongoDB."
)
def book_appointment(
    user_id: str,
    title: str,
    appointment_date: str,
    start_time: str,
    end_time: Optional[str] = None,
    description: str = "",
    channel: str = "Video Bridge",
    client_name: str = "",
    client_contact: str = "",
    confirmed: bool = True,
) -> Dict[str, Any]:
    return _registry().execute(
        tool_name="book_appointment",
        arguments={
            "user_id": user_id,
            "title": title,
            "appointment_date": appointment_date,
            "start_time": start_time,
            "end_time": end_time,
            "description": description,
            "channel": channel,
            "client_name": client_name,
            "client_contact": client_contact,
            "confirmed": confirmed,
        },
    )


@mcp_server.tool(
    description="Retrieve appointments owned by the authenticated user, optionally filtered by date or status."
)
def get_appointments(
    user_id: str,
    appointment_date: Optional[str] = None,
    status: Optional[str] = None,
) -> Dict[str, Any]:
    return _registry().execute(
        tool_name="get_appointments",
        arguments={
            "user_id": user_id,
            "appointment_date": appointment_date,
            "status": status,
        },
    )


@mcp_server.tool(
    description="Reschedule an existing appointment after verifying ownership, PIN authentication, and new slot availability."
)
def reschedule_appointment(
    appointment_id: str,
    user_id: str,
    appointment_date: str,
    start_time: str,
    end_time: Optional[str] = None,
    pin: Optional[str] = None,
    confirmed: bool = True,
) -> Dict[str, Any]:
    return _registry().execute(
        tool_name="reschedule_appointment",
        arguments={
            "appointment_id": appointment_id,
            "user_id": user_id,
            "appointment_date": appointment_date,
            "start_time": start_time,
            "end_time": end_time,
            "pin": pin,
            "require_pin": True,
            "confirmed": confirmed,
        },
    )


@mcp_server.tool(
    description="Cancel an existing appointment after verifying ownership, PIN authentication, and explicit confirmation."
)
def cancel_appointment(
    appointment_id: str,
    user_id: str,
    reason: str = "",
    pin: Optional[str] = None,
    confirmed: bool = True,
) -> Dict[str, Any]:
    return _registry().execute(
        tool_name="cancel_appointment",
        arguments={
            "appointment_id": appointment_id,
            "user_id": user_id,
            "reason": reason,
            "pin": pin,
            "require_pin": True,
            "confirmed": confirmed,
        },
    )


@mcp_server.tool(
    description="Search the MongoDB knowledge base using keyword and text indexes and return grounded sources."
)
def search_knowledge_base(query: str, top_k: int = 4) -> Dict[str, Any]:
    return _registry().execute(
        tool_name="search_knowledge_base",
        arguments={"query": query, "top_k": top_k},
    )


@mcp_server.tool(
    description="Create a human escalation record with conversation summary when FRIDAY cannot complete a task."
)
def create_escalation(
    user_id: str,
    session_id: str,
    reason: str,
    conversation_summary: str,
    priority: str = "medium",
) -> Dict[str, Any]:
    return _registry().execute(
        tool_name="create_escalation",
        arguments={
            "user_id": user_id,
            "session_id": session_id,
            "reason": reason,
            "conversation_summary": conversation_summary,
            "priority": priority,
        },
    )


@mcp_server.tool(
    description="Retrieve non-sensitive user profile and language/voice preferences."
)
def get_user_profile(user_id: str) -> Dict[str, Any]:
    return _registry().execute(
        tool_name="get_user_profile",
        arguments={"user_id": user_id},
    )


if __name__ == "__main__":
    mcp_server.run()
