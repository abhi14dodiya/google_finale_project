"use client";
import { useState, useCallback } from "react";
import { useWebSocket } from "@/hooks/useWebSocket";
import { useAuthStore } from "@/store/authStore";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";

interface GuardAlert { id: string; title: string; message: string; severity: string; ts: string; zone?: string; }

const SEV_STYLE: Record<string, { bg: string; border: string; color: string; icon: string }> = {
  EMERGENCY: { bg: "rgba(239,68,68,0.12)", border: "rgba(239,68,68,0.3)", color: "#EF4444", icon: "🚨" },
  CRITICAL:  { bg: "rgba(249,115,22,0.1)", border: "rgba(249,115,22,0.3)", color: "#F97316", icon: "⚠️" },
  HIGH:      { bg: "rgba(245,158,11,0.1)", border: "rgba(245,158,11,0.2)", color: "#F59E0B", icon: "🔶" },
  WARNING:   { bg: "rgba(245,158,11,0.08)",border: "rgba(245,158,11,0.15)",color: "#F59E0B", icon: "⚡" },
  INFO:      { bg: "rgba(255,255,255,0.04)",border: "rgba(255,255,255,0.08)", color: "var(--cs-text-2)", icon: "ℹ️" },
};

export default function GuardAlerts() {
  const { user } = useAuthStore();
  const [alerts, setAlerts] = useState<GuardAlert[]>([
    { id: "1", title: "Zone N1 Density High", message: "North 1 zone has reached 82% density. Monitor crowd flow.", severity: "HIGH", ts: "2 min ago", zone: "N1" },
    { id: "2", title: "Gate G7 Throttled", message: "AI reduced G7 throughput due to queue buildup.", severity: "INFO", ts: "5 min ago" },
  ]);

  const onMessage = useCallback((msg: { type: string; [k: string]: unknown }) => {
    if (msg.type === "alert") {
      const a = msg as { title?: string; message?: string; severity?: string; target_zone?: string };
      setAlerts(prev => [{
        id: Date.now().toString(),
        title: a.title ?? "Alert",
        message: a.message ?? "",
        severity: a.severity ?? "INFO",
        ts: "just now",
        zone: a.target_zone,
      }, ...prev.slice(0, 49)]);
    }
  }, []);

  useWebSocket("guard", String(user?.id ?? "guard1"), user?.assigned_zone, onMessage);

  const [filter, setFilter] = useState<string>("ALL");
  const filtered = filter === "ALL" ? alerts : alerts.filter(a => a.severity === filter);

  return (
    <div style={{ background: "var(--cs-navy)", minHeight: "100vh", color: "var(--cs-text-1)" }}>
      <div className="guard-app">
        {/* Header */}
        <div style={{ background: "var(--cs-navy-2)", borderBottom: "1px solid var(--cs-border)", padding: "16px 20px", display: "flex", alignItems: "center", gap: 12 }}>
          <Link href="/guard"><span style={{ color: "var(--cs-text-3)", fontSize: 22 }}>←</span></Link>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 16, fontWeight: 800 }}>Alerts</div>
            <div style={{ fontSize: 12, color: "var(--cs-text-3)" }}>{alerts.length} total · Live updates</div>
          </div>
          {alerts.some(a => a.severity === "EMERGENCY") && (
            <div style={{ padding: "4px 12px", background: "rgba(239,68,68,0.2)", border: "1px solid rgba(239,68,68,0.4)", borderRadius: 999, fontSize: 12, fontWeight: 800, color: "#EF4444" }}>🚨 EMERGENCY</div>
          )}
        </div>

        {/* Filter */}
        <div style={{ padding: "12px 20px", display: "flex", gap: 8, overflowX: "auto", borderBottom: "1px solid var(--cs-border)" }}>
          {["ALL", "EMERGENCY", "CRITICAL", "HIGH", "INFO"].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              style={{
                padding: "5px 12px", borderRadius: 999, fontSize: 12, fontWeight: 700, cursor: "pointer",
                background: filter === f ? "rgba(0,212,255,0.15)" : "rgba(255,255,255,0.04)",
                border: filter === f ? "1px solid rgba(0,212,255,0.3)" : "1px solid rgba(255,255,255,0.08)",
                color: filter === f ? "var(--cs-cyan)" : "var(--cs-text-3)",
                whiteSpace: "nowrap",
              }}
            >
              {f}
            </button>
          ))}
        </div>

        {/* Alert list */}
        <div style={{ padding: "16px 20px", display: "flex", flexDirection: "column", gap: 10 }}>
          <AnimatePresence initial={false}>
            {filtered.map((a) => {
              const s = SEV_STYLE[a.severity] ?? SEV_STYLE.INFO;
              return (
                <motion.div
                  key={a.id}
                  initial={{ x: -20, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  exit={{ opacity: 0 }}
                  style={{ padding: "14px 16px", borderRadius: 14, background: s.bg, border: `1px solid ${s.border}` }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
                    <span style={{ fontSize: 18 }}>{s.icon}</span>
                    <span style={{ fontSize: 14, fontWeight: 800, color: s.color, flex: 1 }}>{a.title}</span>
                    <span style={{ fontSize: 11, color: "var(--cs-text-3)" }}>{a.ts}</span>
                  </div>
                  <div style={{ fontSize: 13, color: "var(--cs-text-2)", lineHeight: 1.5 }}>{a.message}</div>
                  {a.zone && <div style={{ fontSize: 11, color: s.color, marginTop: 6, fontWeight: 700 }}>Zone: {a.zone}</div>}
                </motion.div>
              );
            })}
          </AnimatePresence>
          {filtered.length === 0 && (
            <div style={{ textAlign: "center", color: "var(--cs-text-3)", padding: "40px 0" }}>
              <div style={{ fontSize: 36, marginBottom: 10 }}>✅</div>
              No {filter !== "ALL" ? filter.toLowerCase() : ""} alerts
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
