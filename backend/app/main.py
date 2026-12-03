from __future__ import annotations

from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .api.routes import (
    analytics,
    appointments,
    auth,
    calls,
    chat,
    conversations,
    evolution,
    health,
    knowledge,
    voice,
)
from .config import get_settings
from .core.logging import logger
from .database import close_mongo_client, ensure_indexes, get_database
from .middleware.error_handler import register_exception_handlers
from .middleware.request_logger import RequestLoggerMiddleware


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    if settings.mongodb_uri:
        try:
            db = get_database()
            ensure_indexes(db)
        except Exception as exc:
            logger.warning("Startup MongoDB initialization skipped: %s", exc)
    else:
        logger.warning(
            "MONGODB_URI is not set. Database endpoints will return 503 until configured."
        )
    yield
    close_mongo_client()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="FRIDAY AI Assistant Backend",
        version="1.0.0",
        description="FastAPI + MongoDB + Gemini + MCP backend for the FRIDAY personal voice assistant.",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )
    app.add_middleware(RequestLoggerMiddleware)
    register_exception_handlers(app)

    app.include_router(health.router)
    app.include_router(auth.router)
    app.include_router(chat.router)
    app.include_router(voice.router)
    app.include_router(voice.ws_router)
    app.include_router(appointments.router)
    app.include_router(conversations.router)
    app.include_router(knowledge.router)
    app.include_router(analytics.router)
    app.include_router(calls.router)
    app.include_router(evolution.router)

    return app


app = create_app()
