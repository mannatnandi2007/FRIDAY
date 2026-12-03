from __future__ import annotations

from typing import Any, Dict, Optional

from pymongo import ASCENDING, DESCENDING, TEXT, MongoClient
from pymongo.database import Database
from pymongo.errors import PyMongoError

from .config import get_settings
from .core.exceptions import DatabaseConnectionError, DatabaseNotConfiguredError
from .core.logging import logger

_client: Optional[MongoClient] = None
_override_db: Optional[Database] = None


def set_database_override(db: Optional[Database]) -> None:
    """Used by automated tests to inject an isolated test/mongomock database."""
    global _override_db
    _override_db = db


def get_mongo_client() -> MongoClient:
    global _client
    settings = get_settings()
    if not settings.mongodb_uri:
        raise DatabaseNotConfiguredError(
            "MONGODB_URI environment variable is not configured."
        )
    if _client is None:
        _client = MongoClient(
            settings.mongodb_uri,
            serverSelectionTimeoutMS=5000,
            connectTimeoutMS=5000,
        )
    return _client


def get_database() -> Database:
    if _override_db is not None:
        return _override_db
    settings = get_settings()
    client = get_mongo_client()
    try:
        client.admin.command("ping")
    except PyMongoError as exc:
        raise DatabaseConnectionError(
            f"Could not connect to MongoDB Atlas: {exc}"
        ) from exc
    return client[settings.database_name]


def check_database_health() -> Dict[str, Any]:
    if _override_db is not None:
        return {
            "configured": True,
            "connected": True,
            "database": _override_db.name,
            "detail": "Connected to test database override.",
        }
    settings = get_settings()
    if not settings.mongodb_uri:
        return {
            "configured": False,
            "connected": False,
            "database": settings.database_name,
            "detail": "MONGODB_URI is not configured.",
        }
    try:
        client = get_mongo_client()
        client.admin.command("ping")
        return {
            "configured": True,
            "connected": True,
            "database": settings.database_name,
            "detail": "Connected to MongoDB.",
        }
    except Exception as exc:
        return {
            "configured": True,
            "connected": False,
            "database": settings.database_name,
            "detail": str(exc),
        }


def ensure_indexes(db: Database) -> None:
    """Safely create all collection indexes without deleting existing records."""
    # users
    db["users"].create_index([("email", ASCENDING)], unique=True)

    # appointments: lookup by user + date, plus unique active slot index to prevent duplicates
    db["appointments"].create_index([("user_id", ASCENDING), ("appointment_date", ASCENDING)])
    db["appointments"].create_index([("confirmation_id", ASCENDING)], unique=True)
    try:
        db["appointments"].create_index(
            [("appointment_date", ASCENDING), ("start_time", ASCENDING)],
            unique=True,
            partialFilterExpression={"status": {"$in": ["scheduled", "confirmed", "rescheduled"]}},
            name="uniq_active_slot",
        )
    except Exception:
        # Fallback for mongomock or older servers that lack partialFilterExpression support
        db["appointments"].create_index(
            [("appointment_date", ASCENDING), ("start_time", ASCENDING)],
            name="idx_slot_lookup",
        )

    # conversations
    db["conversations"].create_index([("user_id", ASCENDING), ("updated_at", DESCENDING)])
    db["conversations"].create_index([("session_id", ASCENDING)], unique=True)

    # calls
    db["calls"].create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    db["calls"].create_index([("session_id", ASCENDING)])

    # knowledge_base
    try:
        db["knowledge_base"].create_index(
            [("title", TEXT), ("content", TEXT), ("keywords", TEXT)],
            name="kb_text_search",
        )
    except Exception:
        db["knowledge_base"].create_index([("category", ASCENDING)])

    # escalations
    db["escalations"].create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    db["escalations"].create_index([("status", ASCENDING)])

    # failures
    db["failures"].create_index([("failure_type", ASCENDING), ("created_at", DESCENDING)])
    db["failures"].create_index([("session_id", ASCENDING)])

    # improvements
    db["improvements"].create_index([("approval_status", ASCENDING), ("created_at", DESCENDING)])
    db["improvements"].create_index([("version", ASCENDING)])

    # agent_configs
    db["agent_configs"].create_index([("version", ASCENDING)], unique=True)
    db["agent_configs"].create_index([("active", ASCENDING)])

    # tool_events
    db["tool_events"].create_index([("session_id", ASCENDING), ("created_at", DESCENDING)])
    db["tool_events"].create_index([("tool_name", ASCENDING)])

    logger.info("MongoDB indexes ensured safely for database '%s'.", db.name)


def close_mongo_client() -> None:
    global _client
    if _client is not None:
        _client.close()
        _client = None
