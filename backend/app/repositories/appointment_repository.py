from __future__ import annotations

import secrets
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from bson import ObjectId
from pymongo import ASCENDING
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError

from ..core.exceptions import (
    AuthorizationError,
    DuplicateBookingError,
    NotFoundError,
    SlotUnavailableError,
)

ACTIVE_STATUSES = ("scheduled", "confirmed", "rescheduled")


def _times_overlap(start_a: str, end_a: str, start_b: str, end_b: str) -> bool:
    return start_a < end_b and start_b < end_a


class AppointmentRepository:
    def __init__(self, db: Database) -> None:
        self.collection = db["appointments"]

    def list_by_user(
        self,
        user_id: str,
        appointment_date: Optional[str] = None,
        status: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        query: Dict[str, Any] = {"user_id": user_id}
        if appointment_date:
            query["appointment_date"] = appointment_date
        if status and status != "all":
            query["status"] = status
        return list(
            self.collection.find(query).sort(
                [("appointment_date", ASCENDING), ("start_time", ASCENDING)]
            )
        )

    def find_active_on_date(self, appointment_date: str) -> List[Dict[str, Any]]:
        return list(
            self.collection.find(
                {
                    "appointment_date": appointment_date,
                    "status": {"$in": list(ACTIVE_STATUSES)},
                }
            ).sort("start_time", ASCENDING)
        )

    def has_slot_conflict(
        self,
        appointment_date: str,
        start_time: str,
        end_time: str,
        exclude_id: Optional[str] = None,
    ) -> bool:
        existing = self.find_active_on_date(appointment_date)
        for doc in existing:
            if exclude_id and str(doc["_id"]) == exclude_id:
                continue
            if _times_overlap(start_time, end_time, doc["start_time"], doc["end_time"]):
                return True
        return False

    def get_by_id_for_user(self, appointment_id: str, user_id: str) -> Dict[str, Any]:
        doc = None
        if ObjectId.is_valid(appointment_id):
            doc = self.collection.find_one({"_id": ObjectId(appointment_id)})
        if doc is None:
            doc = self.collection.find_one({"confirmation_id": appointment_id})
        if doc is None:
            raise NotFoundError(f"Appointment '{appointment_id}' was not found.")
        if doc.get("user_id") != user_id:
            raise AuthorizationError("You do not own this appointment.")
        return doc

    def create_appointment(
        self,
        *,
        user_id: str,
        title: str,
        description: str,
        appointment_date: str,
        start_time: str,
        end_time: str,
        channel: str,
        client_name: str,
        client_contact: str,
    ) -> Dict[str, Any]:
        if self.has_slot_conflict(appointment_date, start_time, end_time):
            raise DuplicateBookingError(
                f"Time slot {start_time}-{end_time} on {appointment_date} is already booked."
            )

        now = datetime.now(timezone.utc)
        confirmation_id = f"APT-{secrets.token_hex(3).upper()}"
        doc = {
            "user_id": user_id,
            "title": title.strip(),
            "description": description.strip(),
            "appointment_date": appointment_date,
            "start_time": start_time,
            "end_time": end_time,
            "channel": channel,
            "client_name": client_name.strip(),
            "client_contact": client_contact.strip(),
            "status": "confirmed",
            "confirmation_id": confirmation_id,
            "created_at": now,
            "updated_at": now,
        }
        try:
            res = self.collection.insert_one(doc)
        except DuplicateKeyError as exc:
            raise DuplicateBookingError(
                f"Duplicate booking detected for {appointment_date} at {start_time}."
            ) from exc

        verified = self.collection.find_one({"_id": res.inserted_id})
        if not verified:
            raise RuntimeError("Appointment insert could not be verified in MongoDB.")
        return verified

    def reschedule_appointment(
        self,
        *,
        appointment_id: str,
        user_id: str,
        appointment_date: str,
        start_time: str,
        end_time: str,
    ) -> Dict[str, Any]:
        current = self.get_by_id_for_user(appointment_id, user_id)
        if current["status"] == "cancelled":
            raise SlotUnavailableError("Cancelled appointments cannot be rescheduled.")

        current_id_str = str(current["_id"])
        if self.has_slot_conflict(
            appointment_date, start_time, end_time, exclude_id=current_id_str
        ):
            raise SlotUnavailableError(
                f"Slot {start_time}-{end_time} on {appointment_date} is unavailable."
            )

        now = datetime.now(timezone.utc)
        try:
            result = self.collection.update_one(
                {
                    "_id": current["_id"],
                    "user_id": user_id,
                    "status": {"$ne": "cancelled"},
                },
                {
                    "$set": {
                        "appointment_date": appointment_date,
                        "start_time": start_time,
                        "end_time": end_time,
                        "status": "rescheduled",
                        "updated_at": now,
                    }
                },
            )
        except DuplicateKeyError as exc:
            raise SlotUnavailableError(
                f"Slot {start_time} on {appointment_date} is already occupied."
            ) from exc

        if result.matched_count == 0:
            raise NotFoundError("Appointment update failed ownership or status check.")

        verified = self.collection.find_one({"_id": current["_id"], "user_id": user_id})
        if not verified:
            raise RuntimeError("Rescheduled appointment could not be verified.")
        return verified

    def cancel_appointment(
        self,
        *,
        appointment_id: str,
        user_id: str,
        reason: str,
    ) -> Dict[str, Any]:
        current = self.get_by_id_for_user(appointment_id, user_id)
        now = datetime.now(timezone.utc)
        note_suffix = f" [Cancelled: {reason.strip()}]" if reason.strip() else ""
        updated_desc = f"{current.get('description', '')}{note_suffix}".strip()

        result = self.collection.update_one(
            {"_id": current["_id"], "user_id": user_id},
            {
                "$set": {
                    "status": "cancelled",
                    "description": updated_desc,
                    "updated_at": now,
                }
            },
        )
        if result.matched_count == 0:
            raise NotFoundError("Appointment cancellation failed ownership check.")

        verified = self.collection.find_one({"_id": current["_id"], "user_id": user_id})
        if not verified or verified["status"] != "cancelled":
            raise RuntimeError("Cancelled status could not be verified in MongoDB.")
        return verified
