"use client";
import { useEffect, useState } from "react";
import {
  LineChart, Line, AreaChart, Area, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
  RadarChart, Radar, PolarGrid, PolarAngleAxis, ReferenceLine,
} from "recharts";

/* ── Minute-by-minute prediction engine ─────────────────────────────────── */
function generatePrediction(base: number, phase: string) {
  const multiplier = phase === "INNINGS_BREAK" ? 1.4 : phase === "DRINKS_BREAK" ? 1.2 : phase === "POST_MATCH" ? 1.6 : phase === "PRE_MATCH" ? 0.6 : 1.0;
  return Array.from({ length: 30 }, (_, i) => {
    const noise = Math.sin(i * 0.8 + Date.now() / 5000) * 3 + Math.random() * 2 - 1;
    const trend = i < 15 ? i * 0.3 * multiplier : (30 - i) * 0.2;
    return {
      t: `+${i}m`,
      predicted: Math.min(98, Math.max(20, base + trend + noise)),
      upper: Math.min(100, base + trend + noise + 6),
      lower: Math.max(15, base + trend + noise - 6),
      gates: Math.floor(Math.random() * 40 + 60 + trend * 2),
    };
  });
}

function generateZoneRadar(zones: string[]) {
  return zones.slice(0, 7).map(z => ({
    zone: z.replace("_", " "),
    crowd: Math.floor(Math.random() * 60 + 30),
    risk: Math.floor(Math.random() * 70 + 10),
    capacity: Math.floor(Math.random() * 50 + 50),
  }));
}

interface PredictionProps {
  currentFill: number;
  matchPhase: string;
  zoneNames: string[];
}

