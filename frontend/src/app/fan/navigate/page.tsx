"use client";
import { useState } from "react";
import { useAuthStore } from "@/store/authStore";
import { EP, apiFetch } from "@/lib/api";
import { motion } from "framer-motion";
import toast from "react-hot-toast";
import Link from "next/link";

interface NavigationResult {
  recommended_gate: string;
  wait_time_minutes: number;
  instructions: string[];
  alternate_gate?: string;
}

export default function FanNavigate() {
  const { user, token } = useAuthStore();
  const [section, setSection] = useState(user?.seat_number?.split("-")[0] ?? "");
  const [seat, setSeat] = useState(user?.seat_number ?? "");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<NavigationResult | null>(null);

  async function navigate() {
    setLoading(true);
    try {
      const data = await apiFetch<NavigationResult>(EP.fanNavigate, {
        method: "POST",
        body: JSON.stringify({ section, seat_number: seat, user_id: user?.id }),
      }, token);
      setResult(data);
    } catch {
      // Demo fallback
      setResult({
        recommended_gate: "Gate G3",
        wait_time_minutes: 4,
        instructions: ["Head to North entrance", "Turn left at concourse", "Gate G3 is 200m ahead", "Show your ticket at scanner"],
        alternate_gate: "Gate G4",
      });
    } finally { setLoading(false); }
  }

  return (
    <div style={{ background: "var(--cs-navy)", minHeight: "100vh", color: "var(--cs-text-1)" }}>
      <div className="guard-app">
        {/* Header */}
        <div style={{ background: "var(--cs-navy-2)", borderBottom: "1px solid var(--cs-border)", padding: "16px 20px", display: "flex", alignItems: "center", gap: 12 }}>
          <Link href="/fan"><span style={{ color: "var(--cs-text-3)", fontSize: 22, cursor: "pointer" }}>←</span></Link>
          <div>
            <div style={{ fontSize: 16, fontWeight: 800 }}>Find My Seat</div>
            <div style={{ fontSize: 12, color: "var(--cs-text-3)" }}>AI-powered navigation with live queue data</div>
          </div>
        </div>

        <div style={{ padding: 20 }}>
          {!result ? (
            <div className="flex flex-col gap-4">
              <div style={{ textAlign: "center", padding: "20px 0" }}>
                <div style={{ fontSize: 48, marginBottom: 8 }}>🧭</div>
                <div style={{ fontSize: 16, fontWeight: 700, color: "var(--cs-text-1)" }}>Where&apos;s your seat?</div>
                <div style={{ fontSize: 13, color: "var(--cs-text-3)", marginTop: 4 }}>We&apos;ll find the fastest route with least crowds</div>
              </div>

              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: "var(--cs-text-2)", display: "block", marginBottom: 6 }}>Section</label>
                <input className="cs-input" placeholder="e.g. N1, E2, VIP-EAST" value={section} onChange={(e) => setSection(e.target.value)} style={{ textTransform: "uppercase" }} />
              </div>
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: "var(--cs-text-2)", display: "block", marginBottom: 6 }}>Seat Number</label>
                <input className="cs-input" placeholder="e.g. N1-Row5-Seat12" value={seat} onChange={(e) => setSeat(e.target.value)} />
              </div>

              <motion.button
                whileTap={{ scale: 0.98 }}
                onClick={navigate}
                disabled={loading || !section}
                style={{ padding: "16px", background: loading ? "rgba(0,212,255,0.3)" : "var(--cs-cyan)", border: "none", borderRadius: 14, color: "#000", fontSize: 16, fontWeight: 900, cursor: loading ? "wait" : "pointer" }}
              >
                {loading ? "🤖 Finding route…" : "🧭 Navigate Now"}
              </motion.button>
            </div>
          ) : (
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-4">
              {/* Main gate card */}
              <div style={{ background: "linear-gradient(135deg, rgba(16,185,129,0.15), rgba(0,212,255,0.08))", border: "1px solid rgba(16,185,129,0.3)", borderRadius: 16, padding: "20px" }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#10B981", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>✨ Your Gate</div>
                <div style={{ fontSize: 32, fontWeight: 900, color: "var(--cs-text-1)", marginBottom: 4 }}>{result.recommended_gate}</div>
                <div style={{ fontSize: 20, fontWeight: 800, color: "#10B981" }}>{result.wait_time_minutes} min wait</div>
              </div>

              {/* Step-by-step */}
              <div className="cs-card p-5">
                <div style={{ fontSize: 13, fontWeight: 700, color: "var(--cs-text-1)", marginBottom: 12 }}>Step-by-Step Route</div>
                <div className="flex flex-col gap-3">
                  {result.instructions.map((step, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
                      <div style={{ width: 24, height: 24, borderRadius: "50%", background: "var(--cs-cyan)", color: "#000", fontSize: 12, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 1 }}>
                        {i + 1}
                      </div>
                      <div style={{ fontSize: 14, color: "var(--cs-text-1)", lineHeight: 1.5 }}>{step}</div>
                    </div>
                  ))}
                </div>
              </div>

              {result.alternate_gate && (
                <div style={{ padding: "12px 16px", background: "rgba(255,255,255,0.04)", border: "1px solid var(--cs-border)", borderRadius: 12 }}>
                  <div style={{ fontSize: 12, color: "var(--cs-text-3)" }}>Alternative: <span style={{ color: "var(--cs-text-2)", fontWeight: 700 }}>{result.alternate_gate}</span></div>
                </div>
              )}

              <button onClick={() => setResult(null)} style={{ padding: "12px", background: "rgba(255,255,255,0.06)", border: "1px solid var(--cs-border)", borderRadius: 12, color: "var(--cs-text-1)", fontSize: 14, fontWeight: 700, cursor: "pointer" }}>
                Search Again
              </button>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
}
