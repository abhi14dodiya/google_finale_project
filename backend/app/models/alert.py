from sqlalchemy import Column, String, Boolean, DateTime, Text, JSON, Integer
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func
import uuid
from app.core.database import Base


# Alert targets — who receives this alert
TARGET_ALL = "ALL"            # Broadcast to everyone
TARGET_ADMINS = "ADMINS"      # Admin command center only
TARGET_GUARDS = "GUARDS"      # All guards
TARGET_FANS = "FANS"          # All fans
TARGET_ZONE = "ZONE"          # Guards + fans in specific zone
TARGET_GUARD_SPECIFIC = "GUARD_SPECIFIC"  # One specific guard

# Alert channels
CHANNEL_WEBSOCKET = "websocket"   # Real-time in-app
CHANNEL_SMS = "sms"               # Via Twilio (optional)
CHANNEL_PA = "pa"                 # Stadium PA announcement


class Alert(Base):
    """
    A broadcast alert sent to specific user groups.
    Created by AI agents or admins. Delivered via WebSocket in real-time.
    Fan app shows full-screen emergency screen for CRITICAL alerts.
    Guard app shows banner notification with action required.
    """
    __tablename__ = "alerts"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    # Content
    title = Column(String, nullable=False)
    message = Column(Text, nullable=False)
    severity = Column(String, default="MEDIUM")   # LOW / MEDIUM / HIGH / CRITICAL

    # Target audience
    target = Column(String, default=TARGET_ALL)
    target_zone = Column(String, nullable=True)         # if TARGET_ZONE
    target_guard_id = Column(String, nullable=True)     # if TARGET_GUARD_SPECIFIC

    # Linked to incident
    incident_id = Column(String, nullable=True)

    # Delivery
    channels = Column(JSON, default=["websocket"])      # which channels used
    sent_by = Column(String, nullable=True)             # user_id or "AI_AGENT"
    sent_by_agent = Column(String, nullable=True)       # agent name if AI

    # Fan evacuation route (only for emergency alerts to fans)
    include_evacuation_route = Column(Boolean, default=False)
    evacuation_message = Column(Text, nullable=True)    # "→ Gate 8, turn left at kiosk 12"

    # Status
    is_active = Column(Boolean, default=True)           # False = dismissed/expired
    acknowledged_count = Column(Integer, default=0)     # How many guards acknowledged
    required_acknowledgements = Column(Integer, default=0)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    expires_at = Column(DateTime(timezone=True), nullable=True)

    def __repr__(self):
        return f"<Alert [{self.severity}] -> {self.target}: {self.title[:40]}>"
