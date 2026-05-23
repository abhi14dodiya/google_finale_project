"""
WebSocket Connection Manager — Real-time event hub.

Manages 3 separate rooms:
- "admin"  → Admin command center (gets everything)
- "guard"  → Guard PWA (gets alerts + assignments + their zone updates)
- "fan"    → Fan PWA (gets alerts + gate wait times + emergency routes)

Also supports zone-specific targeting (e.g., "zone_B3") for efficient broadcasting.
"""
import json
import logging
from typing import Optional
from fastapi import WebSocket

logger = logging.getLogger(__name__)


class ConnectionManager:
    def __init__(self):
        # room_name → list of WebSocket connections
        self._rooms: dict[str, list[WebSocket]] = {
            "admin": [],
            "guard": [],
            "fan": [],
        }
        # websocket → metadata (user_id, role, zone)
        self._metadata: dict[WebSocket, dict] = {}

    async def connect(
        self,
        websocket: WebSocket,
        room: str,
        user_id: Optional[str] = None,
        zone_code: Optional[str] = None,
    ):
        await websocket.accept()

        # Ensure room exists
        if room not in self._rooms:
            self._rooms[room] = []

        self._rooms[room].append(websocket)
        self._metadata[websocket] = {
            "user_id": user_id,
            "room": room,
            "zone_code": zone_code,
        }

        logger.info(f"WS connected: room={room}, user={user_id}, zone={zone_code}")

        # Send welcome + current stats
        await self._send_to_socket(websocket, {
            "type": "connected",
            "room": room,
            "message": f"Connected to CrowdSense AI ({room} channel)",
        })

    def disconnect(self, websocket: WebSocket):
        meta = self._metadata.pop(websocket, {})
        room = meta.get("room")
        if room and room in self._rooms:
            try:
                self._rooms[room].remove(websocket)
            except ValueError:
                pass
        logger.info(f"WS disconnected: room={room}, user={meta.get('user_id')}")

    async def _send_to_socket(self, websocket: WebSocket, data: dict):
        try:
            await websocket.send_text(json.dumps(data, default=str))
        except Exception as e:
            logger.warning(f"Failed to send WS message: {e}")
            self.disconnect(websocket)

    async def broadcast_to_room(self, room: str, data: dict):
        """Send to all connections in a room (admin / guard / fan)."""
        if room not in self._rooms:
            return
        dead = []
        for ws in list(self._rooms[room]):
            try:
                await ws.send_text(json.dumps(data, default=str))
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)

    async def broadcast_to_zone(self, zone_code: str, room: str, data: dict):
        """Send to connections in a specific room that are assigned to a zone."""
        if room not in self._rooms:
            return
        dead = []
        for ws in list(self._rooms[room]):
            meta = self._metadata.get(ws, {})
            if meta.get("zone_code") == zone_code:
                try:
                    await ws.send_text(json.dumps(data, default=str))
                except Exception:
                    dead.append(ws)
        for ws in dead:
            self.disconnect(ws)

    async def broadcast_all(self, data: dict):
        """Broadcast to every connected client (used for critical emergencies)."""
        for room in self._rooms:
            await self.broadcast_to_room(room, data)

    async def send_to_user(self, user_id: str, data: dict):
        """Send to a specific user by user_id (e.g., dispatch a specific guard)."""
        dead = []
        for ws, meta in list(self._metadata.items()):
            if meta.get("user_id") == user_id:
                try:
                    await ws.send_text(json.dumps(data, default=str))
                except Exception:
                    dead.append(ws)
        for ws in dead:
            self.disconnect(ws)

    async def broadcast_crowd_update(self, zone_data: list[dict]):
        """
        Efficient crowd update — sends compressed zone data.
        Admin gets full data, guards get their zone, fans get gate wait times.
        Called every 5 seconds by the crowd simulator.
        """
        # Admin: full zone data
        await self.broadcast_to_room("admin", {
            "type": "crowd_update",
            "zones": zone_data,
        })

        # Guards: their assigned zone + neighboring zones
        for ws in list(self._rooms.get("guard", [])):
            meta = self._metadata.get(ws, {})
            zone = meta.get("zone_code")
            relevant = [z for z in zone_data if not zone or z["zone_code"] == zone]
            try:
                await ws.send_text(json.dumps({
                    "type": "zone_update",
                    "zones": relevant,
                }, default=str))
            except Exception:
                self.disconnect(ws)

        # Fans: only gate wait times + any critical zones
        critical = [z for z in zone_data if z.get("risk_level") in ("HIGH", "CRITICAL", "CRUSH_IMMINENT")]
        await self.broadcast_to_room("fan", {
            "type": "status_update",
            "critical_zones": [z["zone_code"] for z in critical],
            "overall_status": "EMERGENCY" if critical else "NORMAL",
        })

    async def broadcast_alert(self, alert: dict):
        """
        Broadcasts an alert to appropriate rooms based on target.
        Also sends full-screen emergency data to fans if severity is CRITICAL.
        """
        target = alert.get("target", "ALL")
        severity = alert.get("severity", "MEDIUM")

        payload = {
            "type": "alert",
            "alert": alert,
        }

        if target == "ALL":
            await self.broadcast_all(payload)
        elif target == "ADMINS":
            await self.broadcast_to_room("admin", payload)
        elif target == "GUARDS":
            await self.broadcast_to_room("guard", payload)
            await self.broadcast_to_room("admin", payload)
        elif target == "FANS":
            await self.broadcast_to_room("fan", payload)
            await self.broadcast_to_room("admin", payload)
        elif target == "ZONE":
            zone = alert.get("target_zone")
            await self.broadcast_to_zone(zone, "guard", payload)
            await self.broadcast_to_zone(zone, "fan", payload)
            await self.broadcast_to_room("admin", payload)
        elif target == "GUARD_SPECIFIC":
            guard_id = alert.get("target_guard_id")
            await self.send_to_user(guard_id, payload)
            await self.broadcast_to_room("admin", payload)

        # CRITICAL alerts always go to admin too
        if severity == "CRITICAL" and target not in ("ADMINS", "ALL"):
            await self.broadcast_to_room("admin", payload)

    async def broadcast_agent_action(self, agent_name: str, action: str, details: dict):
        """
        Broadcasts an AI agent action to the admin command center.
        Shows up in the live Agent Activity Feed on the dashboard.
        """
        await self.broadcast_to_room("admin", {
            "type": "agent_action",
            "agent": agent_name,
            "action": action,
            "details": details,
        })

    def get_stats(self) -> dict:
        return {
            "admin_connections": len(self._rooms.get("admin", [])),
            "guard_connections": len(self._rooms.get("guard", [])),
            "fan_connections": len(self._rooms.get("fan", [])),
            "total": sum(len(v) for v in self._rooms.values()),
        }


# Global singleton
ws_manager = ConnectionManager()
