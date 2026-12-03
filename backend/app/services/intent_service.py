from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Literal, Optional, Tuple

from pydantic import BaseModel, Field

from .gemini_service import GeminiService

IntentName = Literal[
    "book_appointment",
    "reschedule_appointment",
    "cancel_appointment",
    "list_appointments",
    "check_availability",
    "knowledge_query",
    "escalate_human",
    "confirm_pending_action",
    "deny_pending_action",
    "general_conversation",
]


class IntentClassification(BaseModel):
    intent: IntentName
    language_detected: Literal["English", "Hinglish", "Hindi"] = "English"
    extracted_date: Optional[str] = Field(
        default=None, description="YYYY-MM-DD format if a date is mentioned or implied"
    )
    extracted_start_time: Optional[str] = Field(
        default=None, description="24-hour HH:MM format if a start time is mentioned"
    )
    extracted_end_time: Optional[str] = Field(
        default=None, description="24-hour HH:MM format if an end time is mentioned"
    )
    extracted_title: Optional[str] = None
    extracted_client_name: Optional[str] = None
    extracted_appointment_id: Optional[str] = None
    extracted_reason: Optional[str] = None
    missing_fields: List[str] = Field(default_factory=list)
    confidence: float = Field(default=0.85, ge=0.0, le=1.0)


class IntentService:
    def __init__(self, gemini_service: Optional[GeminiService] = None) -> None:
        self.gemini = gemini_service or GeminiService()

    def classify(
        self,
        *,
        message: str,
        recent_history: List[Dict[str, Any]],
        has_pending_action: bool,
        hinglish_mode: bool,
    ) -> Tuple[Dict[str, Any], Dict[str, Any], float]:
        today_iso = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        weekday = datetime.now(timezone.utc).strftime("%A")

        history_snippet = "\n".join(
            f"{m.get('role', 'user')}: {m.get('content', '')}"
            for m in recent_history[-6:]
        )

        system_instruction = (
            "You are the structured intent classifier for FRIDAY, a bilingual English/Hinglish "
            "executive voice assistant. Classify the user's message into one approved intent and "
            "extract normalized entities. Resolve relative dates like 'today' or 'tomorrow' "
            f"using Today = {today_iso} ({weekday}). Return 24-hour HH:MM times. "
            "If there is a pending confirmation action and the user clearly agrees (e.g. 'yes', "
            "'confirm', 'haan kar do', 'proceed'), choose 'confirm_pending_action'. If they "
            "decline ('no', 'cancel that', 'mat karo'), choose 'deny_pending_action'."
        )

        prompt = (
            f"Hinglish mode enabled: {hinglish_mode}\n"
            f"Pending action awaiting confirmation: {has_pending_action}\n"
            f"Recent conversation:\n{history_snippet or '(none)'}\n\n"
            f"Current user message: {message}"
        )

        return self.gemini.generate_structured_json(
            prompt=prompt,
            schema_model=IntentClassification,
            system_instruction=system_instruction,
        )
