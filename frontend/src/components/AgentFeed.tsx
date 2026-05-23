"use client";
import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useState } from "react";

export interface AgentEvent {
  id: string;
  ts: string;
  agent: string;
  action: string;
  details: string;
  severity?: "info" | "warn" | "critical";
}

export function AgentFeed({ events }: { events: AgentEvent[] }) {
  return (
    <div className="flex flex-col gap-2 overflow-y-auto" style={{ maxHeight: 340 }}>
      <AnimatePresence initial={false}>
        {events.slice(0, 20).map((ev) => (
          <motion.div
            key={ev.id}
            initial={{ x: -20, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="agent-entry flex gap-3 p-3 rounded-xl"
            style={{
              background: ev.severity === "critical" ? "rgba(239,68,68,0.07)" : ev.severity === "warn" ? "rgba(245,158,11,0.07)" : "rgba(255,255,255,0.03)",
              border: `1px solid ${ev.severity === "critical" ? "rgba(239,68,68,0.2)" : ev.severity === "warn" ? "rgba(245,158,11,0.2)" : "rgba(255,255,255,0.06)"}`,
            }}
          >
            {/* Icon */}
            <div style={{
              width: 32, height: 32, borderRadius: 8, flexShrink: 0,
              background: ev.severity === "critical" ? "rgba(239,68,68,0.2)" : ev.severity === "warn" ? "rgba(245,158,11,0.2)" : "rgba(0,212,255,0.1)",
              display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14,
            }}>
              {ev.severity === "critical" ? "🚨" : ev.severity === "warn" ? "⚠️" : "🤖"}
            </div>
            <div className="flex flex-col gap-0.5 min-w-0">
              <div className="flex items-center gap-2">
                <span style={{ fontSize: 12, fontWeight: 700, color: "var(--cs-cyan)" }}>{ev.agent}</span>
                <span style={{ fontSize: 11, color: "var(--cs-text-3)" }}>{ev.ts}</span>
              </div>
              <span style={{ fontSize: 13, color: "var(--cs-text-1)", fontWeight: 600 }}>{ev.action}</span>
              <span style={{ fontSize: 12, color: "var(--cs-text-2)", whiteSpace: "pre-wrap" }}>{ev.details}</span>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
      {events.length === 0 && (
        <div style={{ color: "var(--cs-text-3)", fontSize: 13, textAlign: "center", padding: "32px 0" }}>
          Waiting for AI agent activity…
        </div>
      )}
    </div>
  );
}

// Auto-generating mock feed hook for demo
export function useMockAgentFeed() {
  const [events, setEvents] = useState<AgentEvent[]>([
    { id: "1", ts: "just now", agent: "CrowdSense-Alpha", action: "Zone analysis complete", details: "N1 density at 73% — nominal. E2 density rising (81%).", severity: "info" },
    { id: "2", ts: "1m ago", agent: "Gate-Controller", action: "Gate G7 throttled", details: "Queue exceeded 120 persons. Throughput reduced to 30/min.", severity: "warn" },
    { id: "3", ts: "3m ago", agent: "CrowdSense-Alpha", action: "Phase updated → INNINGS_BREAK", details: "Predicted surge at North gates. Pre-positioning 4 guards.", severity: "info" },
  ]);
  return events;
}
