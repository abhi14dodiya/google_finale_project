from sqlalchemy import Column, String, Boolean, DateTime, Float
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.sql import func
import uuid
from app.core.database import Base

# User roles
ROLE_ADMIN = "admin"      # Full access — command center
ROLE_GUARD = "guard"      # Guard mobile app
ROLE_FAN = "fan"          # Fan mobile app
ROLE_VIP = "vip"          # VIP — special routing


class User(Base):
    __tablename__ = "users"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = Column(String, unique=True, index=True, nullable=False)
    full_name = Column(String, nullable=True)
    hashed_password = Column(String, nullable=False)
    is_active = Column(Boolean, default=True)
    is_superuser = Column(Boolean, default=False)
    role = Column(String, default=ROLE_FAN, nullable=False)  # admin/guard/fan/vip

    # Guard/Fan specific
    phone = Column(String, nullable=True)
    badge_number = Column(String, nullable=True)  # guards only
    assigned_zone = Column(String, nullable=True)  # guards: default zone
    seat_number = Column(String, nullable=True)    # fans: their seat
    section = Column(String, nullable=True)        # fans: their section

    # Guard GPS (updated live via API)
    last_lat = Column(Float, nullable=True)
    last_lng = Column(Float, nullable=True)
    last_seen = Column(DateTime(timezone=True), nullable=True)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    def __repr__(self):
        return f"<User {self.email} [{self.role}]>"
