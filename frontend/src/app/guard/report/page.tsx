"use client";
import { useState } from "react";
import { useAuthStore } from "@/store/authStore";
import { EP, apiFetch } from "@/lib/api";
import { motion } from "framer-motion";
import toast from "react-hot-toast";
import Link from "next/link";

const INCIDENT_TYPES = ["CROWD_SURGE","MEDICAL","SECURITY_THREAT","STAMPEDE","BLAST","FIRE","VIP_BREACH","TECHNICAL","WEATHER","OTHER"];
const ZONES = ["N1","N2","E1","E2","S1","S2","W1","W2","VIP_EAST","VIP_WEST","CONCOURSE","FIELD"];

export default function GuardReport() {
  const { user, token } = useAuthStore();
  const [form, setForm] = useState({ incident_type: "CROWD_SURGE", zone_code: user?.assigned_zone ?? "N1", description: "", severity: 5 });
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [result, setResult] = useState<{ ai_analysis?: string; ai_recommended_action?: string } | null>(null);

  async function submit() {
    if (!form.description.trim()) { toast.error("Please describe the incident"); return; }
    setLoading(true);
    try {
      const data = await apiFetch<{ ai_analysis?: string; ai_recommended_action?: string }>(
        EP.incidents, { method: "POST", body: JSON.stringify({ ...form, reported_by: user?.id ?? 1 }) }, token
      );
      setResult(data);
      setSubmitted(true);
      if ("vibrate" in navigator) navigator.vibrate(100);
    } catch { toast.error("Failed to report incident"); }
    finally { setLoading(false); }
  }

  return (
    <div style={{ background: "var(--cs-navy)", minHeight: "100vh", color: "var(--cs-text-1)" }}>
      <div className="guard-app">
        {/* Header */}
        <div style={{ background: "var(--cs-navy-2)", borderBottom: "1px solid var(--cs-border)", padding: "16px 20px", display: "flex", alignItems: "center", gap: 12 }}>
          <Link href="/guard"><span style={{ color: "var(--cs-text-3)", fontSize: 22, cursor: "pointer" }}>←</span></Link>
          <div>
            <div style={{ fontSize: 16, fontWeight: 800 }}>Report Incident</div>
            <div style={{ fontSize: 12, color: "var(--cs-text-3)" }}>AI will classify and recommend action</div>
          </div>
        </div>

        <div style={{ padding: 20 }}>
          {!submitted ? (
            <div className="flex flex-col gap-4">
              {/* Type */}
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: "var(--cs-text-2)", display: "block", marginBottom: 8 }}>Incident Type</label>
                <div className="grid grid-cols-2 gap-2">
                  {INCIDENT_TYPES.map((t) => (
                    <motion.button
                      key={t}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => setForm(f => ({ ...f, incident_type: t }))}
                      style={{
                        padding: "10px 12px",
                        borderRadius: 10,
                        border: form.incident_type === t ? "1px solid rgba(245,158,11,0.5)" : "1px solid var(--cs-border)",
                        background: form.incident_type === t ? "rgba(245,158,11,0.1)" : "rgba(255,255,255,0.03)",
                        color: form.incident_type === t ? "#F59E0B" : "var(--cs-text-2)",
                        fontWeight: form.incident_type === t ? 700 : 500,
                        fontSize: 12,
                        cursor: "pointer",
                        textAlign: "left",
                      }}
                    >
                      {t.replace(/_/g, " ")}
                    </motion.button>
                  ))}
                </div>
              </div>

              {/* Zone */}
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: "var(--cs-text-2)", display: "block", marginBottom: 6 }}>Zone</label>
                <select className="cs-input" value={form.zone_code} onChange={(e) => setForm(f => ({ ...f, zone_code: e.target.value }))}>
                  {ZONES.map(z => <option key={z}>{z}</option>)}
                </select>
              </div>

              {/* Severity */}
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: "var(--cs-text-2)", display: "block", marginBottom: 6 }}>
                  Severity: <span style={{ color: form.severity >= 8 ? "#EF4444" : form.severity >= 5 ? "#F97316" : "#F59E0B" }}>{form.severity}/10</span>
                </label>
                <input type="range" min={1} max={10} value={form.severity} onChange={(e) => setForm(f => ({ ...f, severity: +e.target.value }))} style={{ width: "100%", accentColor: "#F59E0B" }} />
              </div>

              {/* Description */}
              <div>
                <label style={{ fontSize: 12, fontWeight: 700, color: "var(--cs-text-2)", display: "block", marginBottom: 6 }}>Description</label>
                <textarea
                  className="cs-input"
                  rows={4}
                  placeholder="Describe what you're observing…"
                  value={form.description}
                  onChange={(e) => setForm(f => ({ ...f, description: e.target.value }))}
                />
              </div>

              <motion.button
                whileTap={{ scale: 0.98 }}
                onClick={submit}
                disabled={loading}
                style={{
                  padding: "16px",
                  background: loading ? "rgba(245,158,11,0.4)" : "linear-gradient(135deg, #F59E0B, #F97316)",
                  border: "none",
                  borderRadius: 14,
                  color: "#000",
                  fontSize: 16,
                  fontWeight: 900,
                  cursor: loading ? "not-allowed" : "pointer",
                }}
              >
                {loading ? "🤖 AI Classifying…" : "📤 Submit Report"}
              </motion.button>
            </div>
          ) : (
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col gap-4">
              <div style={{ textAlign: "center", padding: "20px 0" }}>
                <div style={{ fontSize: 48, marginBottom: 12 }}>✅</div>
                <div style={{ fontSize: 18, fontWeight: 800, color: "var(--cs-text-1)" }}>Incident Reported</div>
                <div style={{ fontSize: 13, color: "var(--cs-text-3)", marginTop: 6 }}>Command centre notified · AI analysis below</div>
              </div>

              {result?.ai_analysis && (
                <div className="cs-card p-5">
                  <div style={{ fontSize: 12, fontWeight: 700, color: "var(--cs-cyan)", marginBottom: 8, textTransform: "uppercase" }}>AI Analysis</div>
                  <div style={{ fontSize: 13, color: "var(--cs-text-2)", lineHeight: 1.6 }}>{result.ai_analysis}</div>
                </div>
              )}
              {result?.ai_recommended_action && (
                <div style={{ background: "rgba(245,158,11,0.08)", border: "1px solid rgba(245,158,11,0.2)", borderRadius: 14, padding: "16px" }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#F59E0B", marginBottom: 8, textTransform: "uppercase" }}>Your Action</div>
                  <div style={{ fontSize: 14, color: "var(--cs-text-1)", lineHeight: 1.6, fontWeight: 600 }}>{result.ai_recommended_action}</div>
                </div>
              )}

              <button
                onClick={() => { setSubmitted(false); setResult(null); setForm({ incident_type: "CROWD_SURGE", zone_code: user?.assigned_zone ?? "N1", description: "", severity: 5 }); }}
                style={{ padding: "14px", background: "rgba(255,255,255,0.06)", border: "1px solid var(--cs-border)", borderRadius: 12, color: "var(--cs-text-1)", fontSize: 14, fontWeight: 700, cursor: "pointer" }}
              >
                Report Another
              </button>
              <Link href="/guard">
                <div style={{ textAlign: "center", fontSize: 14, color: "var(--cs-cyan)", cursor: "pointer", padding: "8px 0" }}>← Back to Dashboard</div>
              </Link>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
}
