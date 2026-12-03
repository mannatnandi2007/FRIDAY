from __future__ import annotations

from typing import Any, Dict, Optional

from pymongo.database import Database

from ..services.appointment_service import AppointmentService


def serialize_appointment(doc: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": str(doc["_id"]),
        "user_id": doc["user_id"],
        "title": doc["title"],
        "description": doc.get("description", ""),
        "appointment_date": doc["appointment_date"],
        "start_time": doc["start_time"],
        "end_time": doc["end_time"],
        "channel": doc.get("channel", "Video Bridge"),
        "client_name": doc.get("client_name", ""),
        "client_contact": doc.get("client_contact", ""),
        "status": doc["status"],
        "confirmation_id": doc["confirmation_id"],
        "created_at": doc["created_at"].isoformat(),
        "updated_at": doc["updated_at"].isoformat(),
    }


def tool_check_availability(
    db: Database,
    *,
    appointment_date: str,
    start_time: Optional[str] = None,
    end_time: Optional[str] = None,
) -> Dict[str, Any]:
    service = AppointmentService(db)
    return service.check_availability(
        appointment_date=appointment_date,
        start_time=start_time,
        end_time=end_time,
    )


def tool_book_appointment(
    db: Database,
    *,
    user_id: str,
    title: str,
    appointment_date: str,
    start_time: str,
    end_time: Optional[str] = None,
    description: str = "",
    channel: str = "Video Bridge",
    client_name: str = "",
    client_contact: str = "",
    confirmed: bool = True,
) -> Dict[str, Any]:
    service = AppointmentService(db)
    created = service.book_appointment(
        user_id=user_id,
        title=title,
        appointment_date=appointment_date,
        start_time=start_time,
        end_time=end_time,
        description=description,
        channel=channel,
        client_name=client_name,
        client_contact=client_contact,
        confirmed=confirmed,
    )
    return serialize_appointment(created)


def tool_get_appointments(
    db: Database,
    *,
    user_id: str,
    appointment_date: Optional[str] = None,
    status: Optional[str] = None,
) -> Dict[str, Any]:
    service = AppointmentService(db)
    items = service.list_appointments(
        user_id=user_id,
        appointment_date=appointment_date,
        status=status,
    )
    return {"appointments": [serialize_appointment(item) for item in items]}


def tool_reschedule_appointment(
    db: Database,
    *,
    appointment_id: str,
    user_id: str,
    appointment_date: str,
    start_time: str,
    end_time: Optional[str] = None,
    pin: Optional[str] = None,
    require_pin: bool = False,
    confirmed: bool = True,
) -> Dict[str, Any]:
    service = AppointmentService(db)
    updated = service.reschedule_appointment(
        appointment_id=appointment_id,
        user_id=user_id,
        appointment_date=appointment_date,
        start_time=start_time,
        end_time=end_time,
        pin=pin,
        require_pin=require_pin,
        confirmed=confirmed,
    )
    return serialize_appointment(updated)


def tool_cancel_appointment(
    db: Database,
    *,
    appointment_id: str,
    user_id: str,
    reason: str = "",
    pin: Optional[str] = None,
    require_pin: bool = False,
    confirmed: bool = True,
) -> Dict[str, Any]:
    service = AppointmentService(db)
    updated = service.cancel_appointment(
        appointment_id=appointment_id,
        user_id=user_id,
        reason=reason,
        pin=pin,
        require_pin=require_pin,
        confirmed=confirmed,
    )
    return serialize_appointment(updated)
