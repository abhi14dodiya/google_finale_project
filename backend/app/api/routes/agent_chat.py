"""
Agent Chat API — Streaming conversation with Gemini.
Admin, guards, and fans can all chat with the AI with role-appropriate context.
Uses Server-Sent Events (SSE) for streaming responses.
"""
from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from typing import Optional
from app.services.gemini_service import stream_agent_chat, fan_assistant_response
from app.services.crowd_simulator import crowd_simulator

router = APIRouter()


class ChatMessage(BaseModel):
    role: str   # "user" or "assistant"
    content: str


class ChatRequest(BaseModel):
    messages: list[ChatMessage]
    role: str = "admin"            # admin / guard / fan
    user_context: Optional[dict] = None   # seat, zone, etc.


@router.post("/chat/stream")
async def chat_stream(request: ChatRequest):
    """
    Streaming chat endpoint. Returns Server-Sent Events.
    Frontend reads chunks and appends to message bubble in real-time.

    Usage:
        POST /api/v1/agent/chat/stream
        Body: { "messages": [...], "role": "admin" }
        Response: text/event-stream
    """
    # Inject current stadium context into the last user message
    zones = crowd_simulator.get_zone_snapshot()
    critical = [z for z in zones if z["risk_level"] in ("HIGH", "CRITICAL", "CRUSH_IMMINENT")]
    phase = crowd_simulator.match_phase

    context_prefix = f"[Current stadium state: Phase={phase}, Critical zones={[z['zone_code'] for z in critical] or 'None'}] "

    messages = [m.model_dump() for m in request.messages]
    if messages and messages[-1]["role"] == "user":
        messages[-1]["content"] = context_prefix + messages[-1]["content"]

    async def event_generator():
        try:
            async for chunk in stream_agent_chat(messages, agent_role=request.role):
                yield f"data: {chunk}\n\n"
        except Exception as e:
            yield f"data: [Error: {str(e)}]\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/chat/fan")
async def fan_chat(question: str, user_context: Optional[dict] = None):
    """
    Non-streaming fan assistant. Quick Q&A for fans.
    Used in fan PWA assistant page.
    """
    gates = crowd_simulator.get_gate_snapshot()
    wait_times = {g["gate_code"]: g["wait_time_minutes"] for g in gates}

    stadium_context = {
        "match_phase": crowd_simulator.match_phase,
        "active_alerts": "None",
        "gate_wait_times": wait_times,
    }

    response = await fan_assistant_response(
        question=question,
        fan_context=user_context or {},
        stadium_context=stadium_context,
    )
    return {"question": question, "answer": response}


@router.get("/status")
async def agent_status():
    """Returns current AI system status."""
    from app.core.config import settings
    from app.services.gemini_service import get_gemini_client
    
    gemini_ready = False
    try:
        get_gemini_client()
        gemini_ready = True
    except Exception:
        pass

    zones = crowd_simulator.get_zone_snapshot()
    critical = [z for z in zones if z["risk_level"] in ("HIGH", "CRITICAL", "CRUSH_IMMINENT")]

    return {
        "gemini_model": settings.GEMINI_MODEL,
        "gemini_ready": gemini_ready,
        "simulation_active": settings.SIMULATION_ENABLED,
        "match_phase": crowd_simulator.match_phase,
        "total_zones": len(zones),
        "critical_zones": len(critical),
        "active_surges": list(crowd_simulator._active_surge_zones),
    }
