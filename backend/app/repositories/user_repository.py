from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, Optional

from bson import ObjectId
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError

from ..core.exceptions import AuthenticationError, NotFoundError, ValidationDomainError


class UserRepository:
    def __init__(self, db: Database) -> None:
        self.collection = db["users"]

    def find_by_email(self, email: str) -> Optional[Dict[str, Any]]:
        return self.collection.find_one({"email": email.strip().lower()})

    def find_by_id(self, user_id: str) -> Optional[Dict[str, Any]]:
        try:
            oid = ObjectId(user_id)
        except Exception:
            return None
        return self.collection.find_one({"_id": oid})

    def create_user(
        self,
        *,
        name: str,
        email: str,
        phone: str,
        password_hash: str,
        pin_hash: str,
        preferred_language: str,
        role: str = "user",
    ) -> Dict[str, Any]:
        now = datetime.now(timezone.utc)
        doc = {
            "name": name.strip(),
            "email": email.strip().lower(),
            "phone": phone.strip(),
            "role": "admin" if role == "admin" else "user",
            "password_hash": password_hash,
            "pin_hash": pin_hash,
            "preferred_language": preferred_language,
            "has_completed_welcome_sequence": False,
            "preferences": {
                "voice_profile": "aria_neural",
                "speaking_rate": 0.96,
                "hinglish_mode": preferred_language == "Hinglish",
                "personality": "executive_concise",
                "barge_in_enabled": True,
                "speech_output_enabled": True,
                "browser_voice_uri": "",
                "wake_word_enabled": False,
                "theme": "dark",
            },
            "created_at": now,
            "updated_at": now,
        }
        try:
            res = self.collection.insert_one(doc)
        except DuplicateKeyError as exc:
            raise ValidationDomainError("An account with this email already exists.") from exc

        created = self.collection.find_one({"_id": res.inserted_id})
        if not created:
            raise RuntimeError("Failed to verify persisted user record.")
        return created

    def update_preferences(
        self, user_id: str, updates: Dict[str, Any]
    ) -> Dict[str, Any]:
        try:
            oid = ObjectId(user_id)
        except Exception as exc:
            raise AuthenticationError("Invalid user identifier.") from exc

        existing = self.collection.find_one({"_id": oid})
        if not existing:
            raise NotFoundError("User profile not found.")

        prefs = dict(existing.get("preferences") or {})
        set_fields: Dict[str, Any] = {"updated_at": datetime.now(timezone.utc)}

        if "preferred_language" in updates and updates["preferred_language"] is not None:
            set_fields["preferred_language"] = updates["preferred_language"]

        for key in (
            "hinglish_mode",
            "voice_profile",
            "speaking_rate",
            "personality",
            "barge_in_enabled",
            "speech_output_enabled",
            "browser_voice_uri",
            "wake_word_enabled",
            "theme",
        ):
            if key in updates and updates[key] is not None:
                prefs[key] = updates[key]

        set_fields["preferences"] = prefs
        self.collection.update_one({"_id": oid}, {"$set": set_fields})
        updated = self.collection.find_one({"_id": oid})
        if not updated:
            raise NotFoundError("User profile disappeared after update.")
        return updated

    def mark_welcome_completed(self, user_id: str) -> Dict[str, Any]:
        try:
            oid = ObjectId(user_id)
        except Exception as exc:
            raise AuthenticationError("Invalid user identifier.") from exc

        existing = self.collection.find_one({"_id": oid})
        if not existing:
            raise NotFoundError("User profile not found.")

        if not existing.get("has_completed_welcome_sequence", False):
            self.collection.update_one(
                {"_id": oid},
                {
                    "$set": {
                        "has_completed_welcome_sequence": True,
                        "updated_at": datetime.now(timezone.utc),
                    }
                },
            )
        updated = self.collection.find_one({"_id": oid})
        if not updated:
            raise NotFoundError("User profile disappeared after update.")
        return updated
