"use client";
import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useWebSocket } from "@/hooks/useWebSocket";
import { useStadiumData } from "@/hooks/useStadiumData";
import { useAuthStore } from "@/store/authStore";
import { EP, apiFetch, ZoneData } from "@/lib/api";
import { RiskBadge, DensityBar } from "@/components/ui/RiskBadge";
import toast from "react-hot-toast";
import Link from "next/link";

interface GuardAlert { id: string; title: string; message: string; severity: string; ts: string; zone?: string; }

export default function GuardDashboard() {
  const { user, token } = useAuthStore();
  const { data: snap } = useStadiumData(5000);
  const [alerts, setAlerts] = useState<GuardAlert[]>([]);
  const [myZone, setMyZone] = useState<ZoneData | null>(null);
  const [gpsActive, setGpsActive] = useState(false);

  // Crowd-flow slider
  const [crowdFlow, setCrowdFlow] = useState(120);
  const [flowReporting, setFlowReporting] = useState(false);
  const [lastFlowReport, setLastFlowReport] = useState<string | null>(null);

  const onMessage = useCallback((msg: { type: string; [k: string]: unknown }) => {
    if (msg.type === "alert") {
      const a = msg as { title?: string; message?: string; severity?: string; target_zone?: string };
      const alert: GuardAlert = { id: Date.now().toString(), title: a.title ?? "Alert", message: a.message ?? "", severity: a.severity ?? "INFO", ts: new Date().toLocaleTimeString(), zone: a.target_zone };
      setAlerts(prev => [alert, ...prev.slice(0, 19)]);
      if ((a.severity === "CRITICAL" || a.severity === "EMERGENCY") && "vibrate" in navigator) navigator.vibrate([200, 100, 200, 100, 500]);
    }
    if (msg.type === "crowd_update") {
      const u = msg as { zones?: ZoneData[] };
      if (u.zones && user?.assigned_zone) {
        const zone = u.zones.find(z => z.zone_code === user.assigned_zone);
        if (zone) setMyZone(zone);
      }
    }
    if (msg.type === "ai_alert") {
      const a = msg as { zone?: string; message?: string };
      const isMyZone = !a.zone || a.zone === user?.assigned_zone;
      if (isMyZone) {
        toast(`AI Watchdog: ${a.message ?? "Density anomaly detected"}`, { icon: "🚨", duration: 8000 });
        if ("vibrate" in navigator) navigator.vibrate([300, 100, 300]);
      }
    }
  }, [user]);

  useWebSocket("guard", String(user?.id ?? "guard1"), user?.assigned_zone, onMessage);

  useEffect(() => {
    if (snap && user?.assigned_zone) {
      const z = snap.zones.find(z => z.zone_code === user.assigned_zone);
      if (z) setMyZone(z);
    }
  }, [snap, user]);

  useEffect(() => {
    if (!gpsActive || !navigator.geolocation) return;
    const id = navigator.geolocation.watchPosition(async (pos) => {
      try {
        await apiFetch(EP.guardLocation, {
          method: "POST",
          body: JSON.stringify({ user_id: user?.id, lat: pos.coords.latitude, lng: pos.coords.longitude }),
        }, token);
      } catch { /* silent */ }
    }, undefined, { enableHighAccuracy: true });
    return () => navigator.geolocation.clearWatch(id);
  }, [gpsActive, user, token]);

  useEffect(() => {
    if (!myZone) return;
    if (myZone.density_ratio >= 0.90) {
      toast(`Zone ${myZone.name} is ${Math.round(myZone.density_ratio * 100)}% — request backup!`, { icon: "⚠️", duration: 10000 });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myZone?.risk_level, myZone?.zone_code]);

  const dangerAlerts = alerts.filter(a => a.severity === "EMERGENCY" || a.severity === "CRITICAL");

  const flowColor = crowdFlow > 400 ? "#DC2626" : crowdFlow > 300 ? "#EF4444" : crowdFlow > 200 ? "#F59E0B" : crowdFlow > 100 ? "#84CC16" : "#10B981";
  const flowLabel = crowdFlow > 400 ? "CRITICAL" : crowdFlow > 300 ? "HIGH FLOW" : crowdFlow > 200 ? "MODERATE" : crowdFlow > 100 ? "NORMAL" : "LOW";

  async function reportCrowdFlow() {
    setFlowReporting(true);
    const isHigh = crowdFlow > 300;
    try {
      await apiFetch(EP.incidents, {
        method: "POST",
        body: JSON.stringify({
          incident_type: "CROWD_FLOW_REPORT",
          zone_code: user?.assigned_zone ?? "CONCOURSE",
          description: `Guard ${user?.badge_number ?? user?.full_name} reporting crowd flow: ${crowdFlow} people/min`,
          severity: isHigh ? 7 : 3,
          reported_by: user?.id ?? 1,
        }),
      }, token);
    } catch { /* offline */ }
    const ts = new Date().toLocaleTimeString();
    setLastFlowReport(`${crowdFlow} ppl/min at ${ts}`);
    if (isHigh) {
      toast(`HIGH FLOW: ${crowdFlow} ppl/min sent to command`, { icon: "⚠️", duration: 8000 });
      if ("vibrate" in navigator) navigator.vibrate([200, 100, 200]);
    } else {
      toast.success(`Flow report sent: ${crowdFlow} ppl/min`);
    }
    setFlowReporting(false);
  }

  return (
    <div style={{ background: "var(--cs-navy)", minHeight: "100vh", color: "var(--cs-text-1)" }}>
      <div className="guard-app">
        {/* Header */}
        <div style={{ background: "var(--cs-navy-2)", borderBottom: "1px solid var(--cs-border)", padding: "16px 20px" }}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div style={{ width: 38, height: 38, borderRadius: 10, background: "rgba(245,158,11,0.2)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>🛡️</div>
              <div>
                <div style={{ fontSize: 15, fontWeight: 800, color: "var(--cs-text-1)" }}>{user?.full_name ?? "Guard"}</div>
                <div style={{ fontSize: 12, color: "var(--cs-text-3)" }}>Zone: {user?.assigned_zone ?? "Unassigned"} · Badge: {user?.badge_number ?? "—"}</div>
              </div>
            </div>
            <button
              onClick={() => setGpsActive(g => !g)}
              style={{ padding: "6px 12px", borderRadius: 8, background: gpsActive ? "rgba(16,185,129,0.2)" : "rgba(255,255,255,0.06)", border: `1px solid ${gpsActive ? "rgba(16,185,129,0.3)" : "rgba(255,255,255,0.1)"}`, color: gpsActive ? "#10B981" : "var(--cs-text-3)", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
            >
              📍 {gpsActive ? "GPS On" : "GPS Off"}
            </button>
          </div>
        </div>

        {/* EMERGENCY banner */}
        <AnimatePresence>
          {dangerAlerts.length > 0 && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
              style={{ background: "rgba(239,68,68,0.15)", borderBottom: "1px solid rgba(239,68,68,0.3)", padding: "12px 20px" }}>
              <div style={{ fontSize: 13, fontWeight: 800, color: "#EF4444" }}>🚨 {dangerAlerts[0].title}</div>
              <div style={{ fontSize: 12, color: "var(--cs-text-2)", marginTop: 3 }}>{dangerAlerts[0].message}</div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* My Zone */}
        <div style={{ padding: "20px 20px 0" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--cs-text-3)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 10 }}>My Zone</div>
          {myZone ? (
            <div className="cs-card p-4">
              <div className="flex items-center justify-between mb-3">
                <div style={{ fontSize: 16, fontWeight: 800 }}>{myZone.name}</div>
                <RiskBadge level={myZone.risk_level} />
              </div>
              <DensityBar ratio={myZone.density_ratio} />
              <div className="flex gap-3 mt-3">
                <div style={{ flex: 1, background: "rgba(255,255,255,0.04)", borderRadius: 8, padding: "8px", textAlign: "center" }}>
                  <div style={{ fontSize: 18, fontWeight: 800, color: "var(--cs-cyan)" }}>{myZone.current_occupancy.toLocaleString()}</div>
                  <div style={{ fontSize: 10, color: "var(--cs-text-3)" }}>People</div>
                </div>
                <div style={{ flex: 1, background: "rgba(255,255,255,0.04)", borderRadius: 8, padding: "8px", textAlign: "center" }}>
                  <div style={{ fontSize: 18, fontWeight: 800, color: "var(--cs-text-1)" }}>{Math.round(myZone.density_ratio * 100)}%</div>
                  <div style={{ fontSize: 10, color: "var(--cs-text-3)" }}>Density</div>
                </div>
                <div style={{ flex: 1, background: "rgba(255,255,255,0.04)", borderRadius: 8, padding: "8px", textAlign: "center" }}>
                  <div style={{ fontSize: 18, fontWeight: 800, color: myZone.is_locked ? "#EF4444" : "#10B981" }}>{myZone.is_locked ? "🔒" : "✅"}</div>
                  <div style={{ fontSize: 10, color: "var(--cs-text-3)" }}>Status</div>
                </div>
              </div>
            </div>
          ) : (
            <div className="cs-card p-6 text-center" style={{ color: "var(--cs-text-3)", fontSize: 13 }}>No zone data — connecting…</div>
          )}
        </div>

        {/* Crowd-Flow Slider */}
        <div style={{ padding: "16px 20px 0" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--cs-text-3)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 10 }}>🚶 Crowd Flow Monitor</div>
          <div className="cs-card p-4">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
              <div>
                <div style={{ fontSize: 22, fontWeight: 900, color: flowColor }}>{crowdFlow}</div>
                <div style={{ fontSize: 11, color: "var(--cs-text-3)" }}>people / min</div>
              </div>
              <div style={{ padding: "4px 10px", borderRadius: 20, background: `${flowColor}22`, border: `1px solid ${flowColor}44`, fontSize: 11, fontWeight: 800, color: flowColor }}>
                {flowLabel}
              </div>
            </div>
            <input
              type="range" min={0} max={500} step={5}
              value={crowdFlow}
              onChange={e => setCrowdFlow(Number(e.target.value))}
              style={{ width: "100%", accentColor: flowColor, marginBottom: 12, cursor: "pointer" }}
            />
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--cs-text-3)", marginBottom: 12 }}>
              <span>0</span><span>Low</span><span>Normal</span><span>High</span><span>500</span>
            </div>
            {lastFlowReport && (
              <div style={{ fontSize: 11, color: "#10B981", marginBottom: 10 }}>✅ Last: {lastFlowReport}</div>
            )}
            <motion.button whileTap={{ scale: 0.97 }} onClick={reportCrowdFlow} disabled={flowReporting}
              style={{ width: "100%", padding: "11px", background: flowReporting ? "rgba(245,158,11,0.3)" : `linear-gradient(135deg, ${flowColor}cc, ${flowColor})`, borderRadius: 10, border: "none", color: "white", fontSize: 13, fontWeight: 800, cursor: flowReporting ? "not-allowed" : "pointer" }}>
              {flowReporting ? "Sending…" : `📡 Report ${crowdFlow} ppl/min to Command`}
            </motion.button>
            {crowdFlow > 300 && (
              <div style={{ marginTop: 8, fontSize: 11, color: "#EF4444", fontWeight: 700, textAlign: "center" }}>
                ⚠️ Above threshold — admin + guards auto-notified
              </div>
            )}
          </div>
        </div>

        {/* Quick actions */}
        <div style={{ padding: "16px 20px 0" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--cs-text-3)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 10 }}>Quick Actions</div>
          <div className="grid grid-cols-2 gap-3">
            <Link href="/guard/report">
              <div style={{ background: "rgba(245,158,11,0.1)", border: "1px solid rgba(245,158,11,0.2)", borderRadius: 14, padding: "16px", textAlign: "center", cursor: "pointer" }}>
                <div style={{ fontSize: 28, marginBottom: 6 }}>📋</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: "#F59E0B" }}>Report Incident</div>
              </div>
            </Link>
            <Link href="/guard/alerts">
              <div style={{ background: "rgba(0,212,255,0.08)", border: "1px solid rgba(0,212,255,0.2)", borderRadius: 14, padding: "16px", textAlign: "center", cursor: "pointer", position: "relative" }}>
                <div style={{ fontSize: 28, marginBottom: 6 }}>🔔</div>
                <div style={{ fontSize: 13, fontWeight: 700, color: "var(--cs-cyan)" }}>Alerts</div>
                {alerts.length > 0 && (
                  <div style={{ position: "absolute", top: 8, right: 8, background: "#EF4444", borderRadius: "50%", width: 20, height: 20, fontSize: 11, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    {alerts.length > 9 ? "9+" : alerts.length}
                  </div>
                )}
              </div>
            </Link>
          </div>
        </div>

        {/* Panic button */}
        <div style={{ padding: "20px" }}>
          <motion.button whileTap={{ scale: 0.95 }}
            onClick={async () => {
              try {
                await apiFetch(EP.incidents, { method: "POST", body: JSON.stringify({ incident_type: "SECURITY_THREAT", zone_code: user?.assigned_zone ?? "CONCOURSE", description: `Guard ${user?.badge_number} triggered panic alert`, severity: 9, reported_by: user?.id ?? 1 }) }, token);
                if ("vibrate" in navigator) navigator.vibrate([500, 100, 500]);
                toast("Panic alert sent! Command notified.", { icon: "🚨", duration: 6000 });
              } catch { toast.error("Alert failed — check connection"); }
            }}
            style={{ width: "100%", padding: "18px", background: "linear-gradient(135deg, #DC2626, #EF4444)", borderRadius: 16, border: "none", color: "white", fontSize: 18, fontWeight: 900, cursor: "pointer", boxShadow: "0 0 24px rgba(239,68,68,0.4)", letterSpacing: "0.04em" }}>
            🚨 EMERGENCY PANIC BUTTON
          </motion.button>
          <div style={{ textAlign: "center", fontSize: 11, color: "var(--cs-text-3)", marginTop: 8 }}>Use in emergency only</div>
        </div>

        {/* Recent alerts */}
        <div style={{ padding: "0 20px 24px" }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: "var(--cs-text-3)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 10 }}>Recent Alerts</div>
          <div className="flex flex-col gap-2" style={{ maxHeight: 240, overflowY: "auto" }}>
            {alerts.length === 0 && <div style={{ color: "var(--cs-text-3)", fontSize: 13, textAlign: "center", padding: "20px 0" }}>No alerts yet</div>}
            {alerts.slice(0, 5).map((a) => (
              <motion.div key={a.id} initial={{ x: -16, opacity: 0 }} animate={{ x: 0, opacity: 1 }} style={{
                padding: "10px 14px", borderRadius: 12,
                background: a.severity === "EMERGENCY" || a.severity === "CRITICAL" ? "rgba(239,68,68,0.1)" : "rgba(255,255,255,0.04)",
                border: `1px solid ${a.severity === "EMERGENCY" || a.severity === "CRITICAL" ? "rgba(239,68,68,0.2)" : "rgba(255,255,255,0.07)"}`,
              }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: "var(--cs-text-1)" }}>{a.title}</div>
                <div style={{ fontSize: 12, color: "var(--cs-text-2)", marginTop: 2 }}>{a.message}</div>
                <div style={{ fontSize: 11, color: "var(--cs-text-3)", marginTop: 4 }}>{a.ts}{a.zone ? ` · Zone ${a.zone}` : ""}</div>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Bottom nav */}
        <div style={{ position: "sticky", bottom: 0, background: "var(--cs-navy-2)", borderTop: "1px solid var(--cs-border)", padding: "12px 20px", display: "flex", justifyContent: "space-around" }}>
          {[
            { href: "/guard", icon: "🛡️", label: "Home" },
            { href: "/guard/alerts", icon: "🔔", label: "Alerts" },
            { href: "/guard/report", icon: "📋", label: "Report" },
            { href: "/login", icon: "↩", label: "Exit" },
          ].map((item) => (
            <Link key={item.href} href={item.href}>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3, cursor: "pointer", color: "var(--cs-text-3)" }}>
                <span style={{ fontSize: 20 }}>{item.icon}</span>
                <span style={{ fontSize: 10, fontWeight: 600 }}>{item.label}</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
