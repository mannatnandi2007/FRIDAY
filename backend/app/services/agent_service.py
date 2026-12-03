from __future__ import annotations

import re
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from pymongo.database import Database

from ..core.exceptions import (
    AuthenticationError,
    DuplicateBookingError,
    GeminiServiceError,
    SlotUnavailableError,
)
from ..core.logging import logger
from ..mcp.tool_registry import ToolRegistry
from ..models.conversation import AgentStructuredResponse, ChatRequest
from ..repositories.call_repository import CallRepository
from ..repositories.improvement_repository import ImprovementRepository
from .escalation_service import EscalationService
from .gemini_service import GeminiService
from .intent_service import IntentService


def _extract_inline_pin(text: str) -> Optional[str]:
    match = re.search(r"\b(\d{4,8})\b", text)
    return match.group(1) if match else None


def _is_affirmative(text: str) -> bool:
    lower = text.strip().lower()
    keywords = (
        "yes",
        "yeah",
        "yep",
        "confirm",
        "proceed",
        "go ahead",
        "book it",
        "do it",
        "haan",
        "han",
        "kar do",
        "kardo",
        "theek hai",
        "ok",
        "okay",
    )
    return any(k in lower for k in keywords)


def _is_negative(text: str) -> bool:
    lower = text.strip().lower()
    keywords = ("no", "nope", "don't", "do not", "abort", "stop", "nahi", "mat karo")
    return any(k in lower for k in keywords)


