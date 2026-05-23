"use client";
import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { AppShell } from "@/components/AppShell";
import { StadiumHeatmap } from "@/components/StadiumHeatmap";
import { AgentFeed, AgentEvent } from "@/components/AgentFeed";
import { AgentChat } from "@/components/AgentChat";
import { PredictionPanel } from "@/components/PredictionPanel";
import { CCTVGrid } from "@/components/CCTVGrid";
import { GeminiWatchdog } from "@/components/GeminiWatchdog";
import { useStadiumData } from "@/hooks/useStadiumData";
import { useWebSocket } from "@/hooks/useWebSocket";
import { useAuthStore } from "@/store/authStore";
import { EP, apiFetch, ZoneData } from "@/lib/api";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import toast from "react-hot-toast";

const PHASES = ["PRE_MATCH", "MATCH", "DRINKS_BREAK", "INNINGS_BREAK", "POST_MATCH"];
const PHASE_EMOJI: Record<string, string> = { PRE_MATCH: "🏟️", MATCH: "🏏", DRINKS_BREAK: "☕", INNINGS_BREAK: "🔄", POST_MATCH: "🎉" };

/* ── Stat card component ─────────────────────────────────────────────────── */
function StatCard({ icon, title, value, sub, color, glowClass, trend }: { icon: string; title: string; value: string | number; sub: string; color: string; glowClass: string; trend?: "up" | "down" | "neutral" }) {
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className={`cs-card p-5 ${glowClass}`}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: "var(--cs-text-3)", textTransform: "uppercase", letterSpacing: "0.08em" }}>{title}</div>
        <div style={{ fontSize: 22, lineHeight: 1 }}>{icon}</div>
      </div>
      <div style={{ fontSize: 36, fontWeight: 900, color, lineHeight: 1, fontFamily: "'Space Grotesk', sans-serif", display: "flex", alignItems: "flex-end", gap: 6 }}>
        {value}
        {trend && <span style={{ fontSize: 14, marginBottom: 4, color: trend === "up" ? "#EF4444" : trend === "down" ? "#10B981" : "var(--cs-text-3)" }}>
          {trend === "up" ? "▲" : trend === "down" ? "▼" : "—"}
        </span>}
      </div>
      <div style={{ fontSize: 12, color: "var(--cs-text-3)", marginTop: 6 }}>{sub}</div>
    </motion.div>
  );
}

/* ── Phase selector ──────────────────────────────────────────────────────── */
function PhaseBar({ current, onChange }: { current: string; onChange: (p: string) => void }) {
  return (
    <div style={{ display: "flex", gap: 6, padding: "10px 16px", background: "rgba(0,0,0,0.3)", borderRadius: 12, border: "1px solid var(--cs-border)" }}>
      {PHASES.map(p => (
        <button key={p} onClick={() => onChange(p)}
          style={{
            padding: "7px 14px", borderRadius: 8, fontSize: 12, fontWeight: 700,
            background: current === p ? "rgba(0,212,255,0.15)" : "transparent",
            border: current === p ? "1px solid rgba(0,212,255,0.3)" : "1px solid transparent",
            color: current === p ? "var(--cs-cyan)" : "var(--cs-text-3)",
            cursor: "pointer", transition: "all 0.15s", whiteSpace: "nowrap",
          }}>
          {PHASE_EMOJI[p]} {p.replace("_", " ")}
        </button>
      ))}
    </div>
  );
}

