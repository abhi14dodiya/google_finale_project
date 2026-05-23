"use client";
import { AppShell } from "@/components/AppShell";
import { PredictionPanel } from "@/components/PredictionPanel";
import { useStadiumData } from "@/hooks/useStadiumData";
import { useState, useEffect } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell, Legend } from "recharts";

const TOOLTIP = { contentStyle: { background: "#1a2235", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 10, fontSize: 12, color: "#F1F5F9" } };
const COLORS = ["#00D4FF","#10B981","#F59E0B","#EF4444","#A78BFA","#F97316","#06B6D4","#84CC16"];

function useCounterAnim(target: number) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    let current = 0;
    const step = target / 40;
    const t = setInterval(() => { current = Math.min(current + step, target); setVal(Math.floor(current)); if (current >= target) clearInterval(t); }, 25);
    return () => clearInterval(t);
  }, [target]);
  return val;
}

export default function AdminAnalytics() {
  const { data: snap } = useStadiumData(5000);
  const totalPeople = useCounterAnim(snap?.total_occupancy ?? 68400);
  const [gateHistory] = useState(() =>
    Array.from({ length: 20 }, (_, i) => ({
      t: `${i * 3}m`,
      G1: Math.floor(Math.random() * 80 + 40),
      G3: Math.floor(Math.random() * 60 + 30),
      G7: Math.floor(Math.random() * 100 + 20),
      G9: Math.floor(Math.random() * 70 + 50),
    }))
  );

  const zoneDistribution = (snap?.zones ?? []).filter(z => z.zone_code !== "FIELD").map(z => ({
    name: z.name.replace("Stand", "").replace("  ", " ").trim(),
    value: z.current_occupancy,
  }));

  const incidentTypes = [
    { name: "Crowd Surge", count: 3 },
    { name: "Medical",     count: 1 },
    { name: "Gate Queue",  count: 5 },
    { name: "Security",    count: 2 },
    { name: "Technical",   count: 1 },
  ];

  return (
    <AppShell title="Analytics Dashboard" subtitle="Real-time crowd analytics, trend analysis, incident breakdown">
      {/* KPI counters */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14, marginBottom: 24 }}>
        {[
          { label: "Total People", value: totalPeople.toLocaleString(), icon: "👥", color: "#00D4FF" },
          { label: "Gates Scanned", value: (snap?.gates ?? []).reduce((s, g) => s + g.scans_total, 0).toLocaleString(), icon: "🎫", color: "#10B981" },
          { label: "Avg Wait", value: `${Math.round((snap?.gates ?? []).reduce((s, g) => s + g.wait_time_minutes, 0) / Math.max((snap?.gates ?? []).length, 1))}m`, icon: "⏱️", color: "#F59E0B" },
          { label: "Fill Rate", value: `${snap?.fill_pct?.toFixed(1) ?? "—"}%`, icon: "📊", color: snap && snap.fill_pct > 90 ? "#EF4444" : "#A78BFA" },
        ].map(k => (
          <div key={k.label} className="cs-card p-5" style={{ textAlign: "center" }}>
            <div style={{ fontSize: 28, marginBottom: 8 }}>{k.icon}</div>
            <div style={{ fontSize: 32, fontWeight: 900, color: k.color, fontFamily: "'Space Grotesk', sans-serif" }}>{k.value}</div>
            <div style={{ fontSize: 12, color: "var(--cs-text-3)", marginTop: 4 }}>{k.label}</div>
          </div>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 20 }}>
        {/* Gate throughput over time */}
        <div className="cs-card p-5">
          <div style={{ fontSize: 14, fontWeight: 700, color: "var(--cs-text-1)", marginBottom: 14 }}>Gate Throughput Over Time (scans/min)</div>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={gateHistory} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
              <XAxis dataKey="t" tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 9 }} tickLine={false} />
              <YAxis tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 9 }} tickLine={false} axisLine={false} />
              <Tooltip {...TOOLTIP} />
              <Legend wrapperStyle={{ fontSize: 11, color: "rgba(255,255,255,0.5)" }} />
              {["G1","G3","G7","G9"].map((g, i) => <Line key={g} type="monotone" dataKey={g} stroke={COLORS[i]} strokeWidth={2} dot={false} />)}
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Zone distribution pie */}
        <div className="cs-card p-5">
          <div style={{ fontSize: 14, fontWeight: 700, color: "var(--cs-text-1)", marginBottom: 14 }}>Zone Occupancy Distribution</div>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie data={zoneDistribution.slice(0, 8)} cx="50%" cy="50%" outerRadius={75} innerRadius={35} dataKey="value" paddingAngle={2}>
                {zoneDistribution.slice(0, 8).map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} fillOpacity={0.85} />)}
              </Pie>
              <Tooltip {...TOOLTIP} formatter={(v: unknown) => [(v as number).toLocaleString(), "People"]} />
              <Legend wrapperStyle={{ fontSize: 10, color: "rgba(255,255,255,0.5)" }} iconSize={8} />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Incident breakdown */}
        <div className="cs-card p-5">
          <div style={{ fontSize: 14, fontWeight: 700, color: "var(--cs-text-1)", marginBottom: 14 }}>Incident Breakdown (Today)</div>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={incidentTypes} layout="vertical" margin={{ top: 4, right: 4, left: 20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" horizontal={false} />
              <XAxis type="number" tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 9 }} tickLine={false} axisLine={false} />
              <YAxis type="category" dataKey="name" tick={{ fill: "rgba(255,255,255,0.4)", fontSize: 11 }} tickLine={false} width={80} />
              <Tooltip {...TOOLTIP} />
              <Bar dataKey="count" fill="#EF4444" fillOpacity={0.75} radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Zone density bar chart */}
        <div className="cs-card p-5">
          <div style={{ fontSize: 14, fontWeight: 700, color: "var(--cs-text-1)", marginBottom: 14 }}>Zone Density Comparison</div>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={(snap?.zones ?? []).filter(z => z.zone_code !== "FIELD").map(z => ({ name: z.zone_code, density: Math.round(z.density_ratio * 100) }))} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
              <XAxis dataKey="name" tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 9 }} tickLine={false} />
              <YAxis domain={[0, 100]} tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 9 }} tickLine={false} axisLine={false} />
              <Tooltip {...TOOLTIP} formatter={(v: unknown) => [`${v}%`]} />
              <Bar dataKey="density" radius={[4, 4, 0, 0]}>
                {(snap?.zones ?? []).filter(z => z.zone_code !== "FIELD").map((z, i) => (
                  <Cell key={i} fill={z.density_ratio > 0.92 ? "#EF4444" : z.density_ratio > 0.85 ? "#F97316" : z.density_ratio > 0.75 ? "#F59E0B" : "#10B981"} fillOpacity={0.8} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Prediction panel */}
      <PredictionPanel currentFill={snap?.fill_pct ?? 65} matchPhase={snap?.match_phase ?? "MATCH"} zoneNames={(snap?.zones ?? []).map(z => z.zone_code)} />
    </AppShell>
  );
}
