from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from bson import ObjectId
from pymongo import DESCENDING
from pymongo.database import Database

from ..core.exceptions import NotFoundError


class KnowledgeRepository:
    def __init__(self, db: Database) -> None:
        self.collection = db["knowledge_base"]

    def list_documents(self, category: Optional[str] = None) -> List[Dict[str, Any]]:
        query: Dict[str, Any] = {}
        if category and category.lower() != "all":
            query["category"] = category
        return list(self.collection.find(query).sort("updated_at", DESCENDING))

    def search_documents(self, query: str, limit: int = 5) -> List[Dict[str, Any]]:
        cleaned = query.strip()
        if not cleaned:
            return []

        # Try MongoDB $text search first, then safe escaped regex keyword fallback
        try:
            text_matches = list(
                self.collection.find(
                    {"$text": {"$search": cleaned}},
                    {"score": {"$meta": "textScore"}},
                )
                .sort([("score", {"$meta": "textScore"})])
                .limit(limit)
            )
            if text_matches:
                return text_matches
        except Exception:
            pass

        tokens = [re.escape(t) for t in cleaned.split() if len(t) >= 2][:6]
        if not tokens:
            tokens = [re.escape(cleaned)]
        pattern = "|".join(tokens)
        return list(
            self.collection.find(
                {
                    "$or": [
                        {"title": {"$regex": pattern, "$options": "i"}},
                        {"content": {"$regex": pattern, "$options": "i"}},
                        {"keywords": {"$regex": pattern, "$options": "i"}},
                        {"category": {"$regex": pattern, "$options": "i"}},
                    ]
                }
            ).limit(limit)
        )

    def create_document(
        self,
        *,
        title: str,
        content: str,
        category: str,
        keywords: List[str],
        source: str,
    ) -> Dict[str, Any]:
        now = datetime.now(timezone.utc)
        doc = {
            "title": title.strip(),
            "content": content.strip(),
            "category": category.strip(),
            "keywords": [k.strip().lower() for k in keywords if k.strip()],
            "source": source.strip(),
            "created_at": now,
            "updated_at": now,
        }
        res = self.collection.insert_one(doc)
        created = self.collection.find_one({"_id": res.inserted_id})
        if not created:
            raise RuntimeError("Failed to verify persisted knowledge document.")
        return created

    def update_document(
        self, document_id: str, updates: Dict[str, Any]
    ) -> Dict[str, Any]:
        if not ObjectId.is_valid(document_id):
            raise NotFoundError("Invalid knowledge document ID.")
        oid = ObjectId(document_id)
        existing = self.collection.find_one({"_id": oid})
        if not existing:
            raise NotFoundError("Knowledge document not found.")

        set_fields: Dict[str, Any] = {"updated_at": datetime.now(timezone.utc)}
        for field in ("title", "content", "category", "source"):
            if field in updates and updates[field] is not None:
                set_fields[field] = str(updates[field]).strip()
        if "keywords" in updates and updates["keywords"] is not None:
            set_fields["keywords"] = [
                str(k).strip().lower() for k in updates["keywords"] if str(k).strip()
            ]

        self.collection.update_one({"_id": oid}, {"$set": set_fields})
        return self.collection.find_one({"_id": oid}) or existing

    def delete_document(self, document_id: str) -> None:
        if not ObjectId.is_valid(document_id):
            raise NotFoundError("Invalid knowledge document ID.")
        res = self.collection.delete_one({"_id": ObjectId(document_id)})
        if res.deleted_count == 0:
            raise NotFoundError("Knowledge document not found.")
