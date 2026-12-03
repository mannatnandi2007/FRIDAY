from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional

from pymongo.database import Database

from ..core.exceptions import AuthenticationError, ValidationDomainError
from ..core.security import verify_secret
from ..repositories.appointment_repository import AppointmentRepository
from ..repositories.user_repository import UserRepository

STANDARD_SLOTS = [
    ("09:00", "09:30"),
    ("10:00", "10:30"),
    ("11:00", "11:30"),
    ("12:00", "12:30"),
    ("14:00", "14:30"),
    ("15:00", "15:30"),
    ("16:00", "16:30"),
    ("17:00", "17:30"),
    ("18:00", "18:30"),
]


def _default_end_time(start_time: str) -> str:
    try:
        dt = datetime.strptime(start_time, "%H:%M") + timedelta(minutes=30)
        return dt.strftime("%H:%M")
    except ValueError as exc:
        raise ValidationDomainError(
            "Invalid time format. Expected HH:MM in 24-hour format."
        ) from exc


class AppointmentService:
    """Single shared business-logic service used by both REST API routes and MCP tools."""

    def __init__(self, db: Database) -> None:
        self.repo = AppointmentRepository(db)
        self.users = UserRepository(db)

    def check_availability(
        self,
        appointment_date: str,
        start_time: Optional[str] = None,
        end_time: Optional[str] = None,
    ) -> Dict[str, Any]:
        active = self.repo.find_active_on_date(appointment_date)
        available_slots: List[Dict[str, str]] = []
        for s_start, s_end in STANDARD_SLOTS:
            if not self.repo.has_slot_conflict(appointment_date, s_start, s_end):
                available_slots.append({"start_time": s_start, "end_time": s_end})

        requested_available: Optional[bool] = None
        if start_time:
            effective_end = end_time or _default_end_time(start_time)
            requested_available = not self.repo.has_slot_conflict(
                appointment_date, start_time, effective_end
            )

        return {
            "appointment_date": appointment_date,
            "requested_slot_available": requested_available,
            "available_slots": available_slots,
            "booked_count": len(active),
        }

    def list_appointments(
        self,
        user_id: str,
        appointment_date: Optional[str] = None,
        status: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        return self.repo.list_by_user(
            user_id=user_id,
            appointment_date=appointment_date,
            status=status,
        )

    def get_appointment(self, appointment_id: str, user_id: str) -> Dict[str, Any]:
        return self.repo.get_by_id_for_user(appointment_id, user_id)

    def book_appointment(
        self,
        *,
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
        if not confirmed:
            raise ValidationDomainError(
                "Explicit user confirmation is required before creating an appointment."
            )
        effective_end = end_time or _default_end_time(start_time)
        if effective_end <= start_time:
            raise ValidationDomainError("End time must be after start time.")

        return self.repo.create_appointment(
            user_id=user_id,
            title=title,
            description=description,
            appointment_date=appointment_date,
            start_time=start_time,
            end_time=effective_end,
            channel=channel,
            client_name=client_name,
            client_contact=client_contact,
        )

    def verify_user_pin_if_provided(self, user_id: str, pin: Optional[str]) -> None:
        if pin is None:
            return
        user = self.users.find_by_id(user_id)
        if not user or not verify_secret(pin, user.get("pin_hash", "")):
            raise AuthenticationError("Invalid security PIN for appointment modification.")

    def reschedule_appointment(
        self,
        *,
        appointment_id: str,
        user_id: str,
        appointment_date: str,
        start_time: str,
        end_time: Optional[str] = None,
        pin: Optional[str] = None,
        require_pin: bool = False,
        confirmed: bool = True,
    ) -> Dict[str, Any]:
        if not confirmed:
            raise ValidationDomainError(
                "Explicit user confirmation is required before rescheduling."
            )
        if require_pin and not pin:
            raise AuthenticationError("Security PIN is required to reschedule.")
        self.verify_user_pin_if_provided(user_id, pin)

        effective_end = end_time or _default_end_time(start_time)
        if effective_end <= start_time:
            raise ValidationDomainError("End time must be after start time.")

        return self.repo.reschedule_appointment(
            appointment_id=appointment_id,
            user_id=user_id,
            appointment_date=appointment_date,
            start_time=start_time,
            end_time=effective_end,
        )

    def cancel_appointment(
        self,
        *,
        appointment_id: str,
        user_id: str,
        reason: str = "",
        pin: Optional[str] = None,
        require_pin: bool = False,
        confirmed: bool = True,
    ) -> Dict[str, Any]:
        if not confirmed:
            raise ValidationDomainError(
                "Explicit confirmation is required before cancelling an appointment."
            )
        if require_pin and not pin:
            raise AuthenticationError("Security PIN is required to cancel.")
        self.verify_user_pin_if_provided(user_id, pin)

        return self.repo.cancel_appointment(
            appointment_id=appointment_id,
            user_id=user_id,
            reason=reason,
        )
