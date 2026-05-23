"use client";
import { AppShell } from "@/components/AppShell";
import { StadiumHeatmap } from "@/components/StadiumHeatmap";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { DensityBar } from "@/components/ui/RiskBadge";
import { useStadiumData } from "@/hooks/useStadiumData";
import { useState } from "react";
import { ZoneData } from "@/lib/api";

export default function AdminHeatmap() {
  const { data: snap, loading } = useStadiumData(3000);
  const [selected, setSelected] = useState<ZoneData | null>(null);

  return (
    <AppShell>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 900, color: "var(--cs-text-1)" }}>Stadium Heatmap</h1>
          <p style={{ fontSize: 14, color: "var(--cs-text-3)" }}>Live crowd density across all zones</p>
        </div>
      </div>

      <div className="grid gap-6" style={{ gridTemplateColumns: "1fr 280px" }}>
        <div className="cs-card p-4">
          {loading && !snap ? (
            <div style={{ height: 400, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--cs-text-3)" }}>
              Loading heatmap…
            </div>
          ) : (
            <StadiumHeatmap zones={snap?.zones ?? []} onZoneClick={setSelected} selectedZone={selected?.zone_code} />
          )}
        </div>

        <div className="flex flex-col gap-4">
          {/* Zone list */}
          <div className="cs-card p-4">
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--cs-text-1)", marginBottom: 12 }}>All Zones</div>
            <div className="flex flex-col gap-3" style={{ maxHeight: 480, overflowY: "auto" }}>
              {(snap?.zones ?? []).map((z) => (
                <div
                  key={z.zone_code}
                  onClick={() => setSelected(z)}
                  style={{
                    padding: "10px 12px", borderRadius: 12, cursor: "pointer",
                    background: selected?.zone_code === z.zone_code ? "rgba(0,212,255,0.08)" : "rgba(255,255,255,0.03)",
                    border: selected?.zone_code === z.zone_code ? "1px solid rgba(0,212,255,0.2)" : "1px solid transparent",
                    transition: "all 0.15s",
                  }}
                >
                  <div className="flex justify-between items-center mb-2">
                    <span style={{ fontSize: 13, fontWeight: 700, color: "var(--cs-text-1)" }}>{z.name}</span>
                    <RiskBadge level={z.risk_level} />
                  </div>
                  <DensityBar ratio={z.density_ratio} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Selected zone detail */}
      {selected && (
        <div className="cs-card p-5 mt-4">
          <div className="flex items-center justify-between mb-3">
            <div style={{ fontSize: 18, fontWeight: 800, color: "var(--cs-text-1)" }}>{selected.name} ({selected.zone_code})</div>
            <RiskBadge level={selected.risk_level} />
          </div>
          <div className="grid grid-cols-4 gap-4">
            {[
              ["Current", selected.current_occupancy.toLocaleString()],
              ["Capacity", selected.capacity.toLocaleString()],
              ["Density", `${Math.round(selected.density_ratio * 100)}%`],
              ["Status", selected.is_locked ? "🔒 Locked" : "✅ Open"],
            ].map(([k, v]) => (
              <div key={k} style={{ background: "rgba(255,255,255,0.04)", borderRadius: 10, padding: "12px", textAlign: "center" }}>
                <div style={{ fontSize: 18, fontWeight: 800, color: "var(--cs-cyan)" }}>{v}</div>
                <div style={{ fontSize: 11, color: "var(--cs-text-3)", marginTop: 2 }}>{k}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </AppShell>
  );
}
