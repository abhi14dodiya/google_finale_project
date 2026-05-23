"""
Crowd Simulator — Realistic background task that generates live crowd data.

Simulates a real cricket match day:
- PRE_MATCH: Fans arriving gradually through gates (30 min before)
- MATCH: Stable occupancy, minor fluctuations
- DRINKS_BREAK / INNINGS_BREAK: Movement spikes (toilet/food rush)
- POST_MATCH: Rapid egress, high surge risk at exits

Also randomly generates:
- Crowd surge events (random zone spikes)
- Gate slowdowns (simulating scanner issues)
- Weather-based density shifts

This data feeds into Gemini for analysis and trains the agents to react.
"""
import asyncio
import random
import logging
from datetime import datetime, timezone
from enum import Enum
from app.core.config import settings

logger = logging.getLogger(__name__)


class MatchPhase(str, Enum):
    PRE_MATCH = "PRE_MATCH"
    MATCH = "MATCH"
    DRINKS_BREAK = "DRINKS_BREAK"
    INNINGS_BREAK = "INNINGS_BREAK"
    POST_MATCH = "POST_MATCH"


# ─── Realistic stadium zones for a 50k-100k stadium ──────────────────────────
DEFAULT_ZONES = [
    {"zone_code": "N1", "name": "North Stand Block 1", "section": "North", "capacity": 8000, "map_x": 20, "map_y": 5, "map_width": 25, "map_height": 15, "adjacent_zones": ["N2", "E1"], "connected_gates": ["G1", "G2"]},
    {"zone_code": "N2", "name": "North Stand Block 2", "section": "North", "capacity": 8000, "map_x": 55, "map_y": 5, "map_width": 25, "map_height": 15, "adjacent_zones": ["N1", "W1"], "connected_gates": ["G2", "G3"]},
    {"zone_code": "E1", "name": "East Stand Lower", "section": "East",  "capacity": 7000, "map_x": 80, "map_y": 25, "map_width": 15, "map_height": 20, "adjacent_zones": ["N1", "E2"], "connected_gates": ["G4"]},
    {"zone_code": "E2", "name": "East Stand Upper", "section": "East",  "capacity": 6000, "map_x": 80, "map_y": 50, "map_width": 15, "map_height": 20, "adjacent_zones": ["E1", "S1"], "connected_gates": ["G4", "G5"]},
    {"zone_code": "S1", "name": "South Stand Block 1","section": "South","capacity": 8000, "map_x": 55, "map_y": 80, "map_width": 25, "map_height": 15, "adjacent_zones": ["S2", "E2"], "connected_gates": ["G6", "G7"]},
    {"zone_code": "S2", "name": "South Stand Block 2","section": "South","capacity": 8000, "map_x": 20, "map_y": 80, "map_width": 25, "map_height": 15, "adjacent_zones": ["S1", "W1"], "connected_gates": ["G7", "G8"]},
    {"zone_code": "W1", "name": "West Stand Lower",   "section": "West", "capacity": 7000, "map_x": 5,  "map_y": 50, "map_width": 15, "map_height": 20, "adjacent_zones": ["S2", "W2"], "connected_gates": ["G9"]},
    {"zone_code": "W2", "name": "West Stand Upper",   "section": "West", "capacity": 6000, "map_x": 5,  "map_y": 25, "map_width": 15, "map_height": 20, "adjacent_zones": ["W1", "N1"], "connected_gates": ["G9", "G10"]},
    {"zone_code": "VIP_EAST", "name": "VIP East Box", "section": "VIP", "capacity": 500,  "map_x": 75, "map_y": 38, "map_width": 5,  "map_height": 8,  "adjacent_zones": ["E1", "E2"], "connected_gates": ["VIP_GATE_A"]},
    {"zone_code": "VIP_WEST", "name": "VIP West Box", "section": "VIP", "capacity": 500,  "map_x": 20, "map_y": 38, "map_width": 5,  "map_height": 8,  "adjacent_zones": ["W1", "W2"], "connected_gates": ["VIP_GATE_B"]},
    {"zone_code": "FIELD",    "name": "Playing Field", "section": "FIELD","capacity": 50,  "map_x": 30, "map_y": 25, "map_width": 40, "map_height": 50, "adjacent_zones": [], "connected_gates": ["PLAYER_GATE"]},
    {"zone_code": "CONCOURSE","name": "Main Concourse","section": "COMMON","capacity": 5000,"map_x": 25, "map_y": 25, "map_width": 50, "map_height": 50, "adjacent_zones": ["N1","N2","E1","S1","W1"], "connected_gates": ["G1","G2","G3","G4","G5","G6","G7","G8","G9","G10"]},
]

