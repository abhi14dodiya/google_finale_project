import logging
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase
from app.core.config import settings

logger = logging.getLogger(__name__)

engine = create_async_engine(
    settings.DATABASE_URL,
    echo=settings.DEBUG,
    pool_pre_ping=True,
    pool_size=10,
    max_overflow=20,
)

AsyncSessionLocal = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


class Base(DeclarativeBase):
    pass


async def get_db():
    async with AsyncSessionLocal() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()


async def create_tables():
    """Create all database tables on startup."""
    # Import all models so SQLAlchemy knows about them
    from app.models import user, stadium_zone, gate, incident, alert, vip_transfer, evacuation  # noqa
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    logger.info("Database tables created/verified.")


async def seed_stadium_data():
    """
    Seeds the stadium with default zones and gates if not already present.
    Uses DEFAULT_ZONES and DEFAULT_GATES from the crowd simulator.
    Idempotent — safe to call on every startup.
    """
    from app.models.stadium_zone import StadiumZone
    from app.models.gate import Gate
    from app.services.crowd_simulator import DEFAULT_ZONES, DEFAULT_GATES
    from sqlalchemy import select

    async with AsyncSessionLocal() as session:
        # Check if zones already exist
        result = await session.execute(select(StadiumZone).limit(1))
        if result.scalar_one_or_none():
            logger.info("Stadium data already seeded. Skipping.")
            return

        # Seed zones
        for z in DEFAULT_ZONES:
            zone = StadiumZone(
                zone_code=z["zone_code"],
                name=z["name"],
                section=z["section"],
                capacity=z["capacity"],
                map_x=z["map_x"],
                map_y=z["map_y"],
                map_width=z["map_width"],
                map_height=z["map_height"],
                adjacent_zones=z["adjacent_zones"],
                connected_gates=z["connected_gates"],
            )
            session.add(zone)

        # Seed gates
        for g in DEFAULT_GATES:
            gate = Gate(
                gate_code=g["gate_code"],
                name=g["name"],
                gate_type=g["gate_type"],
                zone_code=g["zone_code"],
                map_x=g["map_x"],
                map_y=g["map_y"],
                throughput_per_min=g["throughput_per_min"],
            )
            session.add(gate)

        await session.commit()
        logger.info(f"Seeded {len(DEFAULT_ZONES)} zones and {len(DEFAULT_GATES)} gates.")
