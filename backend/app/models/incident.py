from sqlalchemy import Column, String, Integer, Float, Boolean, DateTime, Text, JSON
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func
import uuid
from app.core.database import Base


# Severity levels
SEVERITY_LOW = "LOW"
SEVERITY_MEDIUM = "MEDIUM"
SEVERITY_HIGH = "HIGH"
SEVERITY_CRITICAL = "CRITICAL"

# Incident types
TYPE_CROWD_SURGE = "CROWD_SURGE"
TYPE_MEDICAL = "MEDICAL"
TYPE_SECURITY_THREAT = "SECURITY_THREAT"
TYPE_BLAST = "BLAST"
TYPE_STAMPEDE = "STAMPEDE"
TYPE_VIP_BREACH = "VIP_BREACH"
TYPE_FIRE = "FIRE"
TYPE_TECHNICAL = "TECHNICAL"       # Gate malfunction, system failure
TYPE_WEATHER = "WEATHER"
TYPE_OTHER = "OTHER"

# Incident status
STATUS_OPEN = "OPEN"
STATUS_ASSIGNED = "ASSIGNED"
STATUS_IN_PROGRESS = "IN_PROGRESS"
STATUS_RESOLVED = "RESOLVED"
STATUS_ESCALATED = "ESCALATED"


class Incident(Base):
    """
    Any security, safety, or operational incident at the stadium.
    Created by guards (manual), AI agents (automatic), or admins.
    Full lifecycle tracked from detection to resolution.
    """
    __tablename__ = "incidents"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    incident_number = Column(String, unique=True, nullable=False)  # e.g. "INC-2026-00042"

    # Classification
    incident_type = Column(String, nullable=False)
    severity = Column(String, default=SEVERITY_MEDIUM)
    title = Column(String, nullable=False)
    description = Column(Text, nullable=True)

    # Location
    zone_code = Column(String, nullable=True)
    gate_code = Column(String, nullable=True)
    gps_lat = Column(Float, nullable=True)
    gps_lng = Column(Float, nullable=True)
    location_description = Column(String, nullable=True)  # "Near kiosk 12, Section B"

    # Status
    status = Column(String, default=STATUS_OPEN)

    # Who created it
    reported_by = Column(String, nullable=True)    # user_id or "AI_AGENT" or "SYSTEM"
    reported_by_role = Column(String, nullable=True)  # admin/guard/system

    # Who is handling it
    assigned_guard_id = Column(String, nullable=True)
    assigned_guard_name = Column(String, nullable=True)

    # AI analysis
    ai_analysis = Column(Text, nullable=True)          # Gemini's full analysis
    ai_recommended_action = Column(Text, nullable=True) # What AI suggested
    ai_confidence = Column(Float, nullable=True)        # 0.0-1.0

    # Human response
    human_action_taken = Column(Text, nullable=True)
    resolution_notes = Column(Text, nullable=True)
    human_overrode_ai = Column(Boolean, default=False)

    # Timeline
    detected_at = Column(DateTime(timezone=True), server_default=func.now())
    assigned_at = Column(DateTime(timezone=True), nullable=True)
    resolved_at = Column(DateTime(timezone=True), nullable=True)
    response_time_seconds = Column(Integer, nullable=True)  # detected → assigned

    # Emergency evacuation triggered
    evacuation_triggered = Column(Boolean, default=False)
    evacuation_protocol = Column(String, nullable=True)  # PARTIAL / FULL / ZONE_SPECIFIC

    # Supporting data snapshot
    zone_density_at_time = Column(Float, nullable=True)
    crowd_count_at_time = Column(Integer, nullable=True)
    active_guards_at_time = Column(Integer, nullable=True)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    def __repr__(self):
        return f"<Incident {self.incident_number} [{self.incident_type}, {self.severity}, {self.status}]>"