DEFAULT_GATES = [
    {"gate_code": "G1",  "name": "Main Gate 1 (North)",    "gate_type": "standard", "zone_code": "N1",      "map_x": 25,  "map_y": 0,   "throughput_per_min": 80},
    {"gate_code": "G2",  "name": "Gate 2 (North Centre)",  "gate_type": "standard", "zone_code": "N2",      "map_x": 50,  "map_y": 0,   "throughput_per_min": 80},
    {"gate_code": "G3",  "name": "Gate 3 (North West)",    "gate_type": "standard", "zone_code": "N2",      "map_x": 70,  "map_y": 0,   "throughput_per_min": 60},
    {"gate_code": "G4",  "name": "Gate 4 (East)",          "gate_type": "standard", "zone_code": "E1",      "map_x": 100, "map_y": 35,  "throughput_per_min": 70},
    {"gate_code": "G5",  "name": "Gate 5 (East Lower)",    "gate_type": "standard", "zone_code": "E2",      "map_x": 100, "map_y": 60,  "throughput_per_min": 70},
    {"gate_code": "G6",  "name": "Gate 6 (South East)",    "gate_type": "standard", "zone_code": "S1",      "map_x": 70,  "map_y": 100, "throughput_per_min": 80},
    {"gate_code": "G7",  "name": "Gate 7 (South Centre)",  "gate_type": "standard", "zone_code": "S1",      "map_x": 50,  "map_y": 100, "throughput_per_min": 80},
    {"gate_code": "G8",  "name": "Gate 8 (South West)",    "gate_type": "standard", "zone_code": "S2",      "map_x": 25,  "map_y": 100, "throughput_per_min": 80},
    {"gate_code": "G9",  "name": "Gate 9 (West)",          "gate_type": "standard", "zone_code": "W1",      "map_x": 0,   "map_y": 60,  "throughput_per_min": 70},
    {"gate_code": "G10", "name": "Gate 10 (West Upper)",   "gate_type": "standard", "zone_code": "W2",      "map_x": 0,   "map_y": 35,  "throughput_per_min": 70},
    {"gate_code": "VIP_GATE_A", "name": "VIP East Gate",   "gate_type": "vip",      "zone_code": "VIP_EAST","map_x": 95,  "map_y": 42,  "throughput_per_min": 20},
    {"gate_code": "VIP_GATE_B", "name": "VIP West Gate",   "gate_type": "vip",      "zone_code": "VIP_WEST","map_x": 5,   "map_y": 42,  "throughput_per_min": 20},
    {"gate_code": "PLAYER_GATE","name": "Player Entry",    "gate_type": "staff",    "zone_code": "FIELD",   "map_x": 50,  "map_y": 50,  "throughput_per_min": 10},
]


