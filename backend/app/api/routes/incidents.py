"""
Incidents API — Create, update, assign, and resolve incidents.
Used by guards (report), admins (manage), and AI agents (auto-create).
"""
import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
from pydantic import BaseModel
from typing import Optional
from app.core.database import get_db
from app.models.incident import Incident, STATUS_OPEN, STATUS_ASSIGNED, STATUS_RESOLVED
from app.services.crowd_simulator import crowd_simulator
from app.services.gemini_service import classify_threat, dispatch_guard_recommendation
from app.websocket.manager import ws_manager

router = APIRouter()


class IncidentCreate(BaseModel):
    incident_type: str
    severity: str = "MEDIUM"
    title: str
    description: Optional[str] = None
    zone_code: Optional[str] = None
    gate_code: Optional[str] = None
    gps_lat: Optional[float] = None
    gps_lng: Optional[float] = None
    location_description: Optional[str] = None
    reported_by: Optional[str] = None
    reported_by_role: Optional[str] = "guard"


class IncidentUpdate(BaseModel):
    status: Optional[str] = None
    assigned_guard_id: Optional[str] = None
    assigned_guard_name: Optional[str] = None
    human_action_taken: Optional[str] = None
    resolution_notes: Optional[str] = None


def _generate_incident_number() -> str:
    from datetime import date
    today = date.today()
    short_id = str(uuid.uuid4())[:6].upper()
    return f"INC-{today.strftime('%Y%m%d')}-{short_id}"


@router.get("/")
async def list_incidents(
    status: Optional[str] = None,
    severity: Optional[str] = None,
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
):
    query = select(Incident).order_by(desc(Incident.detected_at)).limit(limit)
    if status:
        query = query.where(Incident.status == status)
    if severity:
        query = query.where(Incident.severity == severity)
    result = await db.execute(query)
    return result.scalars().all()


@router.post("/", status_code=201)
async def create_incident(data: IncidentCreate, db: AsyncSession = Depends(get_db)):
    """
    Creates a new incident. If zone_code provided, Gemini analyzes the current
    zone state and provides AI analysis + recommended actions.
    """
    # Get zone context for AI analysis
    zones = crowd_simulator.get_zone_snapshot()
    zone_ctx = next((z for z in zones if z["zone_code"] == data.zone_code), {})
    sensor_data = {"zone_density": zone_ctx.get("density_ratio", 0), "risk_level": zone_ctx.get("risk_level", "LOW")}

    # AI classification
    ai_result = {}
    try:
        ai_result = await classify_threat(
            description=f"{data.incident_type}: {data.description or data.title}",
            zone_context=zone_ctx,
            sensor_data=sensor_data,
        )
    except Exception as e:
        ai_result = {"reasoning": f"AI analysis unavailable: {e}"}

    incident = Incident(
        incident_number=_generate_incident_number(),
        incident_type=data.incident_type,
        severity=ai_result.get("severity", data.severity),
        title=data.title,
        description=data.description,
        zone_code=data.zone_code,
        gate_code=data.gate_code,
        gps_lat=data.gps_lat,
        gps_lng=data.gps_lng,
        location_description=data.location_description,
        reported_by=data.reported_by or "unknown",
        reported_by_role=data.reported_by_role,
        status=STATUS_OPEN,
        ai_analysis=ai_result.get("reasoning"),
        ai_recommended_action=str(ai_result.get("immediate_actions", [])),
        ai_confidence=ai_result.get("confidence"),
        zone_density_at_time=zone_ctx.get("density_ratio"),
        crowd_count_at_time=zone_ctx.get("current_occupancy"),
    )
    db.add(incident)
    await db.commit()
    await db.refresh(incident)

    # Broadcast to admin
    await ws_manager.broadcast_agent_action(
        agent_name="IncidentSystem",
        action=f"New incident: {incident.incident_number}",
        details={
            "incident_number": incident.incident_number,
            "type": incident.incident_type,
            "severity": incident.severity,
            "zone": incident.zone_code,
            "ai_analysis": incident.ai_analysis,
        },
    )

    return incident


@router.get("/{incident_id}")
async def get_incident(incident_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Incident).where(Incident.id == incident_id))
    inc = result.scalar_one_or_none()
    if not inc:
        raise HTTPException(404, "Incident not found")
    return inc


@router.patch("/{incident_id}")
async def update_incident(incident_id: str, data: IncidentUpdate, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Incident).where(Incident.id == incident_id))
    inc = result.scalar_one_or_none()
    if not inc:
        raise HTTPException(404, "Incident not found")

    if data.status:
        inc.status = data.status
        if data.status == STATUS_ASSIGNED and not inc.assigned_at:
            inc.assigned_at = datetime.now(timezone.utc)
            if inc.detected_at:
                delta = (inc.assigned_at - inc.detected_at).seconds
                inc.response_time_seconds = delta
        elif data.status == STATUS_RESOLVED:
            inc.resolved_at = datetime.now(timezone.utc)

    if data.assigned_guard_id:
        inc.assigned_guard_id = data.assigned_guard_id
        inc.assigned_guard_name = data.assigned_guard_name
        inc.status = STATUS_ASSIGNED

    if data.human_action_taken:
        inc.human_action_taken = data.human_action_taken
    if data.resolution_notes:
        inc.resolution_notes = data.resolution_notes

    await db.commit()
    await db.refresh(inc)

    await ws_manager.broadcast_to_room("admin", {
        "type": "incident_update",
        "incident": {
            "id": str(inc.id),
            "incident_number": inc.incident_number,
            "status": inc.status,
            "assigned_guard_name": inc.assigned_guard_name,
        },
    })

    return inc
