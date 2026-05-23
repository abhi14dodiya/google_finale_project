"""
VIP Transfer API — Plan, activate, and complete VIP movements.
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from app.core.database import get_db
from app.models.vip_transfer import VIPTransfer, VIP_STATUS_ACTIVE, VIP_STATUS_COMPLETED
from app.services.crowd_simulator import crowd_simulator
from app.services.gemini_service import generate_vip_plan
from app.websocket.manager import ws_manager

router = APIRouter()


class VIPTransferCreate(BaseModel):
    vip_name: str
    vip_level: str = "CELEBRITY"
    vip_code: Optional[str] = None
    entry_gate: str
    destination_zone: str
    exit_gate: Optional[str] = None
    scheduled_arrival: Optional[datetime] = None
    transfer_duration_minutes: int = 10
    requires_sweep: bool = False


@router.get("/")
async def list_transfers(db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(VIPTransfer).order_by(desc(VIPTransfer.created_at)).limit(20)
    )
    return result.scalars().all()


@router.post("/", status_code=201)
async def create_transfer(data: VIPTransferCreate, db: AsyncSession = Depends(get_db)):
    """
    Creates a VIP transfer plan. Gemini automatically generates:
    - Which zones to lock
    - Guard checkpoint assignments
    - Fan diversion messages
    """
    # Get current state for AI planning
    zones = crowd_simulator.get_zone_snapshot()
    # Simplified guard list (real system fetches from DB)
    guards_available = [{"id": "mock_guard_1", "name": "Guard 1", "zone": "E1"}]

    vip_dict = data.model_dump()
    vip_dict["scheduled_arrival"] = data.scheduled_arrival.isoformat() if data.scheduled_arrival else None

    try:
        ai_plan = await generate_vip_plan(
            vip_transfer=vip_dict,
            current_zones=zones,
            available_guards=guards_available,
        )
    except Exception as e:
        ai_plan = {"error": str(e)}

    transfer = VIPTransfer(
        vip_name=data.vip_name,
        vip_level=data.vip_level,
        vip_code=data.vip_code,
        entry_gate=data.entry_gate,
        destination_zone=data.destination_zone,
        exit_gate=data.exit_gate,
        scheduled_arrival=data.scheduled_arrival,
        transfer_duration_minutes=data.transfer_duration_minutes,
        requires_sweep=data.requires_sweep,
        corridor_path=ai_plan.get("corridor_path", []),
        locked_zones=ai_plan.get("zones_to_lock", []),
        escort_guard_ids=ai_plan.get("guard_assignments", []),
        ai_notes=str(ai_plan.get("security_notes", "")),
    )
    db.add(transfer)
    await db.commit()
    await db.refresh(transfer)

    await ws_manager.broadcast_agent_action(
        agent_name="VIPEscortAgent",
        action=f"VIP transfer plan created for {data.vip_name}",
        details={"vip_level": data.vip_level, "route": ai_plan.get("corridor_path", [])},
    )

    return {"transfer": transfer, "ai_plan": ai_plan}


@router.post("/{transfer_id}/activate")
async def activate_transfer(transfer_id: str, db: AsyncSession = Depends(get_db)):
    """Activates the VIP transfer — locks corridors, notifies guards."""
    result = await db.execute(select(VIPTransfer).where(VIPTransfer.id == transfer_id))
    transfer = result.scalar_one_or_none()
    if not transfer:
        raise HTTPException(404, "Transfer not found")

    transfer.status = VIP_STATUS_ACTIVE
    transfer.actual_arrival = datetime.utcnow()
    await db.commit()

    # Lock zones in simulator
    for zone_code in (transfer.locked_zones or []):
        if zone_code in crowd_simulator._zone_states:
            crowd_simulator._zone_states[zone_code]["is_locked"] = True
            crowd_simulator._zone_states[zone_code]["lock_reason"] = "VIP_TRANSFER"

    await ws_manager.broadcast_alert({
        "id": str(transfer.id),
        "title": "VIP Corridor Active",
        "message": f"Certain areas are temporarily restricted. Please follow guard instructions.",
        "severity": "MEDIUM",
        "target": "FANS",
        "created_at": datetime.utcnow().isoformat(),
    })

    return {"status": "activated", "locked_zones": transfer.locked_zones}


@router.post("/{transfer_id}/complete")
async def complete_transfer(transfer_id: str, db: AsyncSession = Depends(get_db)):
    """Marks transfer complete and unlocks all zones."""
    result = await db.execute(select(VIPTransfer).where(VIPTransfer.id == transfer_id))
    transfer = result.scalar_one_or_none()
    if not transfer:
        raise HTTPException(404, "Transfer not found")

    transfer.status = VIP_STATUS_COMPLETED
    transfer.actual_departure = datetime.utcnow()
    await db.commit()

    # Unlock zones
    for zone_code in (transfer.locked_zones or []):
        if zone_code in crowd_simulator._zone_states:
            crowd_simulator._zone_states[zone_code]["is_locked"] = False
            crowd_simulator._zone_states[zone_code]["lock_reason"] = None

    await ws_manager.broadcast_to_room("admin", {"type": "vip_transfer_complete", "transfer_id": transfer_id})
    return {"status": "completed"}
