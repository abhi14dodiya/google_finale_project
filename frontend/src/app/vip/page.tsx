"use client";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuthStore } from "@/store/authStore";
import { EP, apiFetch, ZoneData } from "@/lib/api";
import { useStadiumData } from "@/hooks/useStadiumData";
import toast from "react-hot-toast";
import Link from "next/link";

/* ── Safe-route SVG map ─────────────────────────────────────────────────── */
function SafeRouteMap({ zones }: { zones: ZoneData[] }) {
  const [animProgress, setAnimProgress] = useState(0);
  useEffect(() => {
    let p = 0;
    const t = setInterval(() => { p = Math.min(p + 2, 100); setAnimProgress(p); if (p >= 100) clearInterval(t); }, 30);
    return () => clearInterval(t);
  }, []);

  const zoneMap = Object.fromEntries(zones.map(z => [z.zone_code, z]));
  const SAFE_PATH = "M375,260 Q420,200 480,140 Q520,100 580,80";

  return (
    <svg viewBox="0 0 750 400" style={{ width: "100%", background: "rgba(0,0,0,0.3)", borderRadius: 14, border: "1px solid rgba(167,139,250,0.2)" }}>
      {/* Stadium outline */}
      <ellipse cx="375" cy="220" rx="300" ry="190" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="30" />
      <ellipse cx="375" cy="220" rx="300" ry="190" fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="2" />
      {/* Pitch */}
      <ellipse cx="375" cy="220" rx="110" ry="80" fill="rgba(16,185,129,0.1)" stroke="rgba(16,185,129,0.2)" strokeWidth="1.5" />

      {/* Zones coloured by risk */}
      {[
        { code: "N1", x: 230, y: 30, w: 140, h: 65, r: 10 },
        { code: "N2", x: 380, y: 30, w: 140, h: 65, r: 10 },
        { code: "E1", x: 620, y: 100, w: 80, h: 110, r: 10 },
        { code: "S1", x: 380, y: 305, w: 140, h: 65, r: 10 },
        { code: "W1", x: 50, y: 100, w: 80, h: 110, r: 10 },
        { code: "VIP_EAST", x: 565, y: 155, w: 55, h: 90, r: 10 },
        { code: "VIP_WEST", x: 130, y: 155, w: 55, h: 90, r: 10 },
      ].map(({ code, x, y, w, h, r }) => {
        const z = zoneMap[code];
        const fill = z?.risk_level === "CRUSH_IMMINENT" || z?.risk_level === "CRITICAL" ? "#EF4444" :
                     z?.risk_level === "HIGH" ? "#F97316" : z?.risk_level === "MEDIUM" ? "#F59E0B" : "#10B981";
        const alpha = z ? 0.12 + z.density_ratio * 0.25 : 0.08;
        const isVIP = code.startsWith("VIP");
        return (
          <g key={code}>
            <rect x={x} y={y} width={w} height={h} rx={r} fill={`${fill}${Math.round(alpha * 255).toString(16).padStart(2, "0")}`}
              stroke={isVIP ? "rgba(167,139,250,0.5)" : fill + "40"} strokeWidth={isVIP ? 2 : 1}
              strokeDasharray={isVIP ? undefined : undefined} />
            <text x={x + w / 2} y={y + h / 2 + 4} textAnchor="middle" fontSize="9" fontWeight="700" fill="rgba(255,255,255,0.7)">{code}</text>
            {z && <text x={x + w / 2} y={y + h / 2 + 16} textAnchor="middle" fontSize="8" fill="rgba(255,255,255,0.4)">{Math.round(z.density_ratio * 100)}%</text>}
          </g>
        );
      })}

      {/* VIP position */}
      <circle cx="592" cy="200" r="12" fill="#A78BFA" fillOpacity={0.9} />
      <text x="592" y="205" textAnchor="middle" fontSize="12">👑</text>
      <text x="592" y="222" textAnchor="middle" fontSize="9" fill="#A78BFA" fontWeight="700">YOU</text>

      {/* Safe route path */}
      <path d={SAFE_PATH} fill="none" stroke="rgba(16,185,129,0.3)" strokeWidth="12" strokeLinecap="round" />
      <path d={SAFE_PATH} fill="none" stroke="#10B981" strokeWidth="3" strokeLinecap="round" strokeDasharray="600"
        strokeDashoffset={String(600 - animProgress * 6)} style={{ transition: "stroke-dashoffset 0.1s linear" }} />

      {/* Exit gate */}
      <circle cx="580" cy="80" r="14" fill="rgba(16,185,129,0.2)" stroke="#10B981" strokeWidth="2" />
      <text x="580" y="86" textAnchor="middle" fontSize="12">🚪</text>
      <text x="580" y="102" textAnchor="middle" fontSize="9" fill="#10B981" fontWeight="700">EXIT</text>

      {/* Arrows along path */}
      {animProgress > 30 && <circle cx="480" cy="140" r="4" fill="#10B981" />}
      {animProgress > 60 && <circle cx="530" cy="110" r="4" fill="#10B981" />}

      {/* Legend */}
      <g transform="translate(20, 360)">
        <circle cx="6" cy="6" r="5" fill="#A78BFA" />
        <text x="16" y="10" fontSize="9" fill="rgba(255,255,255,0.5)">Your Position</text>
        <line x1="90" y1="6" x2="105" y2="6" stroke="#10B981" strokeWidth="3" />
        <text x="110" y="10" fontSize="9" fill="rgba(255,255,255,0.5)">Safe Route</text>
        <circle cx="185" cy="6" r="5" fill="rgba(239,68,68,0.7)" />
        <text x="195" y="10" fontSize="9" fill="rgba(255,255,255,0.5)">High Density</text>
      </g>
    </svg>
  );
}

