from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from pydantic import ValidationError
from pymongo.errors import PyMongoError

from ..core.exceptions import FridayError
from ..core.logging import logger


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(FridayError)
    async def friday_error_handler(_request: Request, exc: FridayError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "error": exc.code,
                "message": exc.message,
                "details": exc.details,
            },
        )

    @app.exception_handler(ValidationError)
    async def pydantic_error_handler(_request: Request, exc: ValidationError) -> JSONResponse:
        return JSONResponse(
            status_code=422,
            content={
                "error": "VALIDATION_ERROR",
                "message": "Invalid request payload.",
                "details": exc.errors(),
            },
        )

    @app.exception_handler(PyMongoError)
    async def pymongo_error_handler(_request: Request, exc: PyMongoError) -> JSONResponse:
        logger.error("MongoDB operation failed: %s", exc)
        return JSONResponse(
            status_code=503,
            content={
                "error": "DATABASE_ERROR",
                "message": "Database operation failed.",
            },
        )

    @app.exception_handler(Exception)
    async def unhandled_error_handler(_request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled backend exception: %s", exc)
        return JSONResponse(
            status_code=500,
            content={
                "error": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected server error occurred.",
            },
        )
