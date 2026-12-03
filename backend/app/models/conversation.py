from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    session_id: Optional[str] = Field(default=None, max_length=100)
    language: Optional[str] = Field(default=None, max_length=40)
    hinglish_mode: bool = True
    pin: Optional[str] = Field(default=None, min_length=4, max_length=8)
    confirm_action: Optional[bool] = None


class AgentStructuredResponse(BaseModel):
    response: str
    intent: str
    action_required: bool
    action_status: str
    data: Dict[str, Any] = Field(default_factory=dict)
    confirmation_required: bool = False
    session_id: str


class VoiceTranscribeRequest(BaseModel):
    transcript: str = Field(min_length=1, max_length=2000)
    confidence: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    language: str = Field(default="Hinglish", max_length=40)
    session_id: Optional[str] = Field(default=None, max_length=100)


class VoiceSpeakRequest(BaseModel):
    text: str = Field(min_length=1, max_length=3000)
    voice_profile: str = Field(default="aria_neural", max_length=40)
    speaking_rate: float = Field(default=1.0, ge=0.75, le=1.4)
    language: str = Field(default="Hinglish", max_length=40)


class EscalationCreateRequest(BaseModel):
    session_id: str = Field(min_length=1, max_length=100)
    reason: str = Field(min_length=3, max_length=500)
    conversation_summary: str = Field(min_length=3, max_length=1500)
    priority: Literal["high", "medium", "low"] = "medium"


class EscalationResponse(BaseModel):
    id: str
    user_id: str
    session_id: str
    reason: str
    conversation_summary: str
    priority: str
    status: str
    created_at: datetime
    resolved_at: Optional[datetime] = None


class ConversationSummaryResponse(BaseModel):
    id: str
    session_id: str
    language: str
    status: str
    messages: List[Dict[str, Any]]
    started_at: datetime
    updated_at: datetime
