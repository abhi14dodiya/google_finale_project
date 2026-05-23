"""
Fans API — Fan check-in, seat lookup, navigation, and emergency routes.
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from pydantic import BaseModel
from typing import Optional
from app.core.database import get_db
from app.models.user import User, ROLE_FAN
from app.services.crowd_simulator import crowd_simulator

router = APIRouter()


class FanCheckin(BaseModel):
    fan_id: str
    seat_number: str
    section: str
    gate_used: Optional[str] = None


class NavigationRequest(BaseModel):
    fan_id: str
    destination: str   # "EXIT" | "TOILET" | "FOOD" | "MEDICAL" | "SEAT"


@router.post("/checkin")
async def fan_checkin(data: FanCheckin, db: AsyncSession = Depends(get_db)):
    """Records fan entry and their seat for navigation purposes."""
    result = await db.execute(select(User).where(User.id == data.fan_id))
    fan = result.scalar_one_or_none()
    if fan:
        fan.seat_number = data.seat_number
        fan.section = data.section
        await db.commit()
    return {"checked_in": True, "seat": data.seat_number, "section": data.section}


@router.get("/{fan_id}/navigation")
async def get_navigation(fan_id: str, destination: str = "EXIT", db: AsyncSession = Depends(get_db)):
    """
    Returns navigation instructions for a fan to reach their destination.
    In emergency mode, returns fastest safe exit route.
    """
    result = await db.execute(select(User).where(User.id == fan_id))
    fan = result.scalar_one_or_none()

    gates = crowd_simulator.get_gate_snapshot()
    # Find least congested gate
    open_gates = [g for g in gates if g["status"] in ("OPEN", "EMERGENCY_OPEN")]
    open_gates.sort(key=lambda g: g["wait_time_minutes"])

    best_gate = open_gates[0] if open_gates else None

    return {
        "fan_section": fan.section if fan else "Unknown",
        "fan_seat": fan.seat_number if fan else "Unknown",
        "destination": destination,
        "recommended_gate": best_gate["gate_code"] if best_gate else "G1",
        "wait_time_minutes": best_gate["wait_time_minutes"] if best_gate else 0,
        "instructions": f"Head to {best_gate['gate_code'] if best_gate else 'nearest gate'} — estimated {best_gate['wait_time_minutes'] if best_gate else 0} min wait.",
        "all_gates": [
            {"gate_code": g["gate_code"], "wait_time_minutes": g["wait_time_minutes"], "status": g["status"]}
            for g in open_gates[:5]
        ],
    }


@router.get("/status/gates")
async def public_gate_status():
    """Public endpoint — fans can check gate wait times without auth."""
    gates = crowd_simulator.get_gate_snapshot()
    return [
        {
            "gate_code": g["gate_code"],
            "name": g["name"],
            "status": g["status"],
            "wait_time_minutes": g["wait_time_minutes"],
            "queue_length": g["queue_length"],
        }
        for g in gates
        if g.get("gate_type") not in ("staff", "vip")
    ]
