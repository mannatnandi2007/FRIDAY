from __future__ import annotations

from typing import Any, Dict, List

from fastapi import APIRouter, Depends

from ...core.security import get_current_user
from ...database import get_database
from ...services.analytics_service import AnalyticsService

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


@router.get("/overview")
def analytics_overview(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> Dict[str, Any]:
    return AnalyticsService(db).get_overview(user_id=str(current_user["_id"]))


@router.get("/calls")
def analytics_calls(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> Dict[str, List[Dict[str, Any]]]:
    calls = AnalyticsService(db).get_calls(user_id=str(current_user["_id"]))
    return {"calls": calls}
