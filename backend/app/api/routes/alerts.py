"""
Alerts API — Create and broadcast alerts to admin/guard/fan channels.
"""
import uuid
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
from pydantic import BaseModel
from typing import Optional
from app.core.database import get_db
from app.models.alert import Alert
from app.websocket.manager import ws_manager

router = APIRouter()


class AlertCreate(BaseModel):
    title: str
    message: str
    severity: str = "MEDIUM"
    target: str = "ALL"
    target_zone: Optional[str] = None
    target_guard_id: Optional[str] = None
    incident_id: Optional[str] = None
    include_evacuation_route: bool = False
    evacuation_message: Optional[str] = None
    sent_by: Optional[str] = None


@router.get("/")
async def list_alerts(active_only: bool = True, limit: int = 50, db: AsyncSession = Depends(get_db)):
    query = select(Alert).order_by(desc(Alert.created_at)).limit(limit)
    if active_only:
        query = query.where(Alert.is_active == True)  # noqa
    result = await db.execute(query)
    return result.scalars().all()


@router.post("/", status_code=201)
async def create_alert(data: AlertCreate, db: AsyncSession = Depends(get_db)):
    """Creates and immediately broadcasts an alert via WebSocket."""
    alert = Alert(
        title=data.title,
        message=data.message,
        severity=data.severity,
        target=data.target,
        target_zone=data.target_zone,
        target_guard_id=data.target_guard_id,
        incident_id=data.incident_id,
        channels=["websocket"],
        sent_by=data.sent_by or "admin",
        include_evacuation_route=data.include_evacuation_route,
        evacuation_message=data.evacuation_message,
    )
    db.add(alert)
    await db.commit()
    await db.refresh(alert)

    # Broadcast via WebSocket
    alert_dict = {
        "id": str(alert.id),
        "title": alert.title,
        "message": alert.message,
        "severity": alert.severity,
        "target": alert.target,
        "target_zone": alert.target_zone,
        "include_evacuation_route": alert.include_evacuation_route,
        "evacuation_message": alert.evacuation_message,
        "created_at": alert.created_at.isoformat() if alert.created_at else None,
    }
    await ws_manager.broadcast_alert(alert_dict)

    return alert


@router.delete("/{alert_id}/dismiss")
async def dismiss_alert(alert_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Alert).where(Alert.id == alert_id))
    alert = result.scalar_one_or_none()
    if alert:
        alert.is_active = False
        await db.commit()
    return {"dismissed": True}
