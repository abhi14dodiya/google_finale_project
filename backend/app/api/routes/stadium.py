"""
Stadium REST API — zones, gates, simulator control, live snapshot.
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update
from app.core.database import get_db
from app.models.stadium_zone import StadiumZone
from app.models.gate import Gate
from app.services.crowd_simulator import crowd_simulator, MatchPhase
from app.websocket.manager import ws_manager

router = APIRouter()


@router.get("/snapshot")
async def get_live_snapshot():
    """
    Returns the live crowd snapshot from the in-memory simulator.
    Fast — no DB hit. Used by the admin dashboard heatmap (polls every 3s).
    """
    zones = crowd_simulator.get_zone_snapshot()
    gates = crowd_simulator.get_gate_snapshot()

    total_capacity = sum(z["capacity"] for z in zones if z["zone_code"] != "FIELD")
    total_occupancy = sum(z["current_occupancy"] for z in zones if z["zone_code"] != "FIELD")
    critical_zones = [z for z in zones if z["risk_level"] in ("HIGH", "CRITICAL", "CRUSH_IMMINENT")]

    return {
        "match_phase": crowd_simulator.match_phase,
        "total_capacity": total_capacity,
        "total_occupancy": total_occupancy,
        "overall_density": round(total_occupancy / total_capacity, 4) if total_capacity else 0,
        "zones": zones,
        "gates": gates,
        "critical_zones": [z["zone_code"] for z in critical_zones],
        "active_surges": list(crowd_simulator._active_surge_zones),
    }


@router.get("/zones")
async def get_zones(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(StadiumZone).order_by(StadiumZone.zone_code))
    return result.scalars().all()


@router.get("/gates")
async def get_gates(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Gate).order_by(Gate.gate_code))
    return result.scalars().all()


@router.post("/gates/{gate_code}/status")
async def update_gate_status(gate_code: str, status: str, reason: str = "Manual override"):
    """
    Admin override — manually open/close/throttle a gate.
    Also updates the in-memory simulator and broadcasts to all clients.
    """
    valid_statuses = ("OPEN", "CLOSED", "THROTTLED", "EMERGENCY_OPEN")
    if status not in valid_statuses:
        raise HTTPException(400, f"Invalid status. Use: {valid_statuses}")

    crowd_simulator.set_gate_status(gate_code, status)

    await ws_manager.broadcast_agent_action(
        agent_name="AdminOverride",
        action=f"Gate {gate_code} → {status}",
        details={"gate_code": gate_code, "new_status": status, "reason": reason},
    )
    await ws_manager.broadcast_to_room("admin", {
        "type": "gate_update",
        "gates": crowd_simulator.get_gate_snapshot(),
    })

    return {"gate_code": gate_code, "status": status, "reason": reason}


@router.post("/simulator/phase")
async def set_match_phase(phase: str):
    """Dev/demo endpoint — change match phase to simulate different crowd states."""
    try:
        p = MatchPhase(phase)
    except ValueError:
        raise HTTPException(400, f"Invalid phase. Use: {[p.value for p in MatchPhase]}")
    crowd_simulator.set_phase(p)
    await ws_manager.broadcast_to_room("admin", {
        "type": "phase_change",
        "phase": phase,
    })
    return {"match_phase": phase}


@router.post("/simulator/surge")
async def trigger_surge(zone_code: str):
    """Dev/demo endpoint — manually trigger a crowd surge in a zone."""
    crowd_simulator.trigger_surge(zone_code)
    await ws_manager.broadcast_agent_action(
        agent_name="SimulatorControl",
        action=f"Crowd surge triggered in zone {zone_code}",
        details={"zone_code": zone_code},
    )
    return {"zone_code": zone_code, "surge": "triggered"}
