"use client";
import { AppShell } from "@/components/AppShell";
import { useState, useEffect } from "react";
import { EP, apiFetch, Incident } from "@/lib/api";
import { useAuthStore } from "@/store/authStore";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { motion, AnimatePresence } from "framer-motion";
import toast from "react-hot-toast";

const INCIDENT_TYPES = ["CROWD_SURGE","MEDICAL","SECURITY_THREAT","STAMPEDE","BLAST","FIRE","VIP_BREACH","TECHNICAL","WEATHER","OTHER"];
const ZONES = ["N1","N2","E1","E2","S1","S2","W1","W2","VIP_EAST","VIP_WEST","CONCOURSE"];

function severityColor(s: number) { return s >= 8 ? "#EF4444" : s >= 5 ? "#F97316" : s >= 3 ? "#F59E0B" : "#10B981"; }

export default function AdminIncidents() {
  const { token, user } = useAuthStore();
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ incident_type: "CROWD_SURGE", zone_code: "N1", description: "", severity: 5 });
  const [selected, setSelected] = useState<Incident | null>(null);

  async function load() {
    try { const data = await apiFetch<Incident[]>(EP.incidents, {}, token); setIncidents(data); }
    catch { setIncidents([]); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, [token]);

  async function createIncident() {
    try {
      const data = await apiFetch<Incident>(EP.incidents, {
        method: "POST",
        body: JSON.stringify({ ...form, reported_by: user?.id ?? 1 }),
      }, token);
      setIncidents((i) => [data, ...i]);
      setShowForm(false);
      toast.success("Incident reported & classified by AI");
    } catch (e) { toast.error(String(e)); }
  }

  return (
    <AppShell>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 900, color: "var(--cs-text-1)" }}>Incident Management</h1>
          <p style={{ fontSize: 14, color: "var(--cs-text-3)" }}>AI-classified incidents with response recommendations</p>
        </div>
        <button className="cs-btn cs-btn-primary" onClick={() => setShowForm(true)}>+ Report Incident</button>
      </div>

      {/* Create form */}
      <AnimatePresence>
        {showForm && (
          <motion.div initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} className="cs-card p-6 mb-6">
            <div style={{ fontSize: 15, fontWeight: 700, color: "var(--cs-text-1)", marginBottom: 16 }}>Report New Incident</div>
            <div className="grid grid-cols-3 gap-4 mb-4">
              <div>
                <label style={{ fontSize: 12, color: "var(--cs-text-2)", display: "block", marginBottom: 6 }}>Type</label>
                <select className="cs-input" value={form.incident_type} onChange={(e) => setForm(f => ({ ...f, incident_type: e.target.value }))}>
                  {INCIDENT_TYPES.map(t => <option key={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12, color: "var(--cs-text-2)", display: "block", marginBottom: 6 }}>Zone</label>
                <select className="cs-input" value={form.zone_code} onChange={(e) => setForm(f => ({ ...f, zone_code: e.target.value }))}>
                  {ZONES.map(z => <option key={z}>{z}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 12, color: "var(--cs-text-2)", display: "block", marginBottom: 6 }}>Severity (1–10)</label>
                <input type="number" min={1} max={10} className="cs-input" value={form.severity} onChange={(e) => setForm(f => ({ ...f, severity: +e.target.value }))} />
              </div>
            </div>
            <div className="mb-4">
              <label style={{ fontSize: 12, color: "var(--cs-text-2)", display: "block", marginBottom: 6 }}>Description</label>
              <textarea className="cs-input" rows={3} placeholder="Describe what's happening…" value={form.description} onChange={(e) => setForm(f => ({ ...f, description: e.target.value }))} />
            </div>
            <div className="flex gap-3">
              <button className="cs-btn cs-btn-primary" onClick={createIncident}>🤖 Report & AI Classify</button>
              <button className="cs-btn cs-btn-ghost" onClick={() => setShowForm(false)}>Cancel</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* List */}
      <div className="flex flex-col gap-3">
        {loading && <div style={{ color: "var(--cs-text-3)", padding: 32, textAlign: "center" }}>Loading incidents…</div>}
        {!loading && incidents.length === 0 && (
          <div className="cs-card p-10 text-center">
            <div style={{ fontSize: 40, marginBottom: 12 }}>✅</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: "var(--cs-text-1)" }}>No active incidents</div>
            <div style={{ fontSize: 13, color: "var(--cs-text-3)", marginTop: 6 }}>All systems normal</div>
          </div>
        )}
        {incidents.map((inc) => (
          <motion.div
            key={inc.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="cs-card p-5 cursor-pointer"
            onClick={() => setSelected(selected?.id === inc.id ? null : inc)}
            style={{ borderColor: inc.severity >= 8 ? "rgba(239,68,68,0.3)" : "var(--cs-border)" }}
          >
            <div className="flex items-center gap-4">
              <div style={{ width: 40, height: 40, borderRadius: 10, background: `${severityColor(inc.severity)}20`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18, flexShrink: 0 }}>
                {inc.incident_type === "MEDICAL" ? "🏥" : inc.incident_type === "BLAST" ? "💥" : inc.incident_type === "STAMPEDE" ? "🚨" : "⚠️"}
              </div>
              <div style={{ flex: 1 }}>
                <div className="flex items-center gap-2">
                  <span style={{ fontSize: 14, fontWeight: 700, color: "var(--cs-text-1)" }}>{inc.incident_type.replace("_", " ")}</span>
                  <span style={{ fontSize: 12, padding: "2px 8px", borderRadius: 999, background: `${severityColor(inc.severity)}20`, color: severityColor(inc.severity), fontWeight: 700 }}>
                    S{inc.severity}
                  </span>
                  <span style={{ fontSize: 12, color: "var(--cs-text-3)" }}>{inc.zone_code}</span>
                </div>
                <div style={{ fontSize: 13, color: "var(--cs-text-2)", marginTop: 2 }}>{inc.description || "—"}</div>
              </div>
              <div style={{ fontSize: 11, color: "var(--cs-text-3)", textAlign: "right" }}>
                <div>{inc.status}</div>
                <div>{new Date(inc.created_at).toLocaleTimeString()}</div>
              </div>
            </div>

            <AnimatePresence>
              {selected?.id === inc.id && (inc.ai_analysis || inc.ai_recommended_action) && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: "hidden" }}>
                  <div style={{ marginTop: 16, borderTop: "1px solid var(--cs-border)", paddingTop: 16 }}>
                    {inc.ai_analysis && (
                      <div style={{ marginBottom: 12 }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: "var(--cs-cyan)", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.06em" }}>AI Analysis</div>
                        <div style={{ fontSize: 13, color: "var(--cs-text-2)", lineHeight: 1.6 }}>{inc.ai_analysis}</div>
                      </div>
                    )}
                    {inc.ai_recommended_action && (
                      <div style={{ background: "rgba(0,212,255,0.06)", borderRadius: 10, padding: "10px 14px", border: "1px solid rgba(0,212,255,0.15)" }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: "var(--cs-cyan)", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.06em" }}>Recommended Action</div>
                        <div style={{ fontSize: 13, color: "var(--cs-text-1)", lineHeight: 1.6 }}>{inc.ai_recommended_action}</div>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        ))}
      </div>
    </AppShell>
  );
}
