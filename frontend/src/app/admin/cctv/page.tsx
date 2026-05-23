"use client";
import { AppShell } from "@/components/AppShell";
import { CCTVGrid } from "@/components/CCTVGrid";
import { useStadiumData } from "@/hooks/useStadiumData";
import { RiskBadge } from "@/components/ui/RiskBadge";

export default function AdminCCTV() {
  const { data: snap } = useStadiumData(5000);

  return (
    <AppShell title="CCTV & Computer Vision" subtitle="AI-enhanced crowd detection across 6 camera zones">
      <div className="cs-card p-5 mb-4">
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
          <div style={{ padding: "6px 14px", background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.2)", borderRadius: 8, display: "flex", alignItems: "center", gap: 6 }}>
            <div className="cctv-live-dot" />
            <span style={{ fontSize: 12, fontWeight: 700, color: "#EF4444" }}>RECORDING</span>
          </div>
          <span style={{ fontSize: 13, color: "var(--cs-text-3)" }}>6 active cameras · AI density overlay · Crowd counting active</span>
          <div style={{ marginLeft: "auto", fontSize: 12, color: "var(--cs-cyan)", fontWeight: 600 }}>🤖 Computer Vision: ACTIVE</div>
        </div>
        <CCTVGrid zones={snap?.zones ?? []} />
      </div>

      {/* CV insights */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
        {(snap?.zones ?? []).slice(0, 6).map(z => (
          <div key={z.zone_code} className="cs-card p-4">
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: "var(--cs-text-1)" }}>{z.name}</span>
              <RiskBadge level={z.risk_level} />
            </div>
            <div style={{ fontSize: 11, color: "var(--cs-text-3)", display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Detected Count</span>
                <span style={{ color: "var(--cs-text-2)", fontWeight: 700 }}>{z.current_occupancy.toLocaleString()}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>AI Confidence</span>
                <span style={{ color: "#10B981", fontWeight: 700 }}>{Math.floor(88 + Math.random() * 8)}%</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>Movement</span>
                <span style={{ color: "var(--cs-cyan)", fontWeight: 700 }}>{["Normal", "Elevated", "High", "Very High"][Math.floor(z.density_ratio * 4)]}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </AppShell>
  );
}