export default function AdminDashboard() {
  const { user, token } = useAuthStore();
  const { data: snap, loading } = useStadiumData(3000);
  const [selectedZone, setSelectedZone] = useState<ZoneData | null>(null);
  const [agentEvents, setAgentEvents] = useState<AgentEvent[]>([
    { id: "1", ts: "just now", agent: "CrowdSense-Alpha", action: "System online — monitoring 12 zones", details: "All sensors active. Stadium fill at simulation baseline.", severity: "info" },
    { id: "2", ts: "30s ago",  agent: "Gate-Controller",  action: "Gate flow optimised",                details: "AI redistributed throughput across G3, G7, G9.", severity: "info" },
  ]);
  const [densityHistory, setDensityHistory] = useState<{ t: string; pct: number }[]>([]);
  const [activeView, setActiveView] = useState<"overview" | "cctv" | "prediction" | "chat">("overview");
  const [phase, setPhase] = useState("MATCH");

  // Sync phase from snapshot
  useEffect(() => { if (snap?.match_phase) setPhase(snap.match_phase); }, [snap?.match_phase]);

  // Density history
  useEffect(() => {
    if (!snap) return;
    const t = new Date(snap.timestamp).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    setDensityHistory(h => [...h.slice(-29), { t, pct: snap.fill_pct }]);
  }, [snap?.timestamp]);

  // WebSocket events
  const handleWS = useCallback((msg: { type: string; [k: string]: unknown }) => {
    if (msg.type === "agent_action") {
      const a = msg as { agent?: string; action?: string; summary?: string };
      setAgentEvents(e => [{ id: Date.now().toString(), ts: "just now", agent: a.agent ?? "Agent", action: a.action ?? "", details: a.summary ?? "", severity: "info" }, ...e]);
    }
    if (msg.type === "crowd_update") {
      const u = msg as { critical_zones?: string[] };
      if (u.critical_zones?.length) {
        setAgentEvents(e => [{ id: Date.now().toString(), ts: "just now", agent: "CrowdSense-Alpha", action: `⚠️ Critical zones: ${u.critical_zones?.join(", ")}`, details: "Density threshold exceeded.", severity: "critical" }, ...e]);
      }
    }
  }, []);
  useWebSocket("admin", String(user?.id ?? "admin"), undefined, handleWS);

  async function changePhase(p: string) {
    setPhase(p);
    try { await apiFetch(EP.simPhase, { method: "POST", body: JSON.stringify({ phase: p }) }, token); toast.success(`Phase → ${p}`); } catch { /* ignore */ }
  }
  async function triggerSurge(zone: string) {
    try { await apiFetch(EP.simSurge, { method: "POST", body: JSON.stringify({ zone_code: zone, intensity: 1.35 }) }, token); toast("⚡ Surge simulated in " + zone); } catch { /* ignore */ }
  }

  const fill = snap?.fill_pct ?? 0;
  const fillColor = fill >= 92 ? "var(--cs-danger)" : fill >= 85 ? "var(--cs-high)" : fill >= 75 ? "var(--cs-warn)" : "var(--cs-safe)";

  return (
    <AppShell>
      {/* ── Top control bar ── */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <h1 style={{ fontSize: 22, fontWeight: 900, color: "var(--cs-text-1)", fontFamily: "'Space Grotesk', sans-serif", margin: 0 }}>Command Centre</h1>
          <p style={{ fontSize: 13, color: "var(--cs-text-3)", margin: "4px 0 0" }}>Live intelligence · {snap ? new Date(snap.timestamp).toLocaleTimeString() : "Connecting…"}</p>
        </div>
        <PhaseBar current={phase} onChange={changePhase} />
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 14px", borderRadius: 10, background: "rgba(0,0,0,0.3)", border: "1px solid var(--cs-border)" }}>
          <div style={{ width: 8, height: 8, borderRadius: "50%", background: snap ? "#10B981" : "#64748B", boxShadow: snap ? "0 0 10px #10B981" : "none" }} className={snap ? "animate-pulse-ring" : ""} />
          <span style={{ fontSize: 12, fontWeight: 700, color: snap ? "#10B981" : "var(--cs-text-3)" }}>{snap ? "LIVE" : loading ? "CONNECTING" : "OFFLINE"}</span>
        </div>
      </div>

      {/* ── Metric cards ── */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14, marginBottom: 20 }}>
        <StatCard icon="👥" title="Stadium Fill" value={snap ? `${snap.fill_pct.toFixed(1)}%` : "—"} sub={snap ? `${snap.total_occupancy.toLocaleString()} of ${snap.capacity.toLocaleString()}` : "Loading"} color={fillColor} glowClass={fill >= 92 ? "metric-glow-red" : fill >= 75 ? "metric-glow-amber" : "metric-glow-green"} />
        <StatCard icon="🚨" title="Active Incidents" value={snap?.active_incidents ?? "—"} sub={(snap?.active_incidents ?? 0) === 0 ? "All clear ✅" : "Needs attention"} color={(snap?.active_incidents ?? 0) > 0 ? "var(--cs-danger)" : "var(--cs-safe)"} glowClass={(snap?.active_incidents ?? 0) > 0 ? "metric-glow-red" : "metric-glow-green"} trend={(snap?.active_incidents ?? 0) > 0 ? "up" : "neutral"} />
        <StatCard icon="🚧" title="Open Gates" value={snap?.open_gates ?? "—"} sub="of 13 total gates" color="var(--cs-cyan)" glowClass="metric-glow-cyan" />
        <StatCard icon="⚠️" title="Critical Zones" value={snap?.critical_zones?.length ?? 0} sub={snap?.critical_zones?.length ? snap.critical_zones.join(", ") : "None ✅"} color={(snap?.critical_zones?.length ?? 0) > 0 ? "var(--cs-danger)" : "var(--cs-safe)"} glowClass={(snap?.critical_zones?.length ?? 0) > 0 ? "metric-glow-red" : "metric-glow-green"} />
      </div>

      {/* ── View tabs ── */}
      <div style={{ display: "flex", gap: 0, marginBottom: 16, background: "rgba(0,0,0,0.3)", borderRadius: 12, border: "1px solid var(--cs-border)", padding: 4 }}>
        {([["overview", "🗺 Overview"], ["cctv", "📹 CCTV"], ["prediction", "🔮 Prediction"], ["chat", "💬 AI Chat"]] as const).map(([id, label]) => (
          <button key={id} onClick={() => setActiveView(id)}
            style={{ flex: 1, padding: "9px 12px", borderRadius: 10, fontSize: 13, fontWeight: 700, background: activeView === id ? "rgba(0,212,255,0.12)" : "transparent", border: activeView === id ? "1px solid rgba(0,212,255,0.25)" : "1px solid transparent", color: activeView === id ? "var(--cs-cyan)" : "var(--cs-text-3)", cursor: "pointer", transition: "all 0.15s" }}>
            {label}
          </button>
        ))}
      </div>

      {/* ── Main content ── */}
      <AnimatePresence mode="wait">
        {activeView === "overview" && (
          <motion.div key="overview" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            style={{ display: "grid", gridTemplateColumns: "1fr 320px", gap: 16 }}>
            {/* Left */}
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {/* Density chart */}
              <div className="cs-card p-5">
                <div style={{ fontSize: 14, fontWeight: 700, color: "var(--cs-text-1)", marginBottom: 14 }}>Stadium Fill % — Live (30s rolling window)</div>
                <ResponsiveContainer width="100%" height={130}>
                  <AreaChart data={densityHistory} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="fillGradAdmin" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={fillColor} stopOpacity={0.35} />
                        <stop offset="95%" stopColor={fillColor} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                    <XAxis dataKey="t" tick={{ fill: "rgba(255,255,255,0.25)", fontSize: 9 }} tickLine={false} interval={4} />
                    <YAxis domain={[0, 100]} tick={{ fill: "rgba(255,255,255,0.25)", fontSize: 9 }} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={{ background: "#1a2235", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 10, fontSize: 12, color: "#F1F5F9" }} formatter={(v) => [`${Number(v).toFixed(1)}%`, "Fill"]} />
                    <Area type="monotone" dataKey="pct" stroke={fillColor} fill="url(#fillGradAdmin)" strokeWidth={2} dot={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              {/* Heatmap */}
              <div className="cs-card p-4">
                <div style={{ fontSize: 14, fontWeight: 700, color: "var(--cs-text-1)", marginBottom: 12 }}>📍 Live Zone Heatmap — click a zone for detail</div>
                <StadiumHeatmap zones={snap?.zones ?? []} onZoneClick={setSelectedZone} selectedZone={selectedZone?.zone_code} />
              </div>

              {/* Agent feed */}
              <div className="cs-card p-5">
                <div style={{ fontSize: 14, fontWeight: 700, color: "var(--cs-text-1)", marginBottom: 12 }}>🤖 Live AI Agent Activity</div>
                <AgentFeed events={agentEvents} />
              </div>

              {/* Gemini Watchdog */}
              <GeminiWatchdog snap={snap} onBroadcast={(msg) => setAgentEvents(e => [{ id: Date.now().toString(), ts: "just now", agent: "GeminiWatchdog", action: "📢 Auto-broadcast triggered", details: msg, severity: "critical" }, ...e])} />
            </div>

            {/* Right sidebar */}
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {/* Zone detail */}
              <AnimatePresence mode="wait">
                {selectedZone ? (
                  <motion.div key="zone" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} className="cs-card p-5">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 }}>
                      <div>
                        <div style={{ fontSize: 17, fontWeight: 800, color: "var(--cs-text-1)" }}>{selectedZone.name}</div>
                        <div style={{ fontSize: 12, color: "var(--cs-text-3)" }}>{selectedZone.zone_code}</div>
                      </div>
                      <RiskBadge level={selectedZone.risk_level} />
                    </div>
                    {/* Ring progress */}
                    <div style={{ display: "flex", justifyContent: "center", marginBottom: 14 }}>
                      <svg width="100" height="100" viewBox="0 0 100 100">
                        <circle cx="50" cy="50" r="40" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="10" />
                        <circle cx="50" cy="50" r="40" fill="none"
                          stroke={selectedZone.density_ratio > 0.92 ? "#EF4444" : selectedZone.density_ratio > 0.75 ? "#F59E0B" : "#10B981"}
                          strokeWidth="10" strokeLinecap="round"
                          strokeDasharray={`${selectedZone.density_ratio * 251} 251`}
                          strokeDashoffset="0"
                          transform="rotate(-90 50 50)"
                          className="progress-ring"
                        />
                        <text x="50" y="46" textAnchor="middle" fontSize="16" fontWeight="900" fill="white">{Math.round(selectedZone.density_ratio * 100)}%</text>
                        <text x="50" y="60" textAnchor="middle" fontSize="9" fill="rgba(255,255,255,0.4)">DENSITY</text>
                      </svg>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {[["Occupancy", `${selectedZone.current_occupancy.toLocaleString()} / ${selectedZone.capacity.toLocaleString()}`],
                        ["Status", selectedZone.is_locked ? "🔒 Locked" : "✅ Open"]].map(([k, v]) => (
                        <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "8px 10px", background: "rgba(255,255,255,0.03)", borderRadius: 8 }}>
                          <span style={{ fontSize: 12, color: "var(--cs-text-3)" }}>{k}</span>
                          <span style={{ fontSize: 12, fontWeight: 700, color: "var(--cs-text-1)" }}>{v}</span>
                        </div>
                      ))}
                    </div>
                    <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                      <button className="cs-btn cs-btn-danger" style={{ flex: 1, justifyContent: "center", fontSize: 12, padding: "8px" }} onClick={() => triggerSurge(selectedZone.zone_code)}>⚡ Sim Surge</button>
                      <button className="cs-btn cs-btn-ghost" style={{ flex: 1, justifyContent: "center", fontSize: 12, padding: "8px" }} onClick={() => setSelectedZone(null)}>✕</button>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div key="no-zone" className="cs-card p-6" style={{ textAlign: "center" }}>
                    <div style={{ fontSize: 36, marginBottom: 10 }}>🗺️</div>
                    <div style={{ fontSize: 13, color: "var(--cs-text-3)" }}>Click a zone on the heatmap to inspect it</div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Zone risk table */}
              <div className="cs-card p-5">
                <div style={{ fontSize: 13, fontWeight: 700, color: "var(--cs-text-1)", marginBottom: 10 }}>Zone Density — All Sectors</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 5, maxHeight: 340, overflowY: "auto" }}>
                  {(snap?.zones ?? []).filter(z => z.zone_code !== "FIELD").map(z => {
                    const pct = Math.round(z.density_ratio * 100);
                    const color = z.density_ratio >= 0.92 ? "#DC2626" : z.density_ratio >= 0.85 ? "#EF4444" : z.density_ratio >= 0.75 ? "#F97316" : z.density_ratio >= 0.6 ? "#F59E0B" : "#10B981";
                    return (
                      <div key={z.zone_code} onClick={() => setSelectedZone(z)} style={{ cursor: "pointer", padding: "7px 10px", borderRadius: 8, background: "rgba(255,255,255,0.03)", transition: "background 0.15s" }}
                        onMouseEnter={e => (e.currentTarget.style.background = "rgba(255,255,255,0.06)")}
                        onMouseLeave={e => (e.currentTarget.style.background = "rgba(255,255,255,0.03)")}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                          <span style={{ flex: 1, fontSize: 11, color: "var(--cs-text-2)", fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{z.name}</span>
                          <span style={{ fontSize: 11, color, fontWeight: 800, flexShrink: 0 }}>{pct}%</span>
                        </div>
                        <div style={{ height: 5, background: "rgba(255,255,255,0.06)", borderRadius: 3, overflow: "hidden" }}>
                          <div style={{ height: "100%", width: `${pct}%`, background: color, borderRadius: 3, transition: "width 1s ease" }} />
                        </div>
                      </div>
                    );
                  })}
                  {(snap?.zones ?? []).length === 0 && <div style={{ textAlign: "center", color: "var(--cs-text-3)", padding: 12, fontSize: 12 }}>Loading zone data…</div>}
                </div>
              </div>

              {/* Quick actions */}
              <div className="cs-card p-5">
                <div style={{ fontSize: 13, fontWeight: 700, color: "var(--cs-text-1)", marginBottom: 10 }}>Quick Actions</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <button className="cs-btn cs-btn-danger" style={{ justifyContent: "flex-start", fontSize: 12 }} onClick={async () => { try { await apiFetch(EP.alerts, { method: "POST", body: JSON.stringify({ title: "EMERGENCY EVACUATION", message: "Please follow emergency evacuation procedures immediately. Move calmly to nearest exit.", severity: "EMERGENCY", target: "ALL" }) }, token); toast("🚨 Emergency broadcast sent!"); } catch { /* ignore */ } }}>🚨 Emergency Broadcast ALL</button>
                  <button className="cs-btn cs-btn-ghost" style={{ justifyContent: "flex-start", fontSize: 12 }} onClick={async () => { try { await apiFetch(EP.alerts, { method: "POST", body: JSON.stringify({ title: "Gate Update", message: "Gates G3 and G7 are now open. Please distribute evenly.", severity: "INFO", target: "FANS" }) }, token); toast.success("Fan alert sent"); } catch { /* ignore */ } }}>📢 Notify Fans</button>
                  <button className="cs-btn cs-btn-ghost" style={{ justifyContent: "flex-start", fontSize: 12 }} onClick={() => setActiveView("prediction")}>🔮 View AI Predictions</button>
                  <button className="cs-btn cs-btn-ghost" style={{ justifyContent: "flex-start", fontSize: 12 }} onClick={() => setActiveView("cctv")}>📹 Open CCTV View</button>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {activeView === "cctv" && (
          <motion.div key="cctv" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="cs-card p-5">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 800, color: "var(--cs-text-1)", fontFamily: "'Space Grotesk', sans-serif" }}>📹 CCTV Surveillance — Computer Vision</div>
                <div style={{ fontSize: 12, color: "var(--cs-text-3)", marginTop: 3 }}>AI-enhanced crowd detection · 6 cameras · Real-time density overlay</div>
              </div>
              <div style={{ padding: "6px 14px", background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.2)", borderRadius: 8, display: "flex", alignItems: "center", gap: 6 }}>
                <div className="cctv-live-dot" />
                <span style={{ fontSize: 12, fontWeight: 700, color: "#EF4444" }}>RECORDING</span>
              </div>
            </div>
            <CCTVGrid zones={snap?.zones ?? []} />
          </motion.div>
        )}

        {activeView === "prediction" && (
          <motion.div key="prediction" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <PredictionPanel currentFill={snap?.fill_pct ?? 65} matchPhase={phase} zoneNames={(snap?.zones ?? []).map(z => z.zone_code)} />
          </motion.div>
        )}

        {activeView === "chat" && (
          <motion.div key="chat" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="cs-card overflow-hidden">
            <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--cs-border)" }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: "var(--cs-text-1)" }}>🤖 Direct AI Agent Console — Gemini 2.5 Flash</div>
              <div style={{ fontSize: 12, color: "var(--cs-text-3)", marginTop: 2 }}>Ask about crowd conditions, emergency protocols, gate management</div>
            </div>
            <AgentChat />
          </motion.div>
        )}
      </AnimatePresence>
    </AppShell>
  );
}