class AgentService:
    """Central FRIDAY AI orchestration engine."""

    def __init__(
        self,
        db: Database,
        gemini_service: Optional[GeminiService] = None,
    ) -> None:
        self.db = db
        self.gemini = gemini_service or GeminiService()
        self.intent_service = IntentService(self.gemini)
        self.tools = ToolRegistry(db)
        self.calls = CallRepository(db)
        self.escalations = EscalationService(db)
        self.improvements = ImprovementRepository(db)

    def _accumulate_usage(
        self,
        total_usage: Dict[str, int],
        has_usage: bool,
        usage_info: Dict[str, Any],
    ) -> tuple[bool, Optional[float]]:
        tu = usage_info.get("token_usage")
        if tu:
            has_usage = True
            total_usage["prompt_tokens"] += tu.get("prompt_tokens", 0)
            total_usage["output_tokens"] += tu.get("output_tokens", 0)
            total_usage["total_tokens"] += tu.get("total_tokens", 0)
        return has_usage, usage_info.get("estimated_cost")

    def _generate_friday_reply(
        self,
        *,
        user_message: str,
        language: str,
        factual_summary: str,
        active_config: Dict[str, Any],
    ) -> tuple[str, Dict[str, Any]]:
        tone = active_config.get("configuration", {}).get(
            "system_tone", "calm, concise, intelligent, empathetic, slightly witty"
        )
        system_instruction = (
            f"You are FRIDAY, an intelligent, calm, professional, empathetic, slightly witty "
            f"personal AI assistant inspired by Tony Stark's FRIDAY. Tone: {tone}. "
            f"Respond naturally in {language} (if Hinglish, blend natural Hindi and English). "
            "Never fabricate booking confirmations, dates, times, or knowledge facts. "
            "State only the verified facts provided below concisely."
        )
        prompt = (
            f"User said: {user_message}\n\n"
            f"Verified backend execution result:\n{factual_summary}\n\n"
            "Write FRIDAY's natural reply:"
        )
        text, usage_info, _ = self.gemini.generate_text(
            prompt=prompt,
            system_instruction=system_instruction,
        )
        return text, usage_info

    def _set_pending_action(
        self, session_id: str, user_id: str, pending: Optional[Dict[str, Any]]
    ) -> None:
        self.calls.conversations.update_one(
            {"session_id": session_id, "user_id": user_id},
            {"$set": {"pending_action": pending, "updated_at": datetime.now(timezone.utc)}},
        )

    def _find_candidate_appointment(
        self,
        *,
        user_id: str,
        appointment_id: Optional[str],
        date_hint: Optional[str],
        title_hint: Optional[str],
    ) -> tuple[Optional[Dict[str, Any]], List[Dict[str, Any]]]:
        result = self.tools.execute(
            tool_name="get_appointments",
            arguments={"user_id": user_id},
            session_id="internal-lookup",
        )
        active = [
            a for a in result["appointments"] if a.get("status") != "cancelled"
        ]
        if appointment_id:
            for a in active:
                if a["id"] == appointment_id or a["confirmation_id"] == appointment_id:
                    return a, active
        if date_hint:
            matches = [a for a in active if a["appointment_date"] == date_hint]
            if len(matches) == 1:
                return matches[0], matches
            if matches:
                return None, matches
        if title_hint:
            lower = title_hint.lower()
            matches = [
                a
                for a in active
                if lower in a["title"].lower() or lower in a.get("client_name", "").lower()
            ]
            if len(matches) == 1:
                return matches[0], matches
            if matches:
                return None, matches
        if len(active) == 1:
            return active[0], active
        return None, active

    def process_message(
        self,
        *,
        user: Dict[str, Any],
        req: ChatRequest,
    ) -> AgentStructuredResponse:
        start_time = time.perf_counter()
        user_id = str(user["_id"])
        session_id = req.session_id or f"sess-{uuid.uuid4().hex[:10]}"
        language = req.language or user.get("preferred_language", "Hinglish")
        active_config = self.improvements.ensure_baseline_config()

        conv = self.calls.get_or_create_conversation(
            user_id=user_id,
            session_id=session_id,
            language=language,
        )
        pending_action = conv.get("pending_action")
        history = conv.get("messages", [])

        total_tokens = {"prompt_tokens": 0, "output_tokens": 0, "total_tokens": 0}
        has_token_usage = False
        total_cost = 0.0
        has_cost = False

        try:
            # Step 3: Intent Classification via Gemini structured JSON
            classification, cls_usage, _ = self.intent_service.classify(
                message=req.message,
                recent_history=history,
                has_pending_action=bool(pending_action),
                hinglish_mode=req.hinglish_mode,
            )
            has_token_usage, c_cost = self._accumulate_usage(
                total_tokens, has_token_usage, cls_usage
            )
            if c_cost is not None:
                total_cost += c_cost
                has_cost = True

            intent = classification["intent"]
            lang_detected = (
                "Hinglish"
                if (req.hinglish_mode and classification["language_detected"] == "Hinglish")
                else classification["language_detected"]
            )

            # Support direct confirmation/PIN resolution for pending actions
            provided_pin = req.pin or _extract_inline_pin(req.message)
            if pending_action and (
                req.confirm_action is True
                or intent == "confirm_pending_action"
                or (provided_pin and not _is_negative(req.message))
                or (_is_affirmative(req.message) and not _is_negative(req.message))
            ):
                response_obj, rep_usage = self._execute_pending_action(
                    user_id=user_id,
                    session_id=session_id,
                    pending_action=pending_action,
                    user_message=req.message,
                    language=lang_detected,
                    pin=provided_pin,
                    active_config=active_config,
                )
            elif pending_action and (
                req.confirm_action is False or intent == "deny_pending_action" or _is_negative(req.message)
            ):
                self._set_pending_action(session_id, user_id, None)
                reply, rep_usage = self._generate_friday_reply(
                    user_message=req.message,
                    language=lang_detected,
                    factual_summary="User declined/cancelled the pending action. No database changes were made.",
                    active_config=active_config,
                )
                response_obj = AgentStructuredResponse(
                    response=reply,
                    intent="deny_pending_action",
                    action_required=False,
                    action_status="cancelled_by_user",
                    data={},
                    confirmation_required=False,
                    session_id=session_id,
                )
            else:
                response_obj, rep_usage = self._dispatch_intent(
                    user_id=user_id,
                    session_id=session_id,
                    req=req,
                    classification=classification,
                    language=lang_detected,
                    active_config=active_config,
                )

            if rep_usage:
                has_token_usage, r_cost = self._accumulate_usage(
                    total_tokens, has_token_usage, rep_usage
                )
                if r_cost is not None:
                    total_cost += r_cost
                    has_cost = True

            elapsed_ms = round((time.perf_counter() - start_time) * 1000, 2)
            now_iso = datetime.now(timezone.utc).isoformat()
            self.calls.append_messages(
                user_id=user_id,
                session_id=session_id,
                new_messages=[
                    {"role": "user", "content": req.message, "timestamp": now_iso},
                    {
                        "role": "assistant",
                        "content": response_obj.response,
                        "intent": response_obj.intent,
                        "action_status": response_obj.action_status,
                        "timestamp": now_iso,
                    },
                ],
                status="escalated" if response_obj.intent == "escalate_human" else "active",
            )
            self.calls.log_call_record(
                user_id=user_id,
                session_id=session_id,
                transcript=f"User: {req.message}\nFRIDAY: {response_obj.response}",
                intent=response_obj.intent,
                resolution_status=(
                    "escalated"
                    if response_obj.intent == "escalate_human"
                    else "resolved"
                    if response_obj.action_status in ("completed", "answered", "listed")
                    else "pending"
                ),
                duration=round(elapsed_ms / 1000.0, 2),
                token_usage=total_tokens if has_token_usage else None,
                estimated_cost=round(total_cost, 6) if has_cost else None,
                latency_ms=elapsed_ms,
            )
            return response_obj

        except GeminiServiceError as exc:
            elapsed_ms = round((time.perf_counter() - start_time) * 1000, 2)
            logger.error("Agent Gemini failure: %s", exc.message)
            self.escalations.create_escalation(
                user_id=user_id,
                session_id=session_id,
                reason=f"Gemini service unavailable: {exc.message}",
                conversation_summary=f"User message: {req.message}",
                priority="high",
                failure_type="gemini_api_failure",
                user_intent="unknown",
                expected_result="Intent classification and reply",
                actual_result=exc.message,
            )
            self.calls.log_call_record(
                user_id=user_id,
                session_id=session_id,
                transcript=f"User: {req.message}",
                intent="error",
                resolution_status="failed",
                duration=round(elapsed_ms / 1000.0, 2),
                token_usage=None,
                estimated_cost=None,
                latency_ms=elapsed_ms,
            )
            raise

    def _execute_pending_action(
        self,
        *,
        user_id: str,
        session_id: str,
        pending_action: Dict[str, Any],
        user_message: str,
        language: str,
        pin: Optional[str],
        active_config: Dict[str, Any],
    ) -> tuple[AgentStructuredResponse, Dict[str, Any]]:
        action_type = pending_action.get("type")
        payload = pending_action.get("payload", {})

        if action_type == "book_appointment":
            try:
                booked = self.tools.execute(
                    tool_name="book_appointment",
                    arguments={**payload, "user_id": user_id, "confirmed": True},
                    session_id=session_id,
                )
            except (DuplicateBookingError, SlotUnavailableError) as exc:
                self._set_pending_action(session_id, user_id, None)
                self.improvements.log_failure(
                    session_id=session_id,
                    failure_type="duplicate_booking",
                    user_intent="book_appointment",
                    expected_result="Unique slot booked",
                    actual_result=exc.message,
                    sanitized_context={"date": payload.get("appointment_date")},
                )
                reply, rep_usage = self._generate_friday_reply(
                    user_message=user_message,
                    language=language,
                    factual_summary=f"Booking failed because slot is no longer available: {exc.message}",
                    active_config=active_config,
                )
                return (
                    AgentStructuredResponse(
                        response=reply,
                        intent="book_appointment",
                        action_required=True,
                        action_status="slot_unavailable",
                        data={"error": exc.message},
                        confirmation_required=False,
                        session_id=session_id,
                    ),
                    rep_usage,
                )

            self._set_pending_action(session_id, user_id, None)
            reply, rep_usage = self._generate_friday_reply(
                user_message=user_message,
                language=language,
                factual_summary=(
                    f"Appointment persisted and verified in MongoDB. Confirmation ID: {booked['confirmation_id']}. "
                    f"Title: {booked['title']} on {booked['appointment_date']} from {booked['start_time']} to {booked['end_time']}."
                ),
                active_config=active_config,
            )
            return (
                AgentStructuredResponse(
                    response=reply,
                    intent="book_appointment",
                    action_required=False,
                    action_status="completed",
                    data={"appointment": booked, "confirmation_id": booked["confirmation_id"]},
                    confirmation_required=False,
                    session_id=session_id,
                ),
                rep_usage,
            )

        if action_type in ("reschedule_appointment", "cancel_appointment"):
            if not pin:
                reply, rep_usage = self._generate_friday_reply(
                    user_message=user_message,
                    language=language,
                    factual_summary=(
                        "User confirmed, but security PIN is required before modifying or cancelling an appointment. "
                        "Ask politely for their 4-to-8 digit security PIN."
                    ),
                    active_config=active_config,
                )
                return (
                    AgentStructuredResponse(
                        response=reply,
                        intent=action_type,
                        action_required=True,
                        action_status="awaiting_pin",
                        data={"pending_action": action_type},
                        confirmation_required=True,
                        session_id=session_id,
                    ),
                    rep_usage,
                )

            try:
                updated = self.tools.execute(
                    tool_name=action_type,
                    arguments={
                        **payload,
                        "user_id": user_id,
                        "pin": pin,
                        "require_pin": True,
                        "confirmed": True,
                    },
                    session_id=session_id,
                )
            except AuthenticationError as exc:
                reply, rep_usage = self._generate_friday_reply(
                    user_message=user_message,
                    language=language,
                    factual_summary=f"PIN verification failed: {exc.message}. Ask user to provide the correct security PIN.",
                    active_config=active_config,
                )
                return (
                    AgentStructuredResponse(
                        response=reply,
                        intent=action_type,
                        action_required=True,
                        action_status="authentication_failed",
                        data={"error": exc.message},
                        confirmation_required=True,
                        session_id=session_id,
                    ),
                    rep_usage,
                )

            self._set_pending_action(session_id, user_id, None)
            reply, rep_usage = self._generate_friday_reply(
                user_message=user_message,
                language=language,
                factual_summary=(
                    f"Verified database update for {action_type}. Confirmation ID: {updated['confirmation_id']}, "
                    f"Status: {updated['status']}, Date: {updated['appointment_date']} {updated['start_time']}-{updated['end_time']}."
                ),
                active_config=active_config,
            )
            return (
                AgentStructuredResponse(
                    response=reply,
                    intent=action_type,
                    action_required=False,
                    action_status="completed",
                    data={"appointment": updated},
                    confirmation_required=False,
                    session_id=session_id,
                ),
                rep_usage,
            )

        self._set_pending_action(session_id, user_id, None)
        return (
            AgentStructuredResponse(
                response="Previous pending action expired. How can I help you now?",
                intent="general_conversation",
                action_required=False,
                action_status="completed",
                data={},
                confirmation_required=False,
                session_id=session_id,
            ),
            {},
        )

    def _dispatch_intent(
        self,
        *,
        user_id: str,
        session_id: str,
        req: ChatRequest,
        classification: Dict[str, Any],
        language: str,
        active_config: Dict[str, Any],
    ) -> tuple[AgentStructuredResponse, Dict[str, Any]]:
        intent = classification["intent"]
        date_val = classification.get("extracted_date")
        start_val = classification.get("extracted_start_time")
        end_val = classification.get("extracted_end_time")
        title_val = classification.get("extracted_title")
        client_val = classification.get("extracted_client_name") or ""
        apt_id_val = classification.get("extracted_appointment_id")

        if intent == "book_appointment":
            missing: List[str] = []
            if not date_val:
                missing.append("appointment_date")
            if not start_val:
                missing.append("start_time")
            if not (title_val or client_val):
                missing.append("title or contact name")

            if missing:
                reply, rep_usage = self._generate_friday_reply(
                    user_message=req.message,
                    language=language,
                    factual_summary=f"Missing required details to check slot availability: {', '.join(missing)}. Ask the user for these details.",
                    active_config=active_config,
                )
                return (
                    AgentStructuredResponse(
                        response=reply,
                        intent="book_appointment",
                        action_required=True,
                        action_status="missing_information",
                        data={"missing_fields": missing},
                        confirmation_required=False,
                        session_id=session_id,
                    ),
                    rep_usage,
                )

            avail = self.tools.execute(
                tool_name="check_appointment_availability",
                arguments={
                    "appointment_date": date_val,
                    "start_time": start_val,
                    "end_time": end_val,
                },
                session_id=session_id,
            )
            if not avail.get("requested_slot_available"):
                reply, rep_usage = self._generate_friday_reply(
                    user_message=req.message,
                    language=language,
                    factual_summary=(
                        f"Requested slot {date_val} at {start_val} is unavailable. "
                        f"Available slots on {date_val}: {avail.get('available_slots', [])[:4]}"
                    ),
                    active_config=active_config,
                )
                return (
                    AgentStructuredResponse(
                        response=reply,
                        intent="book_appointment",
                        action_required=True,
                        action_status="slot_unavailable",
                        data=avail,
                        confirmation_required=False,
                        session_id=session_id,
                    ),
                    rep_usage,
                )

            effective_title = title_val or f"Appointment with {client_val}"
            payload = {
                "title": effective_title,
                "appointment_date": date_val,
                "start_time": start_val,
                "end_time": end_val,
                "client_name": client_val,
                "description": f"Scheduled via FRIDAY session {session_id}",
            }

            if req.confirm_action is True:
                return self._execute_pending_action(
                    user_id=user_id,
                    session_id=session_id,
                    pending_action={"type": "book_appointment", "payload": payload},
                    user_message=req.message,
                    language=language,
                    pin=req.pin,
                    active_config=active_config,
                )

            self._set_pending_action(
                session_id,
                user_id,
                {"type": "book_appointment", "payload": payload},
            )
            reply, rep_usage = self._generate_friday_reply(
                user_message=req.message,
                language=language,
                factual_summary=(
                    f"Slot available: '{effective_title}' on {date_val} at {start_val}. "
                    "Ask the user for explicit confirmation before booking."
                ),
                active_config=active_config,
            )
            return (
                AgentStructuredResponse(
                    response=reply,
                    intent="book_appointment",
                    action_required=True,
                    action_status="awaiting_confirmation",
                    data={"proposed_booking": payload, "available": True},
                    confirmation_required=True,
                    session_id=session_id,
                ),
                rep_usage,
            )

        if intent == "reschedule_appointment":
            target, candidates = self._find_candidate_appointment(
                user_id=user_id,
                appointment_id=apt_id_val,
                date_hint=None,
                title_hint=title_val or client_val,
            )
            if not target:
                reply, rep_usage = self._generate_friday_reply(
                    user_message=req.message,
                    language=language,
                    factual_summary=(
                        "Could not uniquely identify which appointment to reschedule. "
                        f"User's active appointments: {candidates[:4]}"
                    ),
                    active_config=active_config,
                )
                return (
                    AgentStructuredResponse(
                        response=reply,
                        intent="reschedule_appointment",
                        action_required=True,
                        action_status="missing_information",
                        data={"candidates": candidates},
                        confirmation_required=False,
                        session_id=session_id,
                    ),
                    rep_usage,
                )

            if not date_val or not start_val:
                reply, rep_usage = self._generate_friday_reply(
                    user_message=req.message,
                    language=language,
                    factual_summary=(
                        f"Identified appointment '{target['title']}' ({target['confirmation_id']}). "
                        "Ask for the new date and start time."
                    ),
                    active_config=active_config,
                )
                return (
                    AgentStructuredResponse(
                        response=reply,
                        intent="reschedule_appointment",
                        action_required=True,
                        action_status="missing_information",
                        data={"appointment": target},
                        confirmation_required=False,
                        session_id=session_id,
                    ),
                    rep_usage,
                )

            avail = self.tools.execute(
                tool_name="check_appointment_availability",
                arguments={"appointment_date": date_val, "start_time": start_val, "end_time": end_val},
                session_id=session_id,
            )
            if not avail.get("requested_slot_available"):
                reply, rep_usage = self._generate_friday_reply(
                    user_message=req.message,
                    language=language,
                    factual_summary=(
                        f"New requested slot {date_val} at {start_val} is unavailable. "
                        f"Available slots: {avail.get('available_slots', [])[:4]}"
                    ),
                    active_config=active_config,
                )
                return (
                    AgentStructuredResponse(
                        response=reply,
                        intent="reschedule_appointment",
                        action_required=True,
                        action_status="slot_unavailable",
                        data=avail,
                        confirmation_required=False,
                        session_id=session_id,
                    ),
                    rep_usage,
                )

            payload = {
                "appointment_id": target["id"],
                "appointment_date": date_val,
                "start_time": start_val,
                "end_time": end_val,
            }
            if req.confirm_action is True and req.pin:
                return self._execute_pending_action(
                    user_id=user_id,
                    session_id=session_id,
                    pending_action={"type": "reschedule_appointment", "payload": payload},
                    user_message=req.message,
                    language=language,
                    pin=req.pin,
                    active_config=active_config,
                )

            self._set_pending_action(
                session_id,
                user_id,
                {"type": "reschedule_appointment", "payload": payload},
            )
            reply, rep_usage = self._generate_friday_reply(
                user_message=req.message,
                language=language,
                factual_summary=(
                    f"Ready to reschedule '{target['title']}' ({target['confirmation_id']}) to {date_val} at {start_val}. "
                    "Ask user for explicit confirmation and their security PIN to complete."
                ),
                active_config=active_config,
            )
            return (
                AgentStructuredResponse(
                    response=reply,
                    intent="reschedule_appointment",
                    action_required=True,
                    action_status="awaiting_confirmation",
                    data={"appointment": target, "proposed_reschedule": payload},
                    confirmation_required=True,
                    session_id=session_id,
                ),
                rep_usage,
            )

        if intent == "cancel_appointment":
            target, candidates = self._find_candidate_appointment(
                user_id=user_id,
                appointment_id=apt_id_val,
                date_hint=date_val,
                title_hint=title_val or client_val,
            )
            if not target:
                reply, rep_usage = self._generate_friday_reply(
                    user_message=req.message,
                    language=language,
                    factual_summary=(
                        "Could not uniquely identify which appointment to cancel. "
                        f"User's active appointments: {candidates[:4]}"
                    ),
                    active_config=active_config,
                )
                return (
                    AgentStructuredResponse(
                        response=reply,
                        intent="cancel_appointment",
                        action_required=True,
                        action_status="missing_information",
                        data={"candidates": candidates},
                        confirmation_required=False,
                        session_id=session_id,
                    ),
                    rep_usage,
                )

            payload = {
                "appointment_id": target["id"],
                "reason": classification.get("extracted_reason") or "Cancelled via assistant",
            }
            if req.confirm_action is True and req.pin:
                return self._execute_pending_action(
                    user_id=user_id,
                    session_id=session_id,
                    pending_action={"type": "cancel_appointment", "payload": payload},
                    user_message=req.message,
                    language=language,
                    pin=req.pin,
                    active_config=active_config,
                )

            self._set_pending_action(
                session_id,
                user_id,
                {"type": "cancel_appointment", "payload": payload},
            )
            reply, rep_usage = self._generate_friday_reply(
                user_message=req.message,
                language=language,
                factual_summary=(
                    f"Found appointment '{target['title']}' ({target['confirmation_id']}) on "
                    f"{target['appointment_date']} at {target['start_time']}. "
                    "Show these details and ask for explicit cancellation confirmation plus security PIN."
                ),
                active_config=active_config,
            )
            return (
                AgentStructuredResponse(
                    response=reply,
                    intent="cancel_appointment",
                    action_required=True,
                    action_status="awaiting_confirmation",
                    data={"appointment": target},
                    confirmation_required=True,
                    session_id=session_id,
                ),
                rep_usage,
            )

        if intent in ("list_appointments", "check_availability"):
            if intent == "check_availability" and date_val:
                avail = self.tools.execute(
                    tool_name="check_appointment_availability",
                    arguments={"appointment_date": date_val, "start_time": start_val},
                    session_id=session_id,
                )
                reply, rep_usage = self._generate_friday_reply(
                    user_message=req.message,
                    language=language,
                    factual_summary=f"Availability on {date_val}: {avail}",
                    active_config=active_config,
                )
                return (
                    AgentStructuredResponse(
                        response=reply,
                        intent=intent,
                        action_required=False,
                        action_status="listed",
                        data=avail,
                        confirmation_required=False,
                        session_id=session_id,
                    ),
                    rep_usage,
                )

            apts = self.tools.execute(
                tool_name="get_appointments",
                arguments={"user_id": user_id, "appointment_date": date_val},
                session_id=session_id,
            )
            reply, rep_usage = self._generate_friday_reply(
                user_message=req.message,
                language=language,
                factual_summary=f"User's appointments from MongoDB: {apts['appointments']}",
                active_config=active_config,
            )
            return (
                AgentStructuredResponse(
                    response=reply,
                    intent="list_appointments",
                    action_required=False,
                    action_status="listed",
                    data=apts,
                    confirmation_required=False,
                    session_id=session_id,
                ),
                rep_usage,
            )

        if intent == "knowledge_query":
            rag = self.tools.execute(
                tool_name="search_knowledge_base",
                arguments={"query": req.message, "top_k": 4},
                session_id=session_id,
            )
            if not rag["found"]:
                reply, rep_usage = self._generate_friday_reply(
                    user_message=req.message,
                    language=language,
                    factual_summary=(
                        "No matching documents were found in the Knowledge Base. "
                        "Tell the user honestly that this information is unavailable in the approved knowledge base, "
                        "do not fabricate facts, and offer to escalate to a human operator."
                    ),
                    active_config=active_config,
                )
                return (
                    AgentStructuredResponse(
                        response=reply,
                        intent="knowledge_query",
                        action_required=False,
                        action_status="not_found",
                        data={"sources": []},
                        confirmation_required=False,
                        session_id=session_id,
                    ),
                    rep_usage,
                )

            reply, rep_usage = self._generate_friday_reply(
                user_message=req.message,
                language=language,
                factual_summary=(
                    f"Knowledge Base excerpts (cite source titles honestly):\n{rag['context_text']}"
                ),
                active_config=active_config,
            )
            return (
                AgentStructuredResponse(
                    response=reply,
                    intent="knowledge_query",
                    action_required=False,
                    action_status="answered",
                    data={"sources": rag["sources"]},
                    confirmation_required=False,
                    session_id=session_id,
                ),
                rep_usage,
            )

        if intent == "escalate_human":
            esc = self.tools.execute(
                tool_name="create_escalation",
                arguments={
                    "user_id": user_id,
                    "session_id": session_id,
                    "reason": classification.get("extracted_reason")
                    or "User requested human operator review",
                    "conversation_summary": req.message,
                    "priority": "high",
                },
                session_id=session_id,
            )
            reply, rep_usage = self._generate_friday_reply(
                user_message=req.message,
                language=language,
                factual_summary=f"Escalation created and persisted (ID: {esc['id']}, status: {esc['status']}).",
                active_config=active_config,
            )
            return (
                AgentStructuredResponse(
                    response=reply,
                    intent="escalate_human",
                    action_required=False,
                    action_status="escalated",
                    data={"escalation": esc},
                    confirmation_required=False,
                    session_id=session_id,
                ),
                rep_usage,
            )

        reply, rep_usage = self._generate_friday_reply(
            user_message=req.message,
            language=language,
            factual_summary="General conversational request. Respond helpfully and concisely as FRIDAY.",
            active_config=active_config,
        )
        return (
            AgentStructuredResponse(
                response=reply,
                intent="general_conversation",
                action_required=False,
                action_status="answered",
                data={},
                confirmation_required=False,
                session_id=session_id,
            ),
            rep_usage,
        )
