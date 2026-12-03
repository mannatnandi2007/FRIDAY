from __future__ import annotations

import time
from typing import Any, Callable, Dict, Optional

from pydantic import BaseModel, Field
from pymongo.database import Database

from ..core.exceptions import AuthorizationError, NotFoundError, ToolExecutionError
from ..core.logging import sanitize_dict
from ..repositories.call_repository import CallRepository
from ..repositories.user_repository import UserRepository
from ..tools.appointment_tools import (
    tool_book_appointment,
    tool_cancel_appointment,
    tool_check_availability,
    tool_get_appointments,
    tool_reschedule_appointment,
)
from ..tools.escalation_tools import tool_create_escalation
from ..tools.knowledge_tools import tool_search_knowledge_base


class CheckAvailabilityArgs(BaseModel):
    appointment_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    start_time: Optional[str] = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    end_time: Optional[str] = Field(default=None, pattern=r"^\d{2}:\d{2}$")


class BookAppointmentArgs(BaseModel):
    user_id: str
    title: str = Field(min_length=2, max_length=140)
    appointment_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    start_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    end_time: Optional[str] = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    description: str = ""
    channel: str = "Video Bridge"
    client_name: str = ""
    client_contact: str = ""
    confirmed: bool = True


class GetAppointmentsArgs(BaseModel):
    user_id: str
    appointment_date: Optional[str] = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    status: Optional[str] = None


class RescheduleAppointmentArgs(BaseModel):
    appointment_id: str
    user_id: str
    appointment_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    start_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    end_time: Optional[str] = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    pin: Optional[str] = None
    require_pin: bool = False
    confirmed: bool = True


class CancelAppointmentArgs(BaseModel):
    appointment_id: str
    user_id: str
    reason: str = ""
    pin: Optional[str] = None
    require_pin: bool = False
    confirmed: bool = True


class SearchKnowledgeArgs(BaseModel):
    query: str = Field(min_length=1, max_length=500)
    top_k: int = Field(default=4, ge=1, le=10)


class CreateEscalationArgs(BaseModel):
    user_id: str
    session_id: str
    reason: str = Field(min_length=3, max_length=500)
    conversation_summary: str = Field(min_length=3, max_length=1500)
    priority: str = "medium"


class GetUserProfileArgs(BaseModel):
    user_id: str


