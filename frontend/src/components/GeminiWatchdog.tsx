"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { StadiumSnapshot, ZoneData, EP } from "@/lib/api";
import { useAuthStore } from "@/store/authStore";
import toast from "react-hot-toast";

interface WatchdogAlert {
  id: string;
  ts: string;
  severity: "info" | "warning" | "critical" | "emergency";
  zone?: string;
  title: string;
  message: string;
  autoBroadcast: boolean;
  dismissed: boolean;
}

const SEV_COLOR = { info: "#00D4FF", warning: "#F59E0B", critical: "#EF4444", emergency: "#DC2626" };
const SEV_ICON  = { info: "ℹ️", warning: "⚠️", critical: "🚨", emergency: "🆘" };

function analyzeLocally(snap: StadiumSnapshot): WatchdogAlert[] {
  const alerts: WatchdogAlert[] = [];
  const now = new Date().toLocaleTimeString();

  snap.zones.forEach((z: ZoneData) => {
    if (z.density_ratio >= 0.95) {
      alerts.push({
        id: `crush-${z.zone_code}-${Date.now()}`, ts: now, severity: "emergency",
        zone: z.zone_code, autoBroadcast: true, dismissed: false,
        title: `🆘 CRUSH RISK — ${z.zone_code}`,
        message: `${z.name} is at ${Math.round(z.density_ratio * 100)}% capacity (${z.current_occupancy.toLocaleString()} people). Immediate evacuation required.`,
      });
    } else if (z.density_ratio >= 0.90) {
      alerts.push({
        id: `critical-${z.zone_code}-${Date.now()}`, ts: now, severity: "critical",
        zone: z.zone_code, autoBroadcast: false, dismissed: false,
        title: `🚨 Critical Density — ${z.zone_code}`,
        message: `${z.name} at ${Math.round(z.density_ratio * 100)}%. Recommend diverting crowd to adjacent low-density zones.`,
      });
    } else if (z.density_ratio >= 0.85) {
      alerts.push({
        id: `high-${z.zone_code}-${Date.now()}`, ts: now, severity: "warning",
        zone: z.zone_code, autoBroadcast: false, dismissed: false,
        title: `⚠️ High Density — ${z.zone_code}`,
        message: `${z.name} reaching ${Math.round(z.density_ratio * 100)}% occupancy. Monitor closely.`,
      });
    }
  });

  if ((snap.active_incidents ?? 0) > 2) {
    alerts.push({
      id: `incidents-${Date.now()}`, ts: now, severity: "critical",
      autoBroadcast: false, dismissed: false,
      title: "🚨 Multiple Active Incidents",
      message: `${snap.active_incidents} simultaneous incidents detected. Deploy additional security personnel.`,
    });
  }

  return alerts;
}

interface Props {
  snap: StadiumSnapshot | null;
  onBroadcast?: (msg: string) => void;
}

