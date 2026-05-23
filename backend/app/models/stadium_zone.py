from sqlalchemy import Column, String, Integer, Float, Boolean, DateTime, JSON
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func
import uuid
from app.core.database import Base


class StadiumZone(Base):
    """
    Represents one logical zone inside the stadium.
    A stadium is divided into zones (e.g. North Stand, East Stand, Block B3).
    Each zone has capacity, real-time occupancy, and a risk level.
    Works for ANY stadium size — just configure zones via seeding.
    """
    __tablename__ = "stadium_zones"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    zone_code = Column(String, unique=True, index=True, nullable=False)  # e.g. "B3", "VIP_EAST"
    name = Column(String, nullable=False)                                 # e.g. "East Stand Block B"
    section = Column(String, nullable=True)                              # e.g. "North", "South", "VIP"
    capacity = Column(Integer, nullable=False)                           # Max people
    current_occupancy = Column(Integer, default=0)                       # Live count
    density_ratio = Column(Float, default=0.0)                          # 0.0 to 1.0

    # Risk level: LOW / MEDIUM / HIGH / CRITICAL / CRUSH_IMMINENT
    risk_level = Column(String, default="LOW")

    # Coordinates for heatmap (normalized 0-100 grid)
    map_x = Column(Float, nullable=True)   # x position on stadium SVG map
    map_y = Column(Float, nullable=True)   # y position on stadium SVG map
    map_width = Column(Float, nullable=True)
    map_height = Column(Float, nullable=True)

    # Connected zones (adjacency for evacuation routing)
    adjacent_zones = Column(JSON, default=list)    # ["B2", "B4", "C3"]
    connected_gates = Column(JSON, default=list)   # ["G5", "G6"]

    # Status
    is_active = Column(Boolean, default=True)
    is_locked = Column(Boolean, default=False)     # Locked during emergency/VIP
    lock_reason = Column(String, nullable=True)    # "VIP_TRANSFER" / "EMERGENCY"

    # Timestamps
    last_updated = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    def __repr__(self):
        return f"<Zone {self.zone_code} [{self.density_ratio:.0%} full, {self.risk_level}]>"
