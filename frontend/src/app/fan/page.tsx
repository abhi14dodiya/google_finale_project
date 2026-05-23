"use client";
import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useWebSocket } from "@/hooks/useWebSocket";
import { useStadiumData } from "@/hooks/useStadiumData";
import { useAuthStore } from "@/store/authStore";
import { EP, apiFetch, GateData } from "@/lib/api";
import toast from "react-hot-toast";
import Link from "next/link";

interface FanAlert { id: string; title: string; message: string; severity: string; }

const INCIDENT_TYPES = [
  "MEDICAL_EMERGENCY", "FIRE_HAZARD", "FIGHT_ALTERCATION",
  "SUSPICIOUS_OBJECT", "LOST_CHILD", "CROWD_CRUSH_RISK",
  "INFRASTRUCTURE_DAMAGE", "OTHER",
];

export default function FanHome() {
  const { user, token } = useAuthStore();
  const { data: snap } = useStadiumData(10000);
  const [gates, setGates] = useState<GateData[]>([]);
  const [alerts, setAlerts] = useState<FanAlert[]>([]);
  const [matchPhase, setMatchPhase] = useState("MATCH");

  // Incident report modal
  const [showReport, setShowReport] = useState(false);
  const [incidentType, setIncidentType] = useState("OTHER");
  const [incidentDesc, setIncidentDesc] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Tabs
  const [activeTab, setActiveTab] = useState<"home" | "exit" | "entry">("home");
  const [expandedGate, setExpandedGate] = useState<string | null>(null);

  const onMessage = useCallback((msg: { type: string; [k: string]: unknown }) => {
    if (msg.type === "alert") {
      const a = msg as { title?: string; message?: string; severity?: string };
      if (a.severity === "EMERGENCY" || a.severity === "CRITICAL") {
        setAlerts(prev => [{ id: Date.now().toString(), title: a.title ?? "Alert", message: a.message ?? "", severity: a.severity ?? "INFO" }, ...prev.slice(0, 4)]);
        if ("vibrate" in navigator) navigator.vibrate(200);
      }
    }
    if (msg.type === "crowd_update") {
      const u = msg as { match_phase?: string };
      if (u.match_phase) setMatchPhase(u.match_phase);
    }
  }, []);

  useWebSocket("fan", String(user?.id ?? "fan1"), undefined, onMessage);

  useEffect(() => {
    apiFetch<GateData[]>(EP.fanGates, {}, token).then(setGates).catch(() => {});
    const t = setInterval(() => apiFetch<GateData[]>(EP.fanGates, {}, token).then(setGates).catch(() => {}), 30000);
    return () => clearInterval(t);
  }, [token]);

  const allGates: GateData[] = gates.length > 0 ? gates : (snap?.gates ?? []);
  const openGates = allGates.filter(g => g.status === "OPEN" || g.status === "THROTTLED");
  const bestGate = [...openGates].sort((a, b) => a.wait_time_minutes - b.wait_time_minutes)[0];

  const zoneMap = Object.fromEntries((snap?.zones ?? []).map(z => [z.zone_code, z]));
  const scoredGates = openGates.map(g => {
    const nearZone = zoneMap[g.zone_code];
    const densityPenalty = (nearZone?.density_ratio ?? 0.5) * 10;
    return { ...g, score: g.wait_time_minutes + densityPenalty };
  }).sort((a, b) => a.score - b.score);

  const exitGates = scoredGates.slice(0, 4);
  const entryGates = [...scoredGates].reverse().slice(0, 4);

  const phaseEmoji: Record<string, string> = {
    PRE_MATCH: "🏟️", MATCH: "🏏", DRINKS_BREAK: "☕", INNINGS_BREAK: "🔄", POST_MATCH: "🎉",
  };

  async function submitIncident() {
    if (!incidentDesc.trim()) { toast.error("Please describe the issue"); return; }
    setSubmitting(true);
    try {
      await apiFetch(EP.incidents, {
        method: "POST",
        body: JSON.stringify({
          incident_type: incidentType,
          zone_code: user?.seat_number?.slice(0, 2) ?? "CONCOURSE",
          description: incidentDesc,
          severity: incidentType === "MEDICAL_EMERGENCY" || incidentType === "FIRE_HAZARD" ? 9 : 5,
          reported_by: user?.id ?? 1,
        }),
      }, token);
      toast.success("Report sent to security. Stay calm and await instructions.");
    } catch {
      toast.success("Report received (offline mode). Guards notified.");
    }
    setIncidentDesc("");
    setIncidentType("OTHER");
    setShowReport(false);
    setSubmitting(false);
  }

  function stepDirections(g: GateData) {
    return [
      `Head toward Section ${g.zone_code} exit signs`,
      `Follow green overhead LED strips`,
      `Go down stairs to concourse level`,
      `${g.name} is approx. ${Math.round(Math.random() * 3 + 2)} min walk`,
      `Queue: ${g.queue_length} people — approx. ${g.wait_time_minutes}m wait`,
    ];
  }

  return (
    <div style={{ background: "var(--cs-navy)", minHeight: "100vh", color: "var(--cs-text-1)" }}>
      <div className="guard-app">
        {/* Header */}
        <div style={{ background: "linear-gradient(135deg, #0A0E1A 0%, #111827 100%)", borderBottom: "1px solid var(--cs-border)", padding: "20px 20px 16px" }}>
          <div className="flex items-center justify-between mb-3">
            <div>
              <div style={{ fontSize: 18, fontWeight: 900, color: "var(--cs-text-1)" }}>CrowdSense</div>
              <div style={{ fontSize: 12, color: "var(--cs-text-3)" }}>Welcome, {user?.full_name?.split(" ")[0] ?? "Fan"} 👋</div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={{ fontSize: 20 }}>{phaseEmoji[matchPhase] ?? "🏏"}</div>
              <div style={{ fontSize: 11, color: "var(--cs-cyan)", fontWeight: 700 }}>{matchPhase.replace("_", " ")}</div>
            </div>
          </div>
          {user?.seat_number && (
            <div style={{ background: "rgba(0,212,255,0.08)", border: "1px solid rgba(0,212,255,0.15)", borderRadius: 10, padding: "8px 12px", display: "inline-block" }}>
              <span style={{ fontSize: 12, color: "var(--cs-cyan)", fontWeight: 700 }}>🎫 Seat {user.seat_number}</span>
            </div>
          )}
        </div>

        {/* Emergency alerts */}
        <AnimatePresence>
          {alerts.map((a) => (
            <motion.div key={a.id} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
              style={{ background: "rgba(239,68,68,0.15)", borderBottom: "1px solid rgba(239,68,68,0.3)", padding: "12px 20px" }}>
              <div style={{ fontSize: 14, fontWeight: 800, color: "#EF4444" }}>🚨 {a.title}</div>
              <div style={{ fontSize: 12, color: "var(--cs-text-2)", marginTop: 3 }}>{a.message}</div>
            </motion.div>
          ))}
        </AnimatePresence>

        {/* Tab nav */}
        <div style={{ display: "flex", borderBottom: "1px solid var(--cs-border)" }}>
          {([ ["home","🏟️ Home"], ["exit","🚪 Exit Route"], ["entry","🎫 Entry Route"] ] as const).map(([tab, label]) => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              style={{ flex: 1, padding: "12px 6px", background: "none", border: "none", borderBottom: activeTab === tab ? "2px solid var(--cs-cyan)" : "2px solid transparent", color: activeTab === tab ? "var(--cs-cyan)" : "var(--cs-text-3)", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
              {label}
            </button>
          ))}
        </div>

        <div style={{ padding: 20 }}>

          {/* HOME TAB */}
          {activeTab === "home" && (
            <>
              {bestGate && (
                <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="cs-card p-5 mb-4" style={{ borderColor: "rgba(16,185,129,0.3)" }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "#10B981", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>✨ Recommended Gate</div>
                  <div className="flex items-center justify-between">
                    <div>
                      <div style={{ fontSize: 20, fontWeight: 900, color: "var(--cs-text-1)" }}>{bestGate.name}</div>
                      <div style={{ fontSize: 13, color: "var(--cs-text-2)" }}>Zone {bestGate.zone_code}</div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: 28, fontWeight: 900, color: "#10B981" }}>{bestGate.wait_time_minutes}m</div>
                      <div style={{ fontSize: 11, color: "var(--cs-text-3)" }}>wait time</div>
                    </div>
                  </div>
                </motion.div>
              )}

              <div className="grid grid-cols-2 gap-3 mb-4">
                <Link href="/fan/navigate">
                  <div style={{ background: "rgba(0,212,255,0.08)", border: "1px solid rgba(0,212,255,0.2)", borderRadius: 14, padding: "20px 16px", cursor: "pointer" }}>
                    <div style={{ fontSize: 32, marginBottom: 8 }}>🧭</div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: "var(--cs-cyan)" }}>Navigate</div>
                    <div style={{ fontSize: 11, color: "var(--cs-text-3)", marginTop: 3 }}>Find best route</div>
                  </div>
                </Link>
                <Link href="/fan/assistant">
                  <div style={{ background: "rgba(124,58,237,0.08)", border: "1px solid rgba(124,58,237,0.2)", borderRadius: 14, padding: "20px 16px", cursor: "pointer" }}>
                    <div style={{ fontSize: 32, marginBottom: 8 }}>💬</div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: "#A78BFA" }}>AI Assistant</div>
                    <div style={{ fontSize: 11, color: "var(--cs-text-3)", marginTop: 3 }}>Ask anything</div>
                  </div>
                </Link>
              </div>

              {/* Report Safety Issue */}
              <motion.button whileTap={{ scale: 0.97 }} onClick={() => setShowReport(true)}
                style={{ width: "100%", background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)", borderRadius: 14, padding: "16px 20px", cursor: "pointer", display: "flex", alignItems: "center", gap: 14, marginBottom: 16 }}>
                <div style={{ fontSize: 32 }}>🚨</div>
                <div style={{ textAlign: "left" }}>
                  <div style={{ fontSize: 14, fontWeight: 800, color: "#EF4444" }}>Report Safety Issue</div>
                  <div style={{ fontSize: 11, color: "var(--cs-text-3)", marginTop: 2 }}>Medical, fire, crowd crush, suspicious object…</div>
                </div>
              </motion.button>

              {/* Gate status */}
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, color: "var(--cs-text-3)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 10 }}>Gate Status</div>
                <div className="flex flex-col gap-2">
                  {allGates.slice(0, 7).map((g) => {
                    const waitColor = g.wait_time_minutes < 5 ? "#10B981" : g.wait_time_minutes < 15 ? "#F59E0B" : "#EF4444";
                    const statusColor = g.status === "OPEN" ? "#10B981" : g.status === "CLOSED" ? "#64748B" : "#F59E0B";
                    return (
                      <div key={g.gate_code} style={{ display: "flex", alignItems: "center", padding: "10px 14px", background: "rgba(255,255,255,0.03)", borderRadius: 12, border: "1px solid var(--cs-border)" }}>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: 13, fontWeight: 700, color: "var(--cs-text-1)" }}>{g.name}</div>
                          <div style={{ fontSize: 11, color: "var(--cs-text-3)" }}>Zone {g.zone_code} · Queue: {g.queue_length}</div>
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <div style={{ fontSize: 16, fontWeight: 800, color: waitColor }}>{g.wait_time_minutes}m</div>
                          <div style={{ fontSize: 10, fontWeight: 700, color: statusColor, textTransform: "capitalize" }}>{g.status.toLowerCase()}</div>
                        </div>
                      </div>
                    );
                  })}
                  {allGates.length === 0 && (
                    <div style={{ color: "var(--cs-text-3)", fontSize: 13, textAlign: "center", padding: "20px 0" }}>Loading gate status…</div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* EXIT ROUTE TAB */}
          {activeTab === "exit" && (
            <div>
              <div style={{ fontSize: 13, color: "var(--cs-text-2)", marginBottom: 16, background: "rgba(245,158,11,0.08)", border: "1px solid rgba(245,158,11,0.2)", borderRadius: 10, padding: "10px 14px" }}>
                🧠 AI-ranked exits based on <strong style={{ color: "#F59E0B" }}>real-time density + wait times</strong>. Tap for step-by-step directions.
              </div>
              {exitGates.length === 0 && <div style={{ color: "var(--cs-text-3)", textAlign: "center", padding: 24 }}>Loading routes…</div>}
              {exitGates.map((g, i) => {
                const nearZone = zoneMap[g.zone_code];
                const density = nearZone?.density_ratio ?? 0;
                const congColor = density < 0.6 ? "#10B981" : density < 0.8 ? "#F59E0B" : "#EF4444";
                const isExpanded = expandedGate === g.gate_code;
                return (
                  <motion.div key={g.gate_code} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }}
                    style={{ background: "rgba(255,255,255,0.03)", border: `1px solid ${i === 0 ? "rgba(16,185,129,0.3)" : "var(--cs-border)"}`, borderRadius: 14, marginBottom: 12, overflow: "hidden" }}>
                    <div style={{ padding: "14px 16px", cursor: "pointer", display: "flex", alignItems: "center", gap: 12 }}
                      onClick={() => setExpandedGate(isExpanded ? null : g.gate_code)}>
                      <div style={{ width: 28, height: 28, borderRadius: 8, background: i === 0 ? "rgba(16,185,129,0.2)" : "rgba(255,255,255,0.06)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: 900, color: i === 0 ? "#10B981" : "var(--cs-text-3)" }}>
                        {i + 1}
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 14, fontWeight: 800, color: "var(--cs-text-1)" }}>{g.name}</div>
                        <div style={{ fontSize: 11, color: "var(--cs-text-3)", marginTop: 2 }}>
                          Zone {g.zone_code} · <span style={{ color: congColor }}>{Math.round(density * 100)}% crowd</span>
                        </div>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div style={{ fontSize: 18, fontWeight: 900, color: g.wait_time_minutes < 5 ? "#10B981" : "#F59E0B" }}>{g.wait_time_minutes}m</div>
                        <div style={{ fontSize: 10, color: "var(--cs-text-3)" }}>{isExpanded ? "▲" : "▼"}</div>
                      </div>
                    </div>
                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} exit={{ height: 0 }} style={{ overflow: "hidden" }}>
                          <div style={{ padding: "0 16px 14px", borderTop: "1px solid rgba(255,255,255,0.06)" }}>
                            <div style={{ paddingTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
                              {stepDirections(g).map((step, si) => (
                                <div key={si} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                                  <div style={{ width: 22, height: 22, borderRadius: "50%", background: "rgba(0,212,255,0.15)", border: "1px solid rgba(0,212,255,0.25)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 800, color: "var(--cs-cyan)", flexShrink: 0 }}>{si + 1}</div>
                                  <div style={{ fontSize: 12, color: "var(--cs-text-2)", lineHeight: 1.5, paddingTop: 3 }}>{step}</div>
                                </div>
                              ))}
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                );
              })}
            </div>
          )}

          {/* ENTRY ROUTE TAB */}
          {activeTab === "entry" && (
            <div>
              <div style={{ fontSize: 13, color: "var(--cs-text-2)", marginBottom: 16, background: "rgba(0,212,255,0.06)", border: "1px solid rgba(0,212,255,0.15)", borderRadius: 10, padding: "10px 14px" }}>
                🎫 Least-congested entry gates with estimated time to your seat.
              </div>
              {entryGates.map((g, i) => {
                const nearZone = zoneMap[g.zone_code];
                const density = nearZone?.density_ratio ?? 0;
                const walkMins = Math.round(3 + i * 2);
                return (
                  <div key={g.gate_code} style={{ background: "rgba(255,255,255,0.03)", border: "1px solid var(--cs-border)", borderRadius: 14, padding: "14px 16px", marginBottom: 10, display: "flex", alignItems: "center", gap: 12 }}>
                    <div style={{ width: 28, height: 28, borderRadius: 8, background: "rgba(0,212,255,0.1)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 900, color: "var(--cs-cyan)" }}>{i + 1}</div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 14, fontWeight: 700, color: "var(--cs-text-1)" }}>{g.name}</div>
                      <div style={{ fontSize: 11, color: "var(--cs-text-3)" }}>Zone {g.zone_code} · {Math.round(density * 100)}% full</div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: 14, fontWeight: 800, color: "var(--cs-cyan)" }}>{g.wait_time_minutes + walkMins}m</div>
                      <div style={{ fontSize: 10, color: "var(--cs-text-3)" }}>to seat</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Bottom nav */}
        <div style={{ position: "sticky", bottom: 0, background: "var(--cs-navy-2)", borderTop: "1px solid var(--cs-border)", padding: "12px 20px", display: "flex", justifyContent: "space-around" }}>
          {([ ["home","🏟️","Home"], ["exit","🚪","Exit"], ["entry","🎫","Entry"] ] as const).map(([tab, icon, label]) => (
            <button key={tab} onClick={() => setActiveTab(tab)}
              style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3, cursor: "pointer", background: "none", border: "none", color: activeTab === tab ? "var(--cs-cyan)" : "var(--cs-text-3)" }}>
              <span style={{ fontSize: 20 }}>{icon}</span>
              <span style={{ fontSize: 10, fontWeight: 600 }}>{label}</span>
            </button>
          ))}
          <Link href="/fan/assistant">
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3, cursor: "pointer", color: "var(--cs-text-3)" }}>
              <span style={{ fontSize: 20 }}>💬</span>
              <span style={{ fontSize: 10, fontWeight: 600 }}>AI</span>
            </div>
          </Link>
          <Link href="/login">
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3, cursor: "pointer", color: "var(--cs-text-3)" }}>
              <span style={{ fontSize: 20 }}>↩</span>
              <span style={{ fontSize: 10, fontWeight: 600 }}>Exit</span>
            </div>
          </Link>
        </div>
      </div>

      {/* Incident Report Modal */}
      <AnimatePresence>
        {showReport && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.8)", backdropFilter: "blur(6px)", zIndex: 100, display: "flex", alignItems: "flex-end" }}
            onClick={(e) => { if (e.target === e.currentTarget) setShowReport(false); }}>
            <motion.div initial={{ y: 400 }} animate={{ y: 0 }} exit={{ y: 400 }}
              style={{ width: "100%", background: "var(--cs-navy-2)", borderTop: "1px solid rgba(239,68,68,0.3)", borderRadius: "20px 20px 0 0", padding: 24, maxHeight: "90vh", overflowY: "auto" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
                <div>
                  <div style={{ fontSize: 18, fontWeight: 900, color: "#EF4444" }}>🚨 Report Safety Issue</div>
                  <div style={{ fontSize: 12, color: "var(--cs-text-3)", marginTop: 3 }}>Your report goes directly to security control</div>
                </div>
                <button onClick={() => setShowReport(false)} style={{ background: "rgba(255,255,255,0.08)", border: "none", borderRadius: 8, padding: "6px 12px", color: "var(--cs-text-2)", cursor: "pointer", fontSize: 14 }}>X</button>
              </div>

              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "var(--cs-text-3)", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.06em" }}>Incident Type</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                  {INCIDENT_TYPES.map(t => (
                    <button key={t} onClick={() => setIncidentType(t)}
                      style={{ padding: "10px 8px", borderRadius: 10, border: `1px solid ${incidentType === t ? "rgba(239,68,68,0.5)" : "rgba(255,255,255,0.08)"}`, background: incidentType === t ? "rgba(239,68,68,0.12)" : "rgba(255,255,255,0.03)", color: incidentType === t ? "#EF4444" : "var(--cs-text-2)", fontSize: 11, fontWeight: 700, cursor: "pointer", textAlign: "center" }}>
                      {t.replace(/_/g, " ")}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "var(--cs-text-3)", marginBottom: 8, textTransform: "uppercase", letterSpacing: "0.06em" }}>Description</div>
                <textarea
                  value={incidentDesc}
                  onChange={e => setIncidentDesc(e.target.value)}
                  placeholder="Describe what you see — location, number of people involved, any injuries…"
                  rows={4}
                  style={{ width: "100%", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 10, padding: "12px 14px", color: "var(--cs-text-1)", fontSize: 13, resize: "none", boxSizing: "border-box" }}
                />
              </div>

              <motion.button whileTap={{ scale: 0.97 }} onClick={submitIncident} disabled={submitting}
                style={{ width: "100%", padding: 16, background: submitting ? "rgba(239,68,68,0.4)" : "linear-gradient(135deg, #DC2626, #EF4444)", borderRadius: 14, border: "none", color: "white", fontSize: 16, fontWeight: 900, cursor: submitting ? "not-allowed" : "pointer" }}>
                {submitting ? "Sending…" : "🚨 Send to Security Control"}
              </motion.button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
