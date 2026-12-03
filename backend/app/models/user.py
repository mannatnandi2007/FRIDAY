from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field


class UserRegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: str = Field(min_length=5, max_length=120)
    phone: str = Field(default="", max_length=30)
    password: str = Field(min_length=8, max_length=128)
    pin: str = Field(min_length=4, max_length=8, pattern=r"^\d{4,8}$")
    preferred_language: Literal["English", "Hindi", "Hinglish", "Auto-Detect"] = "Hinglish"


class UserLoginRequest(BaseModel):
    email: str = Field(min_length=5, max_length=120)
    password: str = Field(min_length=1, max_length=128)


class UserPreferencesUpdate(BaseModel):
    preferred_language: Optional[Literal["English", "Hindi", "Hinglish", "Auto-Detect"]] = None
    hinglish_mode: Optional[bool] = None
    voice_profile: Optional[Literal["aria_neural", "kieran_warm", "nova_crisp"]] = None
    speaking_rate: Optional[float] = Field(default=None, ge=0.75, le=1.4)
    personality: Optional[Literal["executive_concise", "warm_empathetic", "technical_direct"]] = None
    barge_in_enabled: Optional[bool] = None
    speech_output_enabled: Optional[bool] = None
    browser_voice_uri: Optional[str] = Field(default=None, max_length=200)
    wake_word_enabled: Optional[bool] = None
    theme: Optional[Literal["dark", "light"]] = None


class UserProfileResponse(BaseModel):
    id: str
    name: str
    email: str
    phone: str
    role: Literal["user", "admin"] = "user"
    preferred_language: str
    preferences: dict
    has_completed_welcome_sequence: bool = True
    created_at: datetime
    updated_at: datetime


class AuthTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserProfileResponse
