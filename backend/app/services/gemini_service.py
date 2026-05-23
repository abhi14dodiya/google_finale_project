"""
Gemini Service - Central AI brain for CrowdSense AI.
Uses urllib for API calls (works with corporate SSL proxy).
Model: gemini-2.5-flash (FREE tier).
"""
import json
import logging
import urllib.request
import urllib.error
from typing import AsyncGenerator
from app.core.config import settings

logger = logging.getLogger(__name__)
_GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models"


def _get_api_key() -> str:
    key = settings.GEMINI_API_KEY or settings.GOOGLE_API_KEY
    if not key:
        raise ValueError("GEMINI_API_KEY not set. Get free key at aistudio.google.com/apikey")
    return key


def _call_gemini(prompt: str, system: str = "", temperature: float = 0.3, max_tokens: int = 600) -> str:
    api_key = _get_api_key()
    model = settings.GEMINI_MODEL
    url = _GEMINI_BASE + "/" + model + ":generateContent?key=" + api_key
    body_dict = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": temperature, "maxOutputTokens": max_tokens}
    }
    if system:
        body_dict["systemInstruction"] = {"parts": [{"text": system}]}
    data = json.dumps(body_dict).encode()
    req = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=30) as res:
            result = json.loads(res.read())
            return result["candidates"][0]["content"]["parts"][0]["text"]
    except urllib.error.HTTPError as e:
        error_body = e.read().decode()
        logger.error("Gemini API error %s: %s", e.code, error_body)
        raise RuntimeError("Gemini API error " + str(e.code) + ": " + error_body)


def get_gemini_client():
    _get_api_key()
    return True  # Signals client is ready


def _sys() -> str:
    return (
        "You are CrowdSense AI, the intelligent command brain for " + settings.STADIUM_NAME + ". "
        "Capacity: " + str(settings.STADIUM_CAPACITY) + " people. "
        "Zones: " + str(settings.STADIUM_TOTAL_ZONES) + ". Gates: " + str(settings.STADIUM_TOTAL_GATES) + ". "
        "Prioritize human safety. Be concise and action-oriented. "
        "Risk levels: LOW(<75%), MEDIUM(75-84%), HIGH(85-91%), CRITICAL(92-96%), CRUSH_IMMINENT(97%+)."
    )


def _parse_json(raw: str) -> dict:
    if "```json" in raw:
        raw = raw.split("```json")[1].split("```")[0].strip()
    elif "```" in raw:
        raw = raw.split("```")[1].split("```")[0].strip()
    try:
        return json.loads(raw)
    except Exception:
        return {"reasoning": raw, "raw_response": True}


async def analyze_crowd_situation(zone_data: list, recent_events: list, context: str = "") -> dict:
    event_ctx = ""
    if recent_events:
        event_ctx = "\nRECENT EVENTS:\n" + "\n".join(
            "- [" + e.get("event_type", "") + "] " + e.get("summary", "") for e in recent_events[-10:]
        )
    zone_lines = []
    critical_zones = []
    for z in zone_data:
        pct = int(z.get("density_ratio", 0) * 100)
        risk = z.get("risk_level", "LOW")
        zone_lines.append("Zone " + z["zone_code"] + ": " + str(pct) + "% [" + risk + "] " + str(z["current_occupancy"]) + "/" + str(z["capacity"]))
        if pct >= 85:
            critical_zones.append(z["zone_code"])
    zone_summary = "ZONE STATUS:\n" + "\n".join(zone_lines)
    status = "CRITICAL: " + str(critical_zones) if critical_zones else "All zones safe."
    prompt = _sys() + "\n\n" + zone_summary + event_ctx + "\n" + status + "\n" + context + "\n\nProvide: 1) Safety assessment 2) Top 3 actions 3) Zones to watch"
    analysis = _call_gemini(prompt, temperature=0.2, max_tokens=500)
    return {"analysis": analysis, "critical_zones": critical_zones, "model": settings.GEMINI_MODEL}


async def generate_evacuation_plan(incident_type: str, threat_zones: list, zone_data: list, gate_data: list, total_people: int) -> dict:
    zone_compact = [{"zone_code": z.get("zone_code"), "capacity": z.get("capacity"), "occupancy": z.get("current_occupancy"), "risk": z.get("risk_level"), "gates": z.get("connected_gates")} for z in zone_data]
    gate_compact = [{"code": g.get("gate_code"), "status": g.get("status"), "queue": g.get("queue_length")} for g in gate_data]
    prompt = (
        _sys() + "\n\nEMERGENCY: " + incident_type +
        "\nTHREAT ZONES (avoid): " + str(threat_zones) +
        "\nPEOPLE: " + str(total_people) +
        "\nZONES: " + json.dumps(zone_compact) +
        "\nGATES: " + json.dumps(gate_compact) +
        "\n\nGenerate evacuation plan as JSON with keys: zone_routes, gate_commands, fan_instructions, estimated_minutes, phase1_actions, phase2_actions, reasoning"
    )
    raw = _call_gemini(prompt, temperature=0.1, max_tokens=2000)
    plan = _parse_json(raw)
    plan["model"] = settings.GEMINI_MODEL
    return plan


