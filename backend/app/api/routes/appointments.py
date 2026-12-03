from __future__ import annotations

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Query, status

from ...core.security import get_current_user
from ...database import get_database
from ...models.appointment import (
    AppointmentCancelRequest,
    AppointmentCreateRequest,
    AppointmentRescheduleRequest,
    AppointmentResponse,
)
from ...services.appointment_service import AppointmentService

router = APIRouter(prefix="/api/appointments", tags=["appointments"])


def _serialize(doc: Dict[str, Any]) -> AppointmentResponse:
    return AppointmentResponse(
        id=str(doc["_id"]),
        user_id=doc["user_id"],
        title=doc["title"],
        description=doc.get("description", ""),
        appointment_date=doc["appointment_date"],
        start_time=doc["start_time"],
        end_time=doc["end_time"],
        channel=doc.get("channel", "Video Bridge"),
        client_name=doc.get("client_name", ""),
        client_contact=doc.get("client_contact", ""),
        status=doc["status"],
        confirmation_id=doc["confirmation_id"],
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


@router.get("/availability")
def check_availability(
    appointment_date: str = Query(..., pattern=r"^\d{4}-\d{2}-\d{2}$"),
    start_time: Optional[str] = Query(default=None, pattern=r"^\d{2}:\d{2}$"),
    _current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> Dict[str, Any]:
    return AppointmentService(db).check_availability(
        appointment_date=appointment_date,
        start_time=start_time,
    )


@router.get("", response_model=List[AppointmentResponse])
def list_appointments(
    appointment_date: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> List[AppointmentResponse]:
    items = AppointmentService(db).list_appointments(
        user_id=str(current_user["_id"]),
        appointment_date=appointment_date,
        status=status_filter,
    )
    return [_serialize(doc) for doc in items]


@router.post(
    "",
    response_model=AppointmentResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_appointment(
    payload: AppointmentCreateRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> AppointmentResponse:
    created = AppointmentService(db).book_appointment(
        user_id=str(current_user["_id"]),
        title=payload.title,
        description=payload.description,
        appointment_date=payload.appointment_date,
        start_time=payload.start_time,
        end_time=payload.end_time,
        channel=payload.channel,
        client_name=payload.client_name,
        client_contact=payload.client_contact,
        confirmed=payload.confirmed,
    )
    return _serialize(created)


@router.get("/{appointment_id}", response_model=AppointmentResponse)
def get_appointment(
    appointment_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> AppointmentResponse:
    doc = AppointmentService(db).get_appointment(
        appointment_id=appointment_id,
        user_id=str(current_user["_id"]),
    )
    return _serialize(doc)


@router.patch("/{appointment_id}", response_model=AppointmentResponse)
def reschedule_appointment(
    appointment_id: str,
    payload: AppointmentRescheduleRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> AppointmentResponse:
    updated = AppointmentService(db).reschedule_appointment(
        appointment_id=appointment_id,
        user_id=str(current_user["_id"]),
        appointment_date=payload.appointment_date,
        start_time=payload.start_time,
        end_time=payload.end_time,
        pin=payload.pin,
        require_pin=payload.pin is not None,
        confirmed=payload.confirmed,
    )
    return _serialize(updated)


@router.post("/{appointment_id}/cancel", response_model=AppointmentResponse)
def cancel_appointment(
    appointment_id: str,
    payload: AppointmentCancelRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> AppointmentResponse:
    updated = AppointmentService(db).cancel_appointment(
        appointment_id=appointment_id,
        user_id=str(current_user["_id"]),
        reason=payload.reason,
        pin=payload.pin,
        require_pin=payload.pin is not None,
        confirmed=payload.confirmed,
    )
    return _serialize(updated)