class CrowdSimulator:
    """
    Simulates realistic crowd dynamics for a cricket stadium.
    Updates zone occupancy every SIMULATION_INTERVAL_SECONDS seconds.
    Generates events, surges, and anomalies for AI agents to respond to.
    """

    def __init__(self):
        self.match_phase = MatchPhase.PRE_MATCH
        self.match_start_time: datetime | None = None
        self._zone_states: dict[str, dict] = {}
        self._gate_states: dict[str, dict] = {}
        self._running = False
        self._tick = 0
        self._active_surge_zones: set[str] = set()

        # Initialize in-memory state
        for zone in DEFAULT_ZONES:
            self._zone_states[zone["zone_code"]] = {
                **zone,
                "current_occupancy": 0,
                "density_ratio": 0.0,
                "risk_level": "LOW",
            }

        for gate in DEFAULT_GATES:
            self._gate_states[gate["gate_code"]] = {
                **gate,
                "queue_length": 0,
                "wait_time_minutes": 0.0,
                "scans_last_60s": 0,
                "scans_total": 0,
                "status": "OPEN",
            }

    def _calculate_target_occupancy(self, zone_code: str) -> float:
        """
        Returns target occupancy ratio (0.0-1.0) for a zone based on match phase.
        Simulates realistic crowd patterns.
        """
        phase = self.match_phase
        base = {
            MatchPhase.PRE_MATCH:    0.60,
            MatchPhase.MATCH:        0.85,
            MatchPhase.DRINKS_BREAK: 0.78,  # People move to concourse
            MatchPhase.INNINGS_BREAK:0.70,  # More movement
            MatchPhase.POST_MATCH:   0.40,  # Rapidly emptying
        }.get(phase, 0.5)

        # VIP zones always low density
        if "VIP" in zone_code:
            base = min(base, 0.7)

        # Add zone-specific variation
        noise = random.gauss(0, 0.04)

        # Active surges
        if zone_code in self._active_surge_zones:
            base = min(0.95, base + random.uniform(0.08, 0.18))

        return max(0.0, min(1.0, base + noise))

    def _density_to_risk(self, density: float) -> str:
        if density >= settings.DENSITY_CRUSH_IMMINENT:
            return "CRUSH_IMMINENT"
        elif density >= settings.DENSITY_CRITICAL:
            return "CRITICAL"
        elif density >= settings.DENSITY_HIGH:
            return "HIGH"
        elif density >= settings.DENSITY_WARNING:
            return "MEDIUM"
        return "LOW"

    def tick(self) -> tuple[list[dict], list[dict], list[str]]:
        """
        Advance simulation by one tick. Returns:
        - Updated zone states
        - Updated gate states
        - List of triggered events (for EventLog + agent reaction)
        """
        self._tick += 1
        events = []

        # Randomly trigger a crowd surge every ~3 minutes
        if self._tick % 36 == 0 and random.random() < 0.4:
            surge_zone = random.choice([z for z in self._zone_states if "VIP" not in z and z != "FIELD"])
            self._active_surge_zones.add(surge_zone)
            events.append(f"SURGE_START:{surge_zone}")

        # Clear surges after ~2 minutes
        if self._tick % 24 == 0:
            cleared = set(random.sample(list(self._active_surge_zones), k=min(1, len(self._active_surge_zones))))
            self._active_surge_zones -= cleared
            for z in cleared:
                events.append(f"SURGE_END:{z}")

        # Update zones
        for zone_code, state in self._zone_states.items():
            if state.get("is_locked"):
                continue

            target = self._calculate_target_occupancy(zone_code)
            current = state["density_ratio"]
            # Smooth transition toward target (momentum effect)
            new_density = current + (target - current) * random.uniform(0.1, 0.25)
            new_density = max(0.0, min(1.0, new_density))
            new_occupancy = int(new_density * state["capacity"])
            new_risk = self._density_to_risk(new_density)

            # Trigger event if risk level changed
            if new_risk != state["risk_level"] and new_risk in ("HIGH", "CRITICAL", "CRUSH_IMMINENT"):
                events.append(f"RISK_CHANGE:{zone_code}:{new_risk}")

            state["current_occupancy"] = new_occupancy
            state["density_ratio"] = round(new_density, 4)
            state["risk_level"] = new_risk

        # Update gates
        for gate_code, gate in self._gate_states.items():
            if gate["status"] in ("CLOSED", "VIP_LOCKED"):
                gate["queue_length"] = 0
                gate["wait_time_minutes"] = 0.0
                gate["scans_last_60s"] = 0
                continue

            # Queue builds pre/post match at entry gates
            phase = self.match_phase
            base_queue = {
                MatchPhase.PRE_MATCH: random.randint(20, 120),
                MatchPhase.MATCH: random.randint(0, 20),
                MatchPhase.DRINKS_BREAK: random.randint(30, 80),
                MatchPhase.INNINGS_BREAK: random.randint(40, 150),
                MatchPhase.POST_MATCH: random.randint(80, 300),
            }.get(phase, 10)

            if gate["gate_type"] == "vip":
                base_queue = min(base_queue // 10, 5)

            gate["queue_length"] = base_queue
            throughput = gate.get("throughput_per_min", 60)
            if gate["status"] == "THROTTLED":
                throughput = throughput // 2
            gate["wait_time_minutes"] = round(base_queue / throughput, 1)
            gate["scans_last_60s"] = random.randint(
                max(0, throughput - 20), throughput
            )

        return (
            list(self._zone_states.values()),
            list(self._gate_states.values()),
            events,
        )

    def set_phase(self, phase: MatchPhase):
        self.match_phase = phase
        logger.info(f"Match phase changed to: {phase}")

    def trigger_surge(self, zone_code: str):
        self._active_surge_zones.add(zone_code)

    def clear_surge(self, zone_code: str):
        self._active_surge_zones.discard(zone_code)

    def set_gate_status(self, gate_code: str, status: str):
        if gate_code in self._gate_states:
            self._gate_states[gate_code]["status"] = status

    def get_zone_snapshot(self) -> list[dict]:
        return list(self._zone_states.values())

    def get_gate_snapshot(self) -> list[dict]:
        return list(self._gate_states.values())


# Global singleton
crowd_simulator = CrowdSimulator()


async def run_simulator_loop(ws_manager, db_session_factory):
    """
    Background task — runs forever, updating crowd data and pushing to WebSocket.
    Started in main.py lifespan.
    """
    from app.services.gemini_service import analyze_crowd_situation
    from app.websocket.manager import ws_manager as wm

    logger.info(f"Crowd simulator started (interval={settings.SIMULATION_INTERVAL_SECONDS}s)")
    tick_count = 0

    while True:
        try:
            await asyncio.sleep(settings.SIMULATION_INTERVAL_SECONDS)
            zones, gates, events = crowd_simulator.tick()
            tick_count += 1

            # Broadcast crowd update to all WebSocket clients
            await wm.broadcast_crowd_update(zones)

            # Broadcast gate updates to admin
            await wm.broadcast_to_room("admin", {
                "type": "gate_update",
                "gates": gates,
            })

            # On significant events, trigger agent analysis
            critical_events = [e for e in events if "CRITICAL" in e or "CRUSH" in e]
            if critical_events:
                for event in critical_events:
                    parts = event.split(":")
                    event_type = parts[0]
                    zone_code = parts[1] if len(parts) > 1 else "unknown"
                    risk = parts[2] if len(parts) > 2 else "HIGH"

                    await wm.broadcast_agent_action(
                        agent_name="CrowdDensityAgent",
                        action=f"Density threshold triggered in zone {zone_code}",
                        details={
                            "zone": zone_code,
                            "risk_level": risk,
                            "event": event_type,
                            "density": next(
                                (z["density_ratio"] for z in zones if z["zone_code"] == zone_code), 0
                            ),
                        },
                    )

            # Every 60 seconds, run Gemini analysis on current state
            if tick_count % (60 // settings.SIMULATION_INTERVAL_SECONDS) == 0:
                try:
                    analysis = await analyze_crowd_situation(
                        zone_data=zones,
                        recent_events=[{"event_type": e.split(":")[0], "summary": e} for e in events[-5:]],
                    )
                    await wm.broadcast_to_room("admin", {
                        "type": "ai_analysis",
                        "source": "CrowdDensityAgent",
                        "analysis": analysis["analysis"],
                        "critical_zones": analysis["critical_zones"],
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                    })
                except Exception as e:
                    logger.warning(f"Gemini analysis failed (non-critical): {e}")

        except asyncio.CancelledError:
            logger.info("Simulator loop cancelled")
            break
        except Exception as e:
            logger.error(f"Simulator error: {e}", exc_info=True)
            await asyncio.sleep(5)  # Back off on error