export function GeminiWatchdog({ snap, onBroadcast }: Props) {
  const { token } = useAuthStore();
  const [alerts, setAlerts] = useState<WatchdogAlert[]>([]);
  const [geminiStatus, setGeminiStatus] = useState<"idle" | "thinking" | "ready">("idle");
  const [geminiReport, setGeminiReport] = useState<string>("");
  const [expanded, setExpanded] = useState(true);
  const [lastAnalysis, setLastAnalysis] = useState<string>("Not yet run");
  const prevCritical = useRef<Set<string>>(new Set());

  // Broadcast via backend
  const broadcast = useCallback(async (msg: string, severity = "EMERGENCY") => {
    try {
      await fetch(`${EP.alerts}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ title: "🤖 AI Watchdog Alert", message: msg, severity, target: "ALL" }),
      });
      toast(`📢 Auto-broadcast sent: ${msg.slice(0, 60)}…`);
    } catch {
      toast(`📢 [Demo] Broadcast: ${msg.slice(0, 60)}…`);
    }
    onBroadcast?.(msg);
  }, [token, onBroadcast]);

  // Call Gemini via backend for intelligent report
  const callGemini = useCallback(async (snap: StadiumSnapshot) => {
    setGeminiStatus("thinking");
    const critical = snap.zones.filter(z => z.density_ratio >= 0.85);
    const context = `Stadium crowd situation at ${new Date().toLocaleTimeString()}:
- Total fill: ${snap.fill_pct.toFixed(1)}% (${snap.total_occupancy.toLocaleString()} people)
- Critical zones: ${critical.map(z => `${z.zone_code} at ${Math.round(z.density_ratio * 100)}%`).join(", ") || "None"}
- Active incidents: ${snap.active_incidents}
- Match phase: ${snap.match_phase}

As a stadium safety AI, give a 2-sentence operational briefing and ONE specific action recommendation for the admin. Be direct and urgent if needed.`;
    try {
      const res = await fetch(EP.fanChat, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ message: context, context: "admin_watchdog" }),
      });
      if (res.ok) {
        const data = await res.json();
        setGeminiReport(data.response ?? data.message ?? "Analysis complete.");
      } else throw new Error("Backend unavailable");
    } catch {
      // Offline fallback: generate report locally
      const urgency = snap.fill_pct >= 90 ? "CRITICAL" : snap.fill_pct >= 75 ? "HIGH" : "NORMAL";
      const worstZone = snap.zones.reduce((a, b) => a.density_ratio > b.density_ratio ? a : b, snap.zones[0]);
      setGeminiReport(
        urgency === "CRITICAL"
          ? `⚠️ ALERT: Stadium at ${snap.fill_pct.toFixed(1)}% — ${worstZone?.name} is the hotspot at ${Math.round((worstZone?.density_ratio ?? 0) * 100)}%. Immediate action required: open emergency gates and redirect crowd flow from ${snap.critical_zones?.join(", ") || worstZone?.zone_code}.`
          : urgency === "HIGH"
          ? `Stadium fill at ${snap.fill_pct.toFixed(1)}%. ${worstZone?.name} showing elevated density (${Math.round((worstZone?.density_ratio ?? 0) * 100)}%). Recommend proactive gate management and crowd announcements before situation escalates.`
          : `Stadium operating normally at ${snap.fill_pct.toFixed(1)}% capacity. All zones within safe parameters. Continue monitoring — next check in 30 seconds.`
      );
    }
    setGeminiStatus("ready");
    setLastAnalysis(new Date().toLocaleTimeString());
  }, [token]);

  // Run analysis every 30 seconds
  useEffect(() => {
    if (!snap) return;
    const newAlerts = analyzeLocally(snap);
    
    // Only add new alerts (de-dup by zone+severity)
    setAlerts(prev => {
      const existingKeys = new Set(prev.filter(a => !a.dismissed).map(a => `${a.zone}-${a.severity}`));
      const fresh = newAlerts.filter(a => !existingKeys.has(`${a.zone}-${a.severity}`));
      
      // Auto-broadcast emergency ones
      fresh.filter(a => a.autoBroadcast && a.severity === "emergency").forEach(a => {
        const key = `${a.zone}-emergency`;
        if (!prevCritical.current.has(key)) {
          prevCritical.current.add(key);
          broadcast(a.message, "EMERGENCY");
        }
      });

      return fresh.length > 0 ? [...fresh, ...prev].slice(0, 20) : prev;
    });

    callGemini(snap);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap?.timestamp]);

  const activeAlerts = alerts.filter(a => !a.dismissed);
  const hasEmergency = activeAlerts.some(a => a.severity === "emergency" || a.severity === "critical");

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      style={{ borderRadius: 16, border: `1px solid ${hasEmergency ? "rgba(239,68,68,0.4)" : "rgba(167,139,250,0.25)"}`, background: hasEmergency ? "rgba(239,68,68,0.04)" : "rgba(167,139,250,0.04)", overflow: "hidden" }}>

      {/* Header */}
      <div onClick={() => setExpanded(e => !e)} style={{ display: "flex", alignItems: "center", gap: 10, padding: "14px 18px", cursor: "pointer", background: hasEmergency ? "rgba(239,68,68,0.08)" : "rgba(167,139,250,0.06)" }}>
        <div style={{ width: 36, height: 36, borderRadius: 10, background: hasEmergency ? "rgba(239,68,68,0.2)" : "rgba(167,139,250,0.15)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>
          {geminiStatus === "thinking" ? "⏳" : hasEmergency ? "🚨" : "🤖"}
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 14, fontWeight: 800, color: hasEmergency ? "#EF4444" : "#A78BFA" }}>
            Gemini AI Watchdog {geminiStatus === "thinking" && <span style={{ fontSize: 11, fontWeight: 400, color: "var(--cs-text-3)" }}>  analysing…</span>}
          </div>
          <div style={{ fontSize: 11, color: "var(--cs-text-3)" }}>Auto-monitors all zones · Last check: {lastAnalysis}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {activeAlerts.length > 0 && (
            <div style={{ padding: "3px 10px", background: hasEmergency ? "rgba(239,68,68,0.2)" : "rgba(245,158,11,0.2)", borderRadius: 20, fontSize: 11, fontWeight: 800, color: hasEmergency ? "#EF4444" : "#F59E0B" }}>
              {activeAlerts.length} alert{activeAlerts.length !== 1 ? "s" : ""}
            </div>
          )}
          <div style={{ width: 8, height: 8, borderRadius: "50%", background: geminiStatus === "thinking" ? "#F59E0B" : "#10B981", boxShadow: `0 0 8px ${geminiStatus === "thinking" ? "#F59E0B" : "#10B981"}` }} />
          <span style={{ fontSize: 12, color: "var(--cs-text-3)" }}>{expanded ? "▲" : "▼"}</span>
        </div>
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            style={{ padding: "0 18px 16px", display: "flex", flexDirection: "column", gap: 12 }}>

            {/* Gemini report */}
            {geminiReport && (
              <div style={{ marginTop: 12, padding: "12px 14px", background: "rgba(167,139,250,0.06)", border: "1px solid rgba(167,139,250,0.15)", borderRadius: 12 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: "#A78BFA", marginBottom: 6 }}>🔮 GEMINI 2.5 FLASH — Situational Analysis</div>
                <div style={{ fontSize: 13, color: "var(--cs-text-2)", lineHeight: 1.6 }}>{geminiReport}</div>
              </div>
            )}

            {/* Active alerts */}
            {activeAlerts.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: "var(--cs-text-3)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Active Alerts</div>
                {activeAlerts.slice(0, 5).map(alert => (
                  <motion.div key={alert.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }}
                    style={{ padding: "10px 14px", borderRadius: 10, background: `rgba(${SEV_COLOR[alert.severity] === "#DC2626" ? "220,38,38" : alert.severity === "critical" ? "239,68,68" : alert.severity === "warning" ? "245,158,11" : "0,212,255"},0.08)`, border: `1px solid ${SEV_COLOR[alert.severity]}30`, display: "flex", gap: 10, alignItems: "flex-start" }}>
                    <span style={{ fontSize: 16, flexShrink: 0, marginTop: 1 }}>{SEV_ICON[alert.severity]}</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: SEV_COLOR[alert.severity] }}>{alert.title}</div>
                      <div style={{ fontSize: 12, color: "var(--cs-text-3)", marginTop: 3, lineHeight: 1.5 }}>{alert.message}</div>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 4, flexShrink: 0 }}>
                      <button onClick={() => broadcast(alert.message, alert.severity === "emergency" ? "EMERGENCY" : "WARNING")}
                        style={{ padding: "4px 10px", background: `${SEV_COLOR[alert.severity]}20`, border: `1px solid ${SEV_COLOR[alert.severity]}40`, borderRadius: 6, fontSize: 10, fontWeight: 700, color: SEV_COLOR[alert.severity], cursor: "pointer", whiteSpace: "nowrap" }}>
                        📢 Broadcast
                      </button>
                      <button onClick={() => setAlerts(a => a.map(x => x.id === alert.id ? { ...x, dismissed: true } : x))}
                        style={{ padding: "4px 10px", background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 6, fontSize: 10, color: "var(--cs-text-3)", cursor: "pointer" }}>
                        ✕ Dismiss
                      </button>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}

            {activeAlerts.length === 0 && (
              <div style={{ textAlign: "center", padding: "12px 0", color: "#10B981", fontSize: 13, fontWeight: 700 }}>
                ✅ All zones within safe parameters
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