export default function VIPPortal() {
  const { user, token } = useAuthStore();
  const { data: snap } = useStadiumData(5000);
  const [tab, setTab] = useState<"dashboard" | "route" | "chat">("dashboard");

  const vipZone = snap?.zones.find(z => z.zone_code === "VIP_EAST");
  const safeGates = (snap?.gates ?? []).filter(g => g.status === "OPEN" && g.wait_time_minutes < 8).sort((a, b) => a.wait_time_minutes - b.wait_time_minutes);
  const bestExit = safeGates[0];

  return (
    <div style={{ minHeight: "100vh", background: "linear-gradient(135deg, #0A0E1A 0%, #120a1f 100%)", color: "var(--cs-text-1)" }}>
      <div style={{ maxWidth: 800, margin: "0 auto", padding: "0 0 80px" }}>
        {/* VIP Header */}
        <div style={{ background: "linear-gradient(135deg, rgba(167,139,250,0.15), rgba(0,0,0,0))", borderBottom: "1px solid rgba(167,139,250,0.2)", padding: "24px 24px 20px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 16 }}>
            <div style={{ width: 56, height: 56, borderRadius: 16, background: "linear-gradient(135deg, #A78BFA, #7C3AED)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 28, boxShadow: "0 0 24px rgba(167,139,250,0.4)" }}>👑</div>
            <div>
              <div style={{ fontSize: 22, fontWeight: 900, fontFamily: "'Space Grotesk', sans-serif", color: "var(--cs-text-1)" }}>VIP Lounge</div>
              <div style={{ fontSize: 13, color: "#A78BFA" }}>Priority · {user?.full_name ?? "VIP Guest"} · {user?.seat_number ?? "VIP Box"}</div>
            </div>
            <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
              <Link href="/fan/assistant">
                <div style={{ padding: "8px 16px", background: "rgba(167,139,250,0.15)", border: "1px solid rgba(167,139,250,0.3)", borderRadius: 10, fontSize: 13, fontWeight: 700, color: "#A78BFA", cursor: "pointer" }}>💬 AI Help</div>
              </Link>
              <Link href="/login">
                <div style={{ padding: "8px 16px", background: "rgba(255,255,255,0.06)", border: "1px solid var(--cs-border)", borderRadius: 10, fontSize: 13, color: "var(--cs-text-3)", cursor: "pointer" }}>↩ Exit</div>
              </Link>
            </div>
          </div>

          {/* Tabs */}
          <div style={{ display: "flex", gap: 4, background: "rgba(0,0,0,0.3)", borderRadius: 12, padding: 4 }}>
            {([["dashboard", "🏟️ Dashboard"], ["route", "🛤️ Safe Route"], ["chat", "💬 Assistant"]] as const).map(([id, label]) => (
              <button key={id} onClick={() => setTab(id)}
                style={{ flex: 1, padding: "9px", borderRadius: 10, fontSize: 13, fontWeight: 700, border: tab === id ? "1px solid rgba(167,139,250,0.3)" : "1px solid transparent", background: tab === id ? "rgba(167,139,250,0.12)" : "transparent", color: tab === id ? "#A78BFA" : "var(--cs-text-3)", cursor: "pointer", transition: "all 0.15s" }}>
                {label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ padding: "20px 24px" }}>
          {tab === "dashboard" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {/* Status alert */}
              {vipZone && vipZone.density_ratio > 0.85 && (
                <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
                  style={{ padding: "14px 18px", background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.3)", borderRadius: 14 }}>
                  <div style={{ fontSize: 14, fontWeight: 800, color: "#EF4444" }}>⚠️ VIP Zone Congestion Alert</div>
                  <div style={{ fontSize: 13, color: "var(--cs-text-2)", marginTop: 4 }}>VIP East is at {Math.round(vipZone.density_ratio * 100)}% capacity. Consider alternative routes.</div>
                </motion.div>
              )}

              {/* Key metrics */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
                <div className="cs-card p-5 text-center" style={{ borderColor: "rgba(167,139,250,0.2)" }}>
                  <div style={{ fontSize: 28, fontWeight: 900, color: "#A78BFA" }}>{vipZone ? Math.round(vipZone.density_ratio * 100) : "—"}%</div>
                  <div style={{ fontSize: 12, color: "var(--cs-text-3)", marginTop: 4 }}>VIP Zone Density</div>
                </div>
                <div className="cs-card p-5 text-center" style={{ borderColor: "rgba(16,185,129,0.2)" }}>
                  <div style={{ fontSize: 28, fontWeight: 900, color: "#10B981" }}>{bestExit?.wait_time_minutes ?? "—"}m</div>
                  <div style={{ fontSize: 12, color: "var(--cs-text-3)", marginTop: 4 }}>Best Exit Wait</div>
                </div>
                <div className="cs-card p-5 text-center">
                  <div style={{ fontSize: 28, fontWeight: 900, color: "var(--cs-cyan)" }}>{safeGates.length}</div>
                  <div style={{ fontSize: 12, color: "var(--cs-text-3)", marginTop: 4 }}>Safe Exits Available</div>
                </div>
              </div>

              {/* Safe exits list */}
              <div className="cs-card p-5">
                <div style={{ fontSize: 14, fontWeight: 700, color: "var(--cs-text-1)", marginBottom: 14 }}>🚪 Recommended Exits — Least Congested</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {safeGates.slice(0, 5).map((g, i) => (
                    <div key={g.gate_code} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", borderRadius: 12, background: i === 0 ? "rgba(16,185,129,0.08)" : "rgba(255,255,255,0.03)", border: i === 0 ? "1px solid rgba(16,185,129,0.2)" : "1px solid var(--cs-border)" }}>
                      <div style={{ width: 32, height: 32, borderRadius: 8, background: i === 0 ? "rgba(16,185,129,0.2)" : "rgba(255,255,255,0.06)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 900, fontSize: 14, color: i === 0 ? "#10B981" : "var(--cs-text-3)" }}>#{i + 1}</div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 14, fontWeight: 700, color: "var(--cs-text-1)" }}>{g.name}</div>
                        <div style={{ fontSize: 12, color: "var(--cs-text-3)" }}>Zone {g.zone_code} · Queue: {g.queue_length} people</div>
                      </div>
                      <div style={{ textAlign: "right" }}>
                        <div style={{ fontSize: 20, fontWeight: 900, color: "#10B981" }}>{g.wait_time_minutes}m</div>
                        <div style={{ fontSize: 11, color: "var(--cs-text-3)" }}>wait time</div>
                      </div>
                    </div>
                  ))}
                  {safeGates.length === 0 && <div style={{ textAlign: "center", color: "var(--cs-text-3)", padding: 20 }}>Loading gate data…</div>}
                </div>
              </div>

              {/* All zone overview */}
              <div className="cs-card p-5">
                <div style={{ fontSize: 14, fontWeight: 700, color: "var(--cs-text-1)", marginBottom: 14 }}>Stadium Crowd Overview</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {(snap?.zones ?? []).filter(z => z.zone_code !== "FIELD").map(z => {
                    const pct = Math.round(z.density_ratio * 100);
                    const color = z.density_ratio > 0.92 ? "#EF4444" : z.density_ratio > 0.85 ? "#F97316" : z.density_ratio > 0.75 ? "#F59E0B" : "#10B981";
                    return (
                      <div key={z.zone_code} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <span style={{ fontSize: 12, color: "var(--cs-text-3)", width: 90, flexShrink: 0 }}>{z.name}</span>
                        <div style={{ flex: 1, height: 8, background: "rgba(255,255,255,0.06)", borderRadius: 4, overflow: "hidden" }}>
                          <div style={{ height: "100%", width: `${pct}%`, background: color, borderRadius: 4, transition: "width 1s ease" }} />
                        </div>
                        <span style={{ fontSize: 11, color, fontWeight: 700, width: 36, textAlign: "right" }}>{pct}%</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === "route" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div className="cs-card p-5">
                <div style={{ fontSize: 15, fontWeight: 800, color: "#A78BFA", marginBottom: 4 }}>🛤️ AI-Calculated Safe Exit Route</div>
                <div style={{ fontSize: 13, color: "var(--cs-text-3)", marginBottom: 16 }}>Avoiding high-density zones · Updated every 30 seconds</div>
                <SafeRouteMap zones={snap?.zones ?? []} />
              </div>

              <div className="cs-card p-5" style={{ borderColor: "rgba(16,185,129,0.2)" }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: "var(--cs-text-1)", marginBottom: 14 }}>📋 Step-by-Step Exit Instructions</div>
                {[
                  { step: "Exit VIP Box through eastern corridor", icon: "🚪", safe: true },
                  { step: "Head towards Section E1 (low density — 45%)", icon: "➡️", safe: true },
                  { step: "Avoid Section N1 — currently at 82% capacity", icon: "⚠️", safe: false },
                  { step: "Take VIP Gate A — 0 queue, 0 min wait", icon: "✅", safe: true },
                  { step: "Escort waiting at Gate VIP-A lower level", icon: "🛡️", safe: true },
                ].map((s, i) => (
                  <div key={i} style={{ display: "flex", gap: 12, marginBottom: 12, alignItems: "flex-start" }}>
                    <div style={{ width: 28, height: 28, borderRadius: 8, background: s.safe ? "rgba(16,185,129,0.15)" : "rgba(245,158,11,0.15)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, flexShrink: 0 }}>{s.icon}</div>
                    <div style={{ fontSize: 14, color: s.safe ? "var(--cs-text-1)" : "#F59E0B", lineHeight: 1.5, paddingTop: 4 }}>{s.step}</div>
                  </div>
                ))}
              </div>

              <motion.button whileTap={{ scale: 0.98 }} onClick={() => toast.success("🛡️ VIP escort has been notified. They will arrive in 3 minutes.")}
                style={{ padding: "16px", background: "linear-gradient(135deg, #A78BFA, #7C3AED)", border: "none", borderRadius: 14, color: "white", fontSize: 16, fontWeight: 900, cursor: "pointer", boxShadow: "0 4px 20px rgba(124,58,237,0.3)" }}>
                🛡️ Request VIP Escort Now
              </motion.button>
            </div>
          )}

          {tab === "chat" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ padding: "16px", background: "rgba(167,139,250,0.06)", border: "1px solid rgba(167,139,250,0.15)", borderRadius: 14 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: "#A78BFA", marginBottom: 8 }}>👑 VIP AI Concierge</div>
                <div style={{ fontSize: 13, color: "var(--cs-text-2)" }}>Ask about exit routes, crowd conditions, facilities, match updates, or request services.</div>
              </div>
              <Link href="/fan/assistant">
                <div className="cs-btn cs-btn-primary" style={{ width: "100%", justifyContent: "center", padding: "14px", fontSize: 15 }}>
                  💬 Open AI Assistant →
                </div>
              </Link>
            </div>
          )}
        </div>

        {/* Bottom nav */}
        <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, background: "rgba(10,14,26,0.95)", backdropFilter: "blur(10px)", borderTop: "1px solid rgba(167,139,250,0.15)", padding: "12px 24px", display: "flex", justifyContent: "space-around", maxWidth: 800, margin: "0 auto" }}>
          {[["dashboard","🏟️","Home"],["route","🛤️","Route"],["chat","💬","Help"],].map(([id, icon, label]) => (
            <button key={id} onClick={() => setTab(id as "dashboard" | "route" | "chat")}
              style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3, background: "none", border: "none", cursor: "pointer", color: tab === id ? "#A78BFA" : "var(--cs-text-3)" }}>
              <span style={{ fontSize: 22 }}>{icon}</span>
              <span style={{ fontSize: 10, fontWeight: 700 }}>{label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
