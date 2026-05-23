"use client";

export type RiskLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" | "CRUSH_IMMINENT";

const RISK_CONFIG: Record<RiskLevel, { label: string; cls: string }> = {
  LOW:            { label: "Safe",    cls: "risk-LOW" },
  MEDIUM:         { label: "Medium",  cls: "risk-MEDIUM" },
  HIGH:           { label: "High",    cls: "risk-HIGH" },
  CRITICAL:       { label: "Critical",cls: "risk-CRITICAL" },
  CRUSH_IMMINENT: { label: "CRUSH!",  cls: "risk-CRUSH_IMMINENT" },
};

export function RiskBadge({ level }: { level: RiskLevel }) {
  const { label, cls } = RISK_CONFIG[level] ?? RISK_CONFIG.LOW;
  return <span className={`risk-badge ${cls}`}>{label}</span>;
}

export function DensityBar({ ratio }: { ratio: number }) {
  const pct = Math.round(ratio * 100);
  const color = ratio < 0.75 ? "#10B981" : ratio < 0.85 ? "#F59E0B" : ratio < 0.92 ? "#F97316" : "#EF4444";
  return (
    <div className="w-full" title={`${pct}% density`}>
      <div className="flex justify-between mb-1">
        <span style={{ fontSize: 11, color: "var(--cs-text-3)" }}>Density</span>
        <span style={{ fontSize: 11, color, fontWeight: 700 }}>{pct}%</span>
      </div>
      <div style={{ height: 4, background: "rgba(255,255,255,0.07)", borderRadius: 4, overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${pct}%`, background: color, borderRadius: 4, transition: "width 0.8s ease" }} />
      </div>
    </div>
  );
}
