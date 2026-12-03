from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

AppointmentStatus = Literal["scheduled", "confirmed", "rescheduled", "cancelled"]


class AppointmentCreateRequest(BaseModel):
    title: str = Field(min_length=2, max_length=140)
    description: str = Field(default="", max_length=600)
    appointment_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    start_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    end_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    channel: Literal["Voice Call", "Video Bridge", "In-Person"] = "Video Bridge"
    client_name: str = Field(default="", max_length=100)
    client_contact: str = Field(default="", max_length=60)
    confirmed: bool = True


class AppointmentRescheduleRequest(BaseModel):
    appointment_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    start_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    end_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    pin: Optional[str] = Field(default=None, min_length=4, max_length=8)
    confirmed: bool = True


class AppointmentCancelRequest(BaseModel):
    reason: str = Field(default="", max_length=400)
    pin: Optional[str] = Field(default=None, min_length=4, max_length=8)
    confirmed: bool = True


class AppointmentResponse(BaseModel):
    id: str
    user_id: str
    title: str
    description: str
    appointment_date: str
    start_time: str
    end_time: str
    channel: str
    client_name: str
    client_contact: str
    status: AppointmentStatus
    confirmation_id: str
    created_at: datetime
    updated_at: datetime
