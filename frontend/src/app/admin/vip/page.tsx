"use client";
import { AppShell } from "@/components/AppShell";
import { useState, useEffect } from "react";
import { EP, apiFetch } from "@/lib/api";
import { useAuthStore } from "@/store/authStore";
import { motion } from "framer-motion";
import toast from "react-hot-toast";

interface VIPTransfer {
  id: number;
  vip_name: string;
  vip_level: string;
  from_location: string;
  to_location: string;
  status: string;
  escort_count: number;
  ai_plan?: string;
  created_at: string;
}

const VIP_LEVELS = ["HEAD_OF_STATE","MINISTER","CELEBRITY","CORPORATE"];

export default function AdminVIP() {
  const { token } = useAuthStore();
  const [transfers, setTransfers] = useState<VIPTransfer[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ vip_name: "", vip_level: "CELEBRITY", from_location: "VIP_ENTRANCE", to_location: "VIP_BOX", escort_count: 2 });

  async function load() {
    try { const data = await apiFetch<VIPTransfer[]>(EP.vip, {}, token); setTransfers(data); }
    catch { setTransfers([]); }
  }
  useEffect(() => { load(); }, [token]);

  async function create() {
    if (!form.vip_name) { toast.error("VIP name required"); return; }
    try {
      const data = await apiFetch<VIPTransfer>(EP.vip, { method: "POST", body: JSON.stringify(form) }, token);
      setTransfers(t => [data, ...t]);
      setShowForm(false);
      toast.success("VIP transfer planned by AI");
    } catch (e) { toast.error(String(e)); }
  }

  const statusColor: Record<string, string> = { SCHEDULED: "#F59E0B", ACTIVE: "#00D4FF", COMPLETED: "#10B981", CANCELLED: "#64748B", EMERGENCY_HOLD: "#EF4444" };

  return (
    <AppShell>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 900, color: "var(--cs-text-1)" }}>VIP Management</h1>
          <p style={{ fontSize: 14, color: "var(--cs-text-3)" }}>AI-planned secure transfers with corridor locking</p>
        </div>
        <button className="cs-btn cs-btn-primary" onClick={() => setShowForm(true)}>👑 Plan Transfer</button>
      </div>

      {showForm && (
        <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} className="cs-card p-6 mb-6">
          <div style={{ fontSize: 15, fontWeight: 700, color: "var(--cs-text-1)", marginBottom: 16 }}>New VIP Transfer</div>
          <div className="grid grid-cols-2 gap-4 mb-4">
            <div>
              <label style={{ fontSize: 12, color: "var(--cs-text-2)", display: "block", marginBottom: 6 }}>VIP Name</label>
              <input className="cs-input" placeholder="Name or codename" value={form.vip_name} onChange={e => setForm(f => ({ ...f, vip_name: e.target.value }))} />
            </div>
            <div>
              <label style={{ fontSize: 12, color: "var(--cs-text-2)", display: "block", marginBottom: 6 }}>Level</label>
              <select className="cs-input" value={form.vip_level} onChange={e => setForm(f => ({ ...f, vip_level: e.target.value }))}>
                {VIP_LEVELS.map(l => <option key={l}>{l}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 12, color: "var(--cs-text-2)", display: "block", marginBottom: 6 }}>From</label>
              <input className="cs-input" placeholder="e.g. VIP_ENTRANCE" value={form.from_location} onChange={e => setForm(f => ({ ...f, from_location: e.target.value }))} />
            </div>
            <div>
              <label style={{ fontSize: 12, color: "var(--cs-text-2)", display: "block", marginBottom: 6 }}>To</label>
              <input className="cs-input" placeholder="e.g. VIP_BOX" value={form.to_location} onChange={e => setForm(f => ({ ...f, to_location: e.target.value }))} />
            </div>
          </div>
          <div className="flex gap-3">
            <button className="cs-btn cs-btn-primary" onClick={create}>👑 Plan with AI</button>
            <button className="cs-btn cs-btn-ghost" onClick={() => setShowForm(false)}>Cancel</button>
          </div>
        </motion.div>
      )}

      <div className="flex flex-col gap-3">
        {transfers.length === 0 && !showForm && (
          <div className="cs-card p-10 text-center">
            <div style={{ fontSize: 40, marginBottom: 12 }}>👑</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: "var(--cs-text-1)" }}>No VIP transfers</div>
            <div style={{ fontSize: 13, color: "var(--cs-text-3)", marginTop: 6 }}>Plan a secure VIP corridor transfer</div>
          </div>
        )}
        {transfers.map((t) => (
          <div key={t.id} className="cs-card p-5">
            <div className="flex items-center gap-4">
              <div style={{ width: 44, height: 44, borderRadius: 12, background: "rgba(167,139,250,0.15)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, flexShrink: 0 }}>👑</div>
              <div style={{ flex: 1 }}>
                <div className="flex items-center gap-2">
                  <span style={{ fontSize: 15, fontWeight: 800, color: "var(--cs-text-1)" }}>{t.vip_name}</span>
                  <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 999, background: "rgba(167,139,250,0.15)", color: "#A78BFA", fontWeight: 700 }}>{t.vip_level}</span>
                </div>
                <div style={{ fontSize: 13, color: "var(--cs-text-2)", marginTop: 2 }}>{t.from_location} → {t.to_location}</div>
              </div>
              <span style={{ fontSize: 12, fontWeight: 800, color: statusColor[t.status] ?? "#64748B", textTransform: "uppercase" }}>{t.status}</span>
            </div>
            {t.ai_plan && (
              <div style={{ marginTop: 14, padding: "12px 14px", background: "rgba(167,139,250,0.06)", border: "1px solid rgba(167,139,250,0.15)", borderRadius: 10, fontSize: 12, color: "var(--cs-text-2)", lineHeight: 1.6 }}>
                <span style={{ color: "#A78BFA", fontWeight: 700 }}>AI Plan: </span>{t.ai_plan}
              </div>
            )}
            <div className="flex gap-2 mt-3">
              <button className="cs-btn cs-btn-primary" style={{ fontSize: 12, padding: "7px 14px" }} onClick={async () => { await apiFetch(EP.vipActivate(t.id), { method: "POST" }, token); toast.success("VIP transfer activated"); load(); }}>▶ Activate</button>
              <button className="cs-btn cs-btn-ghost" style={{ fontSize: 12, padding: "7px 14px" }} onClick={async () => { await apiFetch(EP.vipComplete(t.id), { method: "POST" }, token); toast.success("Transfer complete"); load(); }}>✅ Complete</button>
            </div>
          </div>
        ))}
      </div>
    </AppShell>
  );
}