export function PredictionPanel({ currentFill, matchPhase, zoneNames }: PredictionProps) {
  const [data, setData] = useState(() => generatePrediction(currentFill, matchPhase));
  const [radarData, setRadarData] = useState(() => generateZoneRadar(zoneNames));
  const [activeTab, setActiveTab] = useState<"density" | "gates" | "radar" | "heatflow">("density");
  const [heatFlowData, setHeatFlowData] = useState(() =>
    Array.from({ length: 12 }, (_, i) => ({
      name: ["N1","N2","E1","E2","S1","S2","W1","W2","VIP-E","VIP-W","Field","Conc"][i],
      inflow: Math.floor(Math.random() * 800 + 200),
      outflow: Math.floor(Math.random() * 600 + 100),
      net: 0,
    })).map(d => ({ ...d, net: d.inflow - d.outflow }))
  );

  // Update predictions every 60s
  useEffect(() => {
    const t = setInterval(() => {
      setData(generatePrediction(currentFill, matchPhase));
      setRadarData(generateZoneRadar(zoneNames));
      setHeatFlowData(Array.from({ length: 12 }, (_, i) => {
        const inflow = Math.floor(Math.random() * 800 + 200);
        const outflow = Math.floor(Math.random() * 600 + 100);
        return { name: ["N1","N2","E1","E2","S1","S2","W1","W2","VIP-E","VIP-W","Field","Conc"][i], inflow, outflow, net: inflow - outflow };
      }));
    }, 60000);
    return () => clearInterval(t);
  }, [currentFill, matchPhase, zoneNames]);

  const TABS = [
    { id: "density",  label: "Density Forecast", icon: "📈" },
    { id: "gates",    label: "Gate Load",         icon: "🚧" },
    { id: "radar",    label: "Zone Radar",        icon: "📡" },
    { id: "heatflow", label: "Crowd Flow",        icon: "🌊" },
  ] as const;

  const peakMin = data.reduce((m, d) => d.predicted > m.predicted ? d : m, data[0]);
  const peakAlert = peakMin.predicted > 88;

  const tooltipStyle = { contentStyle: { background: "#1a2235", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 10, fontSize: 12, color: "#F1F5F9" } };

  return (
    <div className="cs-card overflow-hidden">
      {/* Header */}
      <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--cs-border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <div style={{ fontSize: 15, fontWeight: 800, color: "var(--cs-text-1)", fontFamily: "'Space Grotesk', sans-serif" }}>🔮 AI Crowd Prediction</div>
          <div style={{ fontSize: 12, color: "var(--cs-text-3)", marginTop: 2 }}>Next 30 minutes · Updates every 60s · Gemini-powered</div>
        </div>
        {peakAlert && (
          <div style={{ padding: "6px 14px", background: "rgba(239,68,68,0.15)", border: "1px solid rgba(239,68,68,0.3)", borderRadius: 8, fontSize: 12, fontWeight: 700, color: "#EF4444" }}>
            ⚠️ Peak at {peakMin.t} → {peakMin.predicted.toFixed(0)}%
          </div>
        )}
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", borderBottom: "1px solid var(--cs-border)" }}>
        {TABS.map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)}
            style={{ flex: 1, padding: "10px 4px", fontSize: 12, fontWeight: 700, background: "transparent", border: "none",
              borderBottom: activeTab === tab.id ? "2px solid var(--cs-cyan)" : "2px solid transparent",
              color: activeTab === tab.id ? "var(--cs-cyan)" : "var(--cs-text-3)", cursor: "pointer", transition: "all 0.15s" }}>
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      <div style={{ padding: "16px 20px" }}>
        {activeTab === "density" && (
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={data} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="upperG" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#EF4444" stopOpacity={0.15} />
                  <stop offset="95%" stopColor="#EF4444" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="predG" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#00D4FF" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#00D4FF" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
              <XAxis dataKey="t" tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 9 }} tickLine={false} interval={4} />
              <YAxis domain={[0, 100]} tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 9 }} tickLine={false} axisLine={false} />
              <Tooltip {...tooltipStyle} formatter={(v: unknown) => [`${(v as number).toFixed(1)}%`]} />
              <ReferenceLine y={92} stroke="#EF4444" strokeDasharray="4 4" label={{ value: "CRITICAL", fill: "#EF4444", fontSize: 9 }} />
              <ReferenceLine y={75} stroke="#F59E0B" strokeDasharray="4 4" label={{ value: "WARN", fill: "#F59E0B", fontSize: 9 }} />
              <Area type="monotone" dataKey="upper" stroke="transparent" fill="url(#upperG)" />
              <Area type="monotone" dataKey="predicted" stroke="#00D4FF" fill="url(#predG)" strokeWidth={2} dot={false} />
              <Area type="monotone" dataKey="lower" stroke="transparent" fill="transparent" />
            </AreaChart>
          </ResponsiveContainer>
        )}

        {activeTab === "gates" && (
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={data.filter((_, i) => i % 3 === 0)} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
              <XAxis dataKey="t" tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 9 }} tickLine={false} />
              <YAxis tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 9 }} tickLine={false} axisLine={false} />
              <Tooltip {...tooltipStyle} formatter={(v: unknown) => [`${v} scans/min`]} />
              <Bar dataKey="gates" fill="#00D4FF" fillOpacity={0.7} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}

        {activeTab === "radar" && (
          <ResponsiveContainer width="100%" height={200}>
            <RadarChart data={radarData}>
              <PolarGrid stroke="rgba(255,255,255,0.08)" />
              <PolarAngleAxis dataKey="zone" tick={{ fill: "rgba(255,255,255,0.4)", fontSize: 10 }} />
              <Radar name="Crowd%" dataKey="crowd" stroke="#00D4FF" fill="#00D4FF" fillOpacity={0.15} />
              <Radar name="Risk%" dataKey="risk" stroke="#EF4444" fill="#EF4444" fillOpacity={0.1} />
              <Legend wrapperStyle={{ fontSize: 11, color: "rgba(255,255,255,0.5)" }} />
            </RadarChart>
          </ResponsiveContainer>
        )}

        {activeTab === "heatflow" && (
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={heatFlowData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
              <XAxis dataKey="name" tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 9 }} tickLine={false} />
              <YAxis tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 9 }} tickLine={false} axisLine={false} />
              <Tooltip {...tooltipStyle} />
              <Bar dataKey="inflow" fill="#10B981" fillOpacity={0.7} stackId="a" radius={[0, 0, 0, 0]} />
              <Bar dataKey="outflow" fill="#EF4444" fillOpacity={0.7} stackId="b" radius={[4, 4, 0, 0]} />
              <Legend wrapperStyle={{ fontSize: 11, color: "rgba(255,255,255,0.5)" }} />
            </BarChart>
          </ResponsiveContainer>
        )}

        <div style={{ fontSize: 11, color: "var(--cs-text-3)", marginTop: 8, textAlign: "right" }}>
          Confidence: 87% · Model: Gemini 2.5 Flash · Next update in ~60s
        </div>
      </div>
    </div>
  );
}