async def dispatch_guard_recommendation(incident: dict, available_guards: list, zone_data: dict) -> dict:
    prompt = (
        "INCIDENT: " + incident.get("incident_type", "") + " [" + incident.get("severity", "") + "] Zone " + str(incident.get("zone_code", "")) +
        "\nDesc: " + str(incident.get("description", "")) +
        "\nGUARDS: " + json.dumps(available_guards) +
        "\nZONE: " + json.dumps(zone_data) +
        '\n\nPick best guard. JSON: {"recommended_guard_id":"...","recommended_guard_name":"...","reason":"...","estimated_arrival_minutes":0}'
    )
    raw = _call_gemini(prompt, temperature=0.1, max_tokens=300)
    return _parse_json(raw)


async def fan_assistant_response(question: str, fan_context: dict, stadium_context: dict) -> str:
    prompt = (
        "You are a friendly assistant at " + settings.STADIUM_NAME + ".\n"
        "Fan seat: " + str(fan_context.get("seat_number", "?")) + ", section: " + str(fan_context.get("section", "?")) + ".\n"
        "Phase: " + str(stadium_context.get("match_phase", "?")) + ". Alerts: " + str(stadium_context.get("active_alerts", "None")) + ".\n"
        "Gate waits: " + json.dumps(stadium_context.get("gate_wait_times", {})) + ".\n"
        "Fan asks: " + question + "\nAnswer in 2-3 sentences."
    )
    return _call_gemini(prompt, temperature=0.7, max_tokens=200)


async def stream_agent_chat(messages: list, agent_role: str = "admin") -> AsyncGenerator:
    role_ctx = {
        "guard": "Talking to security guard. Be brief and action-focused.",
        "fan": "Talking to a fan. Be friendly and reassuring.",
        "admin": "Talking to stadium command center admin."
    }.get(agent_role, "")
    conversation = "\n".join(
        ("User" if m["role"] == "user" else "Assistant") + ": " + m["content"] for m in messages
    )
    prompt = _sys() + "\n" + role_ctx + "\n\nConversation:\n" + conversation + "\n\nAssistant:"
    response = _call_gemini(prompt, temperature=0.4, max_tokens=600)
    words = response.split(" ")
    chunk = ""
    for i, word in enumerate(words):
        chunk += word + " "
        if (i + 1) % 8 == 0:
            yield chunk
            chunk = ""
    if chunk:
        yield chunk


async def analyze_post_match(event_logs: list, incident_summary: list) -> str:
    prompt = (
        _sys() + "\n\nPOST-MATCH ANALYSIS\n"
        "Events: " + str(len(event_logs)) + ", Incidents: " + str(len(incident_summary)) + "\n"
        "Incidents: " + json.dumps(incident_summary[:10]) + "\n"
        "Sample events: " + json.dumps(event_logs[:15]) + "\n\n"
        "Report: 1) What went well 2) What nearly went wrong 3) Peak congestion 4) Guard responses 5) Five improvements"
    )
    return _call_gemini(prompt, temperature=0.3, max_tokens=1500)


async def classify_threat(description: str, zone_context: dict, sensor_data: dict) -> dict:
    prompt = (
        "POTENTIAL EMERGENCY\nDescription: " + description +
        "\nZone: " + json.dumps(zone_context) +
        "\nSensors: " + json.dumps(sensor_data) +
        '\n\nClassify as JSON: {"incident_type":"CROWD_SURGE|STAMPEDE|BLAST|FIRE|MEDICAL|SECURITY_THREAT|OTHER","severity":"LOW|MEDIUM|HIGH|CRITICAL","confidence":0.9,"reasoning":"...","immediate_actions":["..."],"requires_evacuation":false,"evacuation_scope":"NONE"}'
    )
    raw = _call_gemini(prompt, temperature=0.05, max_tokens=400)
    result = _parse_json(raw)
    if "severity" not in result:
        result["severity"] = "HIGH"
        result["requires_evacuation"] = False
    return result


async def generate_vip_plan(vip_transfer: dict, current_zones: list, available_guards: list) -> dict:
    prompt = (
        "VIP TRANSFER: " + str(vip_transfer.get("vip_name")) + " [" + str(vip_transfer.get("vip_level")) + "]\n"
        "Route: " + str(vip_transfer.get("entry_gate")) + " to " + str(vip_transfer.get("destination_zone")) + "\n"
        "Zones: " + json.dumps([z.get("zone_code") for z in current_zones]) + "\n"
        "Guards: " + json.dumps(available_guards) + "\n\n"
        'Plan as JSON: {"corridor_path":[],"zones_to_lock":[],"guard_assignments":[],"estimated_duration_minutes":10,"fan_diversion_message":"Area temporarily restricted.","security_notes":"..."}'
    )
    raw = _call_gemini(prompt, temperature=0.1, max_tokens=600)
    return _parse_json(raw)
