from __future__ import annotations

from typing import Any, Dict, Optional


class FridayError(Exception):
    def __init__(
        self,
        message: str,
        code: str = "INTERNAL_ERROR",
        status_code: int = 500,
        details: Optional[Dict[str, Any]] = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code
        self.details = details or {}


class DatabaseNotConfiguredError(FridayError):
    def __init__(self, message: str = "MONGODB_URI environment variable is not configured.") -> None:
        super().__init__(message, code="DATABASE_NOT_CONFIGURED", status_code=503)


class DatabaseConnectionError(FridayError):
    def __init__(self, message: str = "Unable to connect to MongoDB.") -> None:
        super().__init__(message, code="DATABASE_CONNECTION_ERROR", status_code=503)


class AuthenticationError(FridayError):
    def __init__(self, message: str = "Authentication failed.") -> None:
        super().__init__(message, code="AUTHENTICATION_FAILED", status_code=401)


class AuthorizationError(FridayError):
    def __init__(self, message: str = "You do not have permission to access this resource.") -> None:
        super().__init__(message, code="FORBIDDEN", status_code=403)


class NotFoundError(FridayError):
    def __init__(self, message: str = "Requested resource was not found.") -> None:
        super().__init__(message, code="NOT_FOUND", status_code=404)


class DuplicateBookingError(FridayError):
    def __init__(self, message: str = "This appointment slot is already booked.") -> None:
        super().__init__(message, code="DUPLICATE_BOOKING", status_code=409)


class SlotUnavailableError(FridayError):
    def __init__(self, message: str = "The requested time slot is unavailable.") -> None:
        super().__init__(message, code="SLOT_UNAVAILABLE", status_code=409)


class ValidationDomainError(FridayError):
    def __init__(self, message: str, details: Optional[Dict[str, Any]] = None) -> None:
        super().__init__(message, code="VALIDATION_ERROR", status_code=422, details=details)


class GeminiServiceError(FridayError):
    def __init__(self, message: str = "Gemini AI service is unavailable.") -> None:
        super().__init__(message, code="GEMINI_UNAVAILABLE", status_code=503)


class ToolExecutionError(FridayError):
    def __init__(self, message: str = "Tool execution failed.") -> None:
        super().__init__(message, code="TOOL_EXECUTION_ERROR", status_code=500)
