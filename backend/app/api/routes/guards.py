"""
Guards API — Guard location tracking, assignments, and dispatch.
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from pydantic import BaseModel
from typing import Optional
from datetime import datetime, timezone
from app.core.database import get_db
from app.models.user import User, ROLE_GUARD
from app.websocket.manager import ws_manager

router = APIRouter()


class LocationUpdate(BaseModel):
    guard_id: str
    lat: float
    lng: float
    zone_code: Optional[str] = None


class GuardAssignment(BaseModel):
    guard_id: str
    zone_code: str
    task: str
    incident_id: Optional[str] = None


@router.get("/")
async def list_guards(db: AsyncSession = Depends(get_db)):
    """Returns all active guards with their current locations."""
    result = await db.execute(
        select(User).where(User.role == ROLE_GUARD, User.is_active == True)  # noqa
    )
    guards = result.scalars().all()
    return [
        {
            "id": str(g.id),
            "full_name": g.full_name,
            "badge_number": g.badge_number,
            "assigned_zone": g.assigned_zone,
            "last_lat": g.last_lat,
            "last_lng": g.last_lng,
            "last_seen": g.last_seen.isoformat() if g.last_seen else None,
        }
        for g in guards
    ]


@router.post("/location")
async def update_guard_location(data: LocationUpdate, db: AsyncSession = Depends(get_db)):
    """
    Guard PWA calls this every 10 seconds to update GPS location.
    Location is broadcast to admin dashboard in real-time.
    """
    result = await db.execute(select(User).where(User.id == data.guard_id))
    guard = result.scalar_one_or_none()
    if not guard:
        raise HTTPException(404, "Guard not found")

    guard.last_lat = data.lat
    guard.last_lng = data.lng
    guard.last_seen = datetime.now(timezone.utc)
    if data.zone_code:
        guard.assigned_zone = data.zone_code

    await db.commit()

    # Broadcast guard location to admin map
    await ws_manager.broadcast_to_room("admin", {
        "type": "guard_location",
        "guard_id": data.guard_id,
        "guard_name": guard.full_name,
        "lat": data.lat,
        "lng": data.lng,
        "zone_code": data.zone_code or guard.assigned_zone,
    })

    return {"status": "updated"}


@router.post("/assign")
async def assign_guard(data: GuardAssignment):
    """
    Dispatch a guard to a specific zone with a task.
    Sends a direct WebSocket notification to that guard's app.
    """
    await ws_manager.send_to_user(data.guard_id, {
        "type": "assignment",
        "zone_code": data.zone_code,
        "task": data.task,
        "incident_id": data.incident_id,
        "message": f"ASSIGNMENT: Report to Zone {data.zone_code}. Task: {data.task}",
    })

    await ws_manager.broadcast_to_room("admin", {
        "type": "guard_dispatched",
        "guard_id": data.guard_id,
        "zone_code": data.zone_code,
        "task": data.task,
    })

    return {"dispatched": True, "guard_id": data.guard_id, "zone_code": data.zone_code}
