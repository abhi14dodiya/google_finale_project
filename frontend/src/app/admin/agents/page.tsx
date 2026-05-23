"use client";
import { AppShell } from "@/components/AppShell";
import { AgentChat } from "@/components/AgentChat";
import { AgentFeed } from "@/components/AgentFeed";
import { useMockAgentFeed } from "@/components/AgentFeed";
import { useEffect, useState } from "react";
import { AgentEvent } from "@/components/AgentFeed";
import { EP, apiFetch } from "@/lib/api";
import { useAuthStore } from "@/store/authStore";

export default function AdminAgents() {
  const { token } = useAuthStore();
  const mockEvents = useMockAgentFeed();
  const [events, setEvents] = useState<AgentEvent[]>([]);
  const [status, setStatus] = useState<{ status: string; model: string } | null>(null);

  useEffect(() => { setEvents(mockEvents); }, []);
  useEffect(() => {
    apiFetch<{ status: string; model: string }>(EP.agentStatus, {}, token)
      .then(setStatus).catch(() => setStatus({ status: "demo", model: "gemini-2.5-flash" }));
  }, [token]);

  return (
    <AppShell>
      <div className="mb-6">
        <h1 style={{ fontSize: 24, fontWeight: 900, color: "var(--cs-text-1)" }}>AI Agent Network</h1>
        <p style={{ fontSize: 14, color: "var(--cs-text-3)" }}>Powered by Gemini 2.5 Flash</p>
      </div>

      <div className="grid gap-6" style={{ gridTemplateColumns: "1fr 1fr" }}>
        {/* Status card */}
        <div className="cs-card p-5">
          <div style={{ fontSize: 14, fontWeight: 700, color: "var(--cs-text-1)", marginBottom: 16 }}>Agent Status</div>
          <div className="flex flex-col gap-3">
            {[
              { name: "CrowdSense-Alpha", role: "Crowd analysis + dispatch", status: "active" },
              { name: "Gate-Controller",  role: "Gate flow optimization",     status: "active" },
              { name: "Evac-Planner",     role: "Emergency evacuation AI",    status: "standby" },
              { name: "Fan-Assistant",    role: "Fan queries and navigation",  status: "active" },
            ].map((a) => (
              <div key={a.name} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 12px", background: "rgba(255,255,255,0.03)", borderRadius: 10 }}>
                <div style={{ width: 8, height: 8, borderRadius: "50%", background: a.status === "active" ? "#10B981" : "#F59E0B", boxShadow: `0 0 8px ${a.status === "active" ? "#10B981" : "#F59E0B"}` }} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "var(--cs-text-1)" }}>{a.name}</div>
                  <div style={{ fontSize: 11, color: "var(--cs-text-3)" }}>{a.role}</div>
                </div>
                <span style={{ fontSize: 11, fontWeight: 700, color: a.status === "active" ? "#10B981" : "#F59E0B", textTransform: "uppercase" }}>{a.status}</span>
              </div>
            ))}
          </div>
          {status && (
            <div style={{ marginTop: 16, padding: "10px 12px", background: "rgba(0,212,255,0.06)", borderRadius: 10, border: "1px solid rgba(0,212,255,0.15)" }}>
              <span style={{ fontSize: 12, color: "var(--cs-cyan)" }}>Model: {status.model} · System: {status.status}</span>
            </div>
          )}
        </div>

        {/* Live feed */}
        <div className="cs-card p-5">
          <div style={{ fontSize: 14, fontWeight: 700, color: "var(--cs-text-1)", marginBottom: 12 }}>Live Agent Feed</div>
          <AgentFeed events={events} />
        </div>

        {/* Chat — full width */}
        <div className="cs-card overflow-hidden" style={{ gridColumn: "1 / -1" }}>
          <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--cs-border)" }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: "var(--cs-text-1)" }}>🤖 Direct Agent Console</div>
            <div style={{ fontSize: 12, color: "var(--cs-text-3)" }}>Stream live analysis from CrowdSense AI</div>
          </div>
          <AgentChat />
        </div>
      </div>
    </AppShell>
  );
}
