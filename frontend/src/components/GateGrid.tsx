"use client";
import { GateData } from "@/lib/api";

const STATUS_COLOR: Record<string, { bg: string; text: string; label: string }> = {
  OPEN:          { bg: "rgba(16,185,129,0.1)",  text: "#10B981", label: "Open" },
  CLOSED:        { bg: "rgba(100,116,139,0.1)", text: "#64748B", label: "Closed" },
  THROTTLED:     { bg: "rgba(245,158,11,0.1)",  text: "#F59E0B", label: "Throttled" },
  EMERGENCY_OPEN:{ bg: "rgba(239,68,68,0.1)",   text: "#EF4444", label: "Emergency" },
  VIP_LOCKED:    { bg: "rgba(124,58,237,0.1)",  text: "#A78BFA", label: "VIP" },
};

export function GateCard({ gate }: { gate: GateData }) {
  const cfg = STATUS_COLOR[gate.status] ?? STATUS_COLOR.CLOSED;
  const wait = gate.wait_time_minutes;
  const waitColor = wait < 5 ? "#10B981" : wait < 15 ? "#F59E0B" : "#EF4444";

  return (
    <div className="cs-card p-4 flex flex-col gap-3 min-w-0">
      <div className="flex items-center justify-between">
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, color: "var(--cs-text-1)" }}>{gate.name}</div>
          <div style={{ fontSize: 11, color: "var(--cs-text-3)", textTransform: "capitalize" }}>{gate.gate_type}</div>
        </div>
        <span style={{ padding: "3px 10px", borderRadius: 999, fontSize: 11, fontWeight: 700, background: cfg.bg, color: cfg.text }}>
          {cfg.label}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div style={{ background: "rgba(255,255,255,0.03)", borderRadius: 8, padding: "8px", textAlign: "center" }}>
          <div style={{ fontSize: 18, fontWeight: 800, color: waitColor }}>{wait}m</div>
          <div style={{ fontSize: 10, color: "var(--cs-text-3)" }}>Wait</div>
        </div>
        <div style={{ background: "rgba(255,255,255,0.03)", borderRadius: 8, padding: "8px", textAlign: "center" }}>
          <div style={{ fontSize: 18, fontWeight: 800, color: "var(--cs-text-1)" }}>{gate.queue_length}</div>
          <div style={{ fontSize: 10, color: "var(--cs-text-3)" }}>Queue</div>
        </div>
        <div style={{ background: "rgba(255,255,255,0.03)", borderRadius: 8, padding: "8px", textAlign: "center" }}>
          <div style={{ fontSize: 18, fontWeight: 800, color: "var(--cs-cyan)" }}>{gate.throughput_per_min}/m</div>
          <div style={{ fontSize: 10, color: "var(--cs-text-3)" }}>Rate</div>
        </div>
      </div>

      <div style={{ fontSize: 11, color: "var(--cs-text-3)" }}>
        Zone: <span style={{ color: "var(--cs-text-2)" }}>{gate.zone_code}</span>
        {" · "}Total: <span style={{ color: "var(--cs-text-2)" }}>{gate.scans_total.toLocaleString()}</span>
      </div>
    </div>
  );
}

export function GateGrid({ gates }: { gates: GateData[] }) {
  return (
    <div className="grid grid-cols-2 gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}>
      {gates.map((g) => <GateCard key={g.gate_code} gate={g} />)}
    </div>
  );
}
