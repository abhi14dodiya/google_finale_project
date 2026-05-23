from sqlalchemy import Column, String, Integer, Float, Boolean, DateTime, JSON
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func
import uuid
from app.core.database import Base


# Gate operational status
GATE_OPEN = "OPEN"
GATE_CLOSED = "CLOSED"
GATE_THROTTLED = "THROTTLED"    # Slowed — only letting X people/min through
GATE_EMERGENCY_OPEN = "EMERGENCY_OPEN"  # Forced open for evacuation
GATE_VIP_LOCKED = "VIP_LOCKED"  # Locked for VIP passage


class Gate(Base):
    """
    A physical entry/exit gate at the stadium.
    Gates can be opened/closed/throttled by AI agents or admins.
    Queue length and wait time are updated every 5s via simulator/sensors.
    """
    __tablename__ = "gates"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    gate_code = Column(String, unique=True, index=True, nullable=False)  # "G1", "G7", "VIP_GATE_A"
    name = Column(String, nullable=False)                                 # "Main Entrance Gate 1"
    gate_type = Column(String, default="standard")                       # standard / vip / emergency / staff
    zone_code = Column(String, nullable=False)                           # Which zone this gate serves

    # Real-time queue data
    queue_length = Column(Integer, default=0)        # Number of people in queue
    wait_time_minutes = Column(Float, default=0.0)   # Estimated wait time
    throughput_per_min = Column(Integer, default=60) # People processed per minute

    # Operational status
    status = Column(String, default=GATE_OPEN)
    is_entry = Column(Boolean, default=True)   # True = entry, False = exit only
    is_exit = Column(Boolean, default=True)    # True = exit, False = entry only

    # Map position
    map_x = Column(Float, nullable=True)
    map_y = Column(Float, nullable=True)

    # Scan count (ticket scans — real crowd tracking signal)
    scans_last_60s = Column(Integer, default=0)
    scans_total = Column(Integer, default=0)

    # AI status
    ai_controlled = Column(Boolean, default=False)   # AI is managing this gate
    ai_action_reason = Column(String, nullable=True) # Why AI changed status

    # Guard assignment
    assigned_guards = Column(JSON, default=list)     # [guard_user_id, ...]

    last_updated = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    def __repr__(self):
        return f"<Gate {self.gate_code} [{self.status}, queue={self.queue_length}]>"
