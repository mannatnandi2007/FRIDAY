from __future__ import annotations

import logging
import re
from typing import Any, Dict

_SECRET_PATTERNS = [
    re.compile(r"(AIza[0-9A-Za-z\-_]{20,})"),
    re.compile(r"(mongodb(?:\+srv)?://[^\s]+)"),
    re.compile(r"(Bearer\s+[A-Za-z0-9\-_\.]+)"),
]

_SENSITIVE_KEYS = {
    "password",
    "password_hash",
    "pin",
    "pin_hash",
    "token",
    "authorization",
    "gemini_api_key",
    "mongodb_uri",
    "jwt_secret",
}


def redact_string(value: str) -> str:
    result = value
    for pattern in _SECRET_PATTERNS:
        result = pattern.sub("[REDACTED]", result)
    return result


def sanitize_dict(payload: Dict[str, Any]) -> Dict[str, Any]:
    cleaned: Dict[str, Any] = {}
    for k, v in payload.items():
        if k.lower() in _SENSITIVE_KEYS:
            cleaned[k] = "[REDACTED]"
        elif isinstance(v, dict):
            cleaned[k] = sanitize_dict(v)
        elif isinstance(v, str):
            cleaned[k] = redact_string(v)
        else:
            cleaned[k] = v
    return cleaned


class SecretRedactingFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            record.msg = redact_string(record.msg)
        return True


def configure_logging() -> logging.Logger:
    logger = logging.getLogger("friday")
    if not logger.handlers:
        handler = logging.StreamHandler()
        formatter = logging.Formatter(
            "%(asctime)s | %(levelname)s | %(name)s | %(message)s"
        )
        handler.setFormatter(formatter)
        handler.addFilter(SecretRedactingFilter())
        logger.addHandler(handler)
    logger.setLevel(logging.INFO)
    return logger


logger = configure_logging()
