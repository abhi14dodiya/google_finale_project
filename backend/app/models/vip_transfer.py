from sqlalchemy import Column, String, Integer, Float, Boolean, DateTime, Text, JSON
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func
import uuid
from app.core.database import Base


# VIP security levels
VIP_LEVEL_1 = "HEAD_OF_STATE"    # President, PM — maximum security
VIP_LEVEL_2 = "MINISTER"         # Senior officials
VIP_LEVEL_3 = "CELEBRITY"        # Cricketers, actors, sports stars
VIP_LEVEL_4 = "CORPORATE"        # Box holders, sponsors

# Transfer status
VIP_STATUS_SCHEDULED = "SCHEDULED"
VIP_STATUS_ACTIVE = "ACTIVE"       # Transfer in progress
VIP_STATUS_COMPLETED = "COMPLETED"
VIP_STATUS_CANCELLED = "CANCELLED"
VIP_STATUS_EMERGENCY_HOLD = "EMERGENCY_HOLD"


class VIPTransfer(Base):
    """
    Tracks VIP movements inside the stadium.
    When active, AI agent locks the corridor path and coordinates guard escorts.
    All fan routing avoids the VIP path during the transfer window.
    """
    __tablename__ = "vip_transfers"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    # VIP details
    vip_name = Column(String, nullable=False)           # Can be alias for security
    vip_level = Column(String, default=VIP_LEVEL_3)
    vip_code = Column(String, nullable=True)             # Badge/QR code to scan

    # Route
    entry_gate = Column(String, nullable=False)
    destination_zone = Column(String, nullable=False)   # e.g. "VIP_BOX_A"
    exit_gate = Column(String, nullable=True)
    corridor_path = Column(JSON, default=list)          # ["G2", "CORR_A", "VIP_BOX_A"]
    locked_zones = Column(JSON, default=list)           # Zones locked during transfer

    # Timing
    scheduled_arrival = Column(DateTime(timezone=True), nullable=True)
    actual_arrival = Column(DateTime(timezone=True), nullable=True)
    scheduled_departure = Column(DateTime(timezone=True), nullable=True)
    actual_departure = Column(DateTime(timezone=True), nullable=True)
    transfer_duration_minutes = Column(Integer, default=10)

    # Status
    status = Column(String, default=VIP_STATUS_SCHEDULED)

    # Escort
    escort_guard_ids = Column(JSON, default=list)        # Assigned guard IDs
    checkpoint_guards = Column(JSON, default=list)       # Guards at each checkpoint

    # AI coordination
    ai_managed = Column(Boolean, default=True)
    corridor_cleared = Column(Boolean, default=False)
    all_checkpoints_ready = Column(Boolean, default=False)
    ai_notes = Column(Text, nullable=True)               # Gemini coordination notes

    # Security clearance
    requires_sweep = Column(Boolean, default=False)      # Bomb sweep required
    sweep_completed = Column(Boolean, default=False)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    def __repr__(self):
        return f"<VIPTransfer {self.vip_name} [{self.vip_level}, {self.status}]>"
