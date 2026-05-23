import asyncio
import logging
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Query
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from app.core.config import settings
from app.core.database import create_tables, seed_stadium_data
from app.api.routes import auth, users, health
from app.websocket.manager import ws_manager

logger = logging.getLogger(__name__)

# Background task handle
_simulator_task = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global _simulator_task

    # Startup
    logger.info(f"Starting {settings.APP_NAME} v{settings.APP_VERSION}")

    # Create DB tables and seed initial data
    await create_tables()
    await seed_stadium_data()

    # Start crowd simulator background loop
    if settings.SIMULATION_ENABLED:
        from app.services.crowd_simulator import run_simulator_loop
        _simulator_task = asyncio.create_task(run_simulator_loop(ws_manager, None))
        logger.info("Crowd simulator started.")

    yield

    # Shutdown
    if _simulator_task:
        _simulator_task.cancel()
        try:
            await _simulator_task
        except asyncio.CancelledError:
            pass
    logger.info("CrowdSense AI shutting down.")


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="CrowdSense AI — Intelligent Cricket Stadium Management Platform",
    lifespan=lifespan,
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── REST Routers ─────────────────────────────────────────────────────────────
app.include_router(health.router, prefix="/api/v1", tags=["health"])
app.include_router(auth.router, prefix="/api/v1/auth", tags=["auth"])
app.include_router(users.router, prefix="/api/v1/users", tags=["users"])

# Stadium domain routers (added as we build each one)
try:
    from app.api.routes import stadium
    app.include_router(stadium.router, prefix="/api/v1/stadium", tags=["stadium"])
except ImportError:
    pass

try:
    from app.api.routes import incidents
    app.include_router(incidents.router, prefix="/api/v1/incidents", tags=["incidents"])
except ImportError:
    pass

try:
    from app.api.routes import alerts
    app.include_router(alerts.router, prefix="/api/v1/alerts", tags=["alerts"])
except ImportError:
    pass

try:
    from app.api.routes import agent_chat
    app.include_router(agent_chat.router, prefix="/api/v1/agent", tags=["agent"])
except ImportError:
    pass

try:
    from app.api.routes import guards
    app.include_router(guards.router, prefix="/api/v1/guards", tags=["guards"])
except ImportError:
    pass

try:
    from app.api.routes import vip
    app.include_router(vip.router, prefix="/api/v1/vip", tags=["vip"])
except ImportError:
    pass

try:
    from app.api.routes import fans
    app.include_router(fans.router, prefix="/api/v1/fans", tags=["fans"])
except ImportError:
    pass


# ─── WebSocket Endpoints ──────────────────────────────────────────────────────
@app.websocket("/ws/{room}")
async def websocket_endpoint(
    websocket: WebSocket,
    room: str,
    user_id: str = Query(default=None),
    zone_code: str = Query(default=None),
):
    """
    WebSocket endpoint for all three portals.
    room: "admin" | "guard" | "fan"
    Connect URL examples:
      ws://localhost:8000/ws/admin?user_id=xxx
      ws://localhost:8000/ws/guard?user_id=xxx&zone_code=B3
      ws://localhost:8000/ws/fan?user_id=xxx
    """
    if room not in ("admin", "guard", "fan"):
        await websocket.close(code=4001, reason="Invalid room. Use: admin, guard, fan")
        return

    await ws_manager.connect(websocket, room, user_id=user_id, zone_code=zone_code)
    try:
        while True:
            # Keep connection alive; clients can also send messages
            data = await websocket.receive_text()
            # Echo back for ping/pong
            if data == "ping":
                await websocket.send_text('{"type":"pong"}')
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)


# ─── Root ─────────────────────────────────────────────────────────────────────
@app.get("/")
async def root():
    from app.services.crowd_simulator import crowd_simulator
    zones = crowd_simulator.get_zone_snapshot()
    critical = [z for z in zones if z["risk_level"] in ("HIGH", "CRITICAL", "CRUSH_IMMINENT")]
    return {
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "stadium": settings.STADIUM_NAME,
        "capacity": settings.STADIUM_CAPACITY,
        "live_zones": len(zones),
        "critical_zones": len(critical),
        "ws_connections": ws_manager.get_stats(),
        "simulation_active": settings.SIMULATION_ENABLED,
    }
