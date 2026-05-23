"use client";
import { AppShell } from "@/components/AppShell";
import { GateGrid } from "@/components/GateGrid";
import { useStadiumData } from "@/hooks/useStadiumData";
import { EP, apiFetch } from "@/lib/api";
import { useAuthStore } from "@/store/authStore";
import toast from "react-hot-toast";

const GATE_STATUSES = ["OPEN", "CLOSED", "THROTTLED", "EMERGENCY_OPEN"];

export default function AdminGates() {
  const { data: snap, loading } = useStadiumData(4000);
  const { token } = useAuthStore();

  async function setGateStatus(code: string, status: string) {
    try {
      await apiFetch(EP.gateStatus(code), { method: "POST", body: JSON.stringify({ status }) }, token);
      toast.success(`Gate ${code} → ${status}`);
    } catch (e) { toast.error(String(e)); }
  }

  const open = snap?.gates.filter(g => g.status === "OPEN").length ?? 0;
  const congested = snap?.gates.filter(g => g.wait_time_minutes > 10).length ?? 0;

  return (
    <AppShell>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 900, color: "var(--cs-text-1)" }}>Gate Management</h1>
          <p style={{ fontSize: 14, color: "var(--cs-text-3)" }}>Real-time gate control and queue monitoring</p>
        </div>
        <div className="flex gap-3">
          <div className="cs-card px-4 py-3 text-center">
            <div style={{ fontSize: 22, fontWeight: 800, color: "var(--cs-safe)" }}>{open}</div>
            <div style={{ fontSize: 11, color: "var(--cs-text-3)" }}>Open</div>
          </div>
          <div className="cs-card px-4 py-3 text-center">
            <div style={{ fontSize: 22, fontWeight: 800, color: congested > 0 ? "var(--cs-warn)" : "var(--cs-safe)" }}>{congested}</div>
            <div style={{ fontSize: 11, color: "var(--cs-text-3)" }}>Congested</div>
          </div>
        </div>
      </div>

      {loading && !snap ? (
        <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}>
          {Array(13).fill(0).map((_, i) => <div key={i} className="shimmer" style={{ height: 130 }} />)}
        </div>
      ) : (
        <>
          <GateGrid gates={snap?.gates ?? []} />
          {/* Bulk control */}
          <div className="cs-card p-5 mt-6">
            <div style={{ fontSize: 14, fontWeight: 700, color: "var(--cs-text-1)", marginBottom: 12 }}>Bulk Gate Control</div>
            <div className="flex gap-3 flex-wrap">
              <button className="cs-btn cs-btn-primary" onClick={() => snap?.gates.forEach(g => setGateStatus(g.gate_code, "OPEN"))}>
                ✅ Open All
              </button>
              <button className="cs-btn cs-btn-ghost" onClick={() => snap?.gates.filter(g=>g.gate_type==="standard").forEach(g => setGateStatus(g.gate_code, "THROTTLED"))}>
                ⚡ Throttle Standard Gates
              </button>
              <button className="cs-btn cs-btn-danger" onClick={() => snap?.gates.forEach(g => setGateStatus(g.gate_code, "EMERGENCY_OPEN"))}>
                🚨 Emergency: Open All
              </button>
            </div>
          </div>
        </>
      )}
    </AppShell>
  );
}