class ToolRegistry:
    """Validated deterministic tool registry shared by AgentService and MCP Server."""

    def __init__(self, db: Database) -> None:
        self.db = db
        self.calls = CallRepository(db)

    def execute(
        self,
        *,
        tool_name: str,
        arguments: Dict[str, Any],
        session_id: str = "mcp-session",
        authenticated_user_id: Optional[str] = None,
    ) -> Dict[str, Any]:
        handlers: Dict[str, tuple[type[BaseModel], Callable[[BaseModel], Dict[str, Any]]]] = {
            "check_appointment_availability": (
                CheckAvailabilityArgs,
                lambda a: tool_check_availability(
                    self.db,
                    appointment_date=a.appointment_date,  # type: ignore[attr-defined]
                    start_time=a.start_time,  # type: ignore[attr-defined]
                    end_time=a.end_time,  # type: ignore[attr-defined]
                ),
            ),
            "book_appointment": (
                BookAppointmentArgs,
                lambda a: tool_book_appointment(
                    self.db,
                    user_id=a.user_id,  # type: ignore[attr-defined]
                    title=a.title,  # type: ignore[attr-defined]
                    appointment_date=a.appointment_date,  # type: ignore[attr-defined]
                    start_time=a.start_time,  # type: ignore[attr-defined]
                    end_time=a.end_time,  # type: ignore[attr-defined]
                    description=a.description,  # type: ignore[attr-defined]
                    channel=a.channel,  # type: ignore[attr-defined]
                    client_name=a.client_name,  # type: ignore[attr-defined]
                    client_contact=a.client_contact,  # type: ignore[attr-defined]
                    confirmed=a.confirmed,  # type: ignore[attr-defined]
                ),
            ),
            "get_appointments": (
                GetAppointmentsArgs,
                lambda a: tool_get_appointments(
                    self.db,
                    user_id=a.user_id,  # type: ignore[attr-defined]
                    appointment_date=a.appointment_date,  # type: ignore[attr-defined]
                    status=a.status,  # type: ignore[attr-defined]
                ),
            ),
            "reschedule_appointment": (
                RescheduleAppointmentArgs,
                lambda a: tool_reschedule_appointment(
                    self.db,
                    appointment_id=a.appointment_id,  # type: ignore[attr-defined]
                    user_id=a.user_id,  # type: ignore[attr-defined]
                    appointment_date=a.appointment_date,  # type: ignore[attr-defined]
                    start_time=a.start_time,  # type: ignore[attr-defined]
                    end_time=a.end_time,  # type: ignore[attr-defined]
                    pin=a.pin,  # type: ignore[attr-defined]
                    require_pin=a.require_pin,  # type: ignore[attr-defined]
                    confirmed=a.confirmed,  # type: ignore[attr-defined]
                ),
            ),
            "cancel_appointment": (
                CancelAppointmentArgs,
                lambda a: tool_cancel_appointment(
                    self.db,
                    appointment_id=a.appointment_id,  # type: ignore[attr-defined]
                    user_id=a.user_id,  # type: ignore[attr-defined]
                    reason=a.reason,  # type: ignore[attr-defined]
                    pin=a.pin,  # type: ignore[attr-defined]
                    require_pin=a.require_pin,  # type: ignore[attr-defined]
                    confirmed=a.confirmed,  # type: ignore[attr-defined]
                ),
            ),
            "search_knowledge_base": (
                SearchKnowledgeArgs,
                lambda a: tool_search_knowledge_base(
                    self.db,
                    query=a.query,  # type: ignore[attr-defined]
                    top_k=a.top_k,  # type: ignore[attr-defined]
                ),
            ),
            "create_escalation": (
                CreateEscalationArgs,
                lambda a: tool_create_escalation(
                    self.db,
                    user_id=a.user_id,  # type: ignore[attr-defined]
                    session_id=a.session_id,  # type: ignore[attr-defined]
                    reason=a.reason,  # type: ignore[attr-defined]
                    conversation_summary=a.conversation_summary,  # type: ignore[attr-defined]
                    priority=a.priority,  # type: ignore[attr-defined]
                ),
            ),
            "get_user_profile": (
                GetUserProfileArgs,
                lambda a: self._get_user_profile(a.user_id),  # type: ignore[attr-defined]
            ),
        }

        if tool_name not in handlers:
            raise ToolExecutionError(f"Unapproved tool requested: '{tool_name}'.")

        effective_args = dict(arguments)
        if authenticated_user_id is not None and "user_id" in effective_args:
            if (
                effective_args["user_id"]
                and effective_args["user_id"] != authenticated_user_id
            ):
                raise AuthorizationError(
                    "Tool execution user_id does not match authenticated user."
                )
            effective_args["user_id"] = authenticated_user_id

        schema_cls, fn = handlers[tool_name]
        start = time.perf_counter()
        sanitized_args = sanitize_dict(effective_args)

        try:
            validated = schema_cls.model_validate(effective_args)
            result = fn(validated)
            latency_ms = round((time.perf_counter() - start) * 1000, 2)
            self.calls.log_tool_event(
                session_id=session_id,
                tool_name=tool_name,
                arguments=sanitized_args,
                execution_status="success",
                result={"ok": True},
                latency_ms=latency_ms,
            )
            return result
        except Exception as exc:
            latency_ms = round((time.perf_counter() - start) * 1000, 2)
            self.calls.log_tool_event(
                session_id=session_id,
                tool_name=tool_name,
                arguments=sanitized_args,
                execution_status="failed",
                result={"ok": False, "error": str(exc)},
                latency_ms=latency_ms,
            )
            raise

    def _get_user_profile(self, user_id: str) -> Dict[str, Any]:
        user = UserRepository(self.db).find_by_id(user_id)
        if not user:
            raise NotFoundError("User profile not found.")
        return {
            "id": str(user["_id"]),
            "name": user["name"],
            "email": user["email"],
            "phone": user.get("phone", ""),
            "preferred_language": user.get("preferred_language", "Hinglish"),
            "preferences": user.get("preferences", {}),
        }
