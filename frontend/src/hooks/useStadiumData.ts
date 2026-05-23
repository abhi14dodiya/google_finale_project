"use client";
import { useEffect, useState, useCallback, useRef } from "react";
import { EP, apiFetch, StadiumSnapshot, ZoneData, GateData } from "@/lib/api";
import { useAuthStore } from "@/store/authStore";

/* ── Demo data when backend is offline ───────────────────────────────────── */
function makeDemoZone(code: string, name: string, cap: number, density: number): ZoneData {
  const occ = Math.round(cap * density);
  const risk = density >= 0.92 ? "CRUSH_IMMINENT" : density >= 0.85 ? "CRITICAL" : density >= 0.75 ? "HIGH" : density >= 0.6 ? "MEDIUM" : "LOW";
  return { zone_code: code, name, capacity: cap, current_occupancy: occ, density_ratio: density, risk_level: risk, is_locked: density >= 0.95, map_x: 0, map_y: 0, map_width: 0, map_height: 0 };
}
function makeDemoGate(code: string, name: string, zone: string, wait: number): GateData {
  return { gate_code: code, name, gate_type: "ENTRY", zone_code: zone, status: wait < 20 ? "OPEN" : "THROTTLED", throughput_per_min: Math.round(80 - wait * 1.5), queue_length: Math.round(wait * 12), wait_time_minutes: wait, scans_total: Math.round(Math.random() * 5000), is_entry: true } as GateData;
}

let demoTick = 0;
function buildDemoSnapshot(): StadiumSnapshot {
  demoTick++;
  const t = demoTick * 0.03;
  const zones: ZoneData[] = [
    makeDemoZone("N1",       "North Stand 1",   8500,  0.72 + Math.sin(t) * 0.04),
    makeDemoZone("N2",       "North Stand 2",   8500,  0.88 + Math.sin(t + 1) * 0.03),
    makeDemoZone("E1",       "East Stand 1",    6200,  0.55 + Math.cos(t) * 0.05),
    makeDemoZone("E2",       "East Stand 2",    6200,  0.91 + Math.sin(t * 1.2) * 0.04),
    makeDemoZone("S1",       "South Stand 1",   7800,  0.65 + Math.cos(t * 0.8) * 0.06),
    makeDemoZone("S2",       "South Stand 2",   7800,  0.79 + Math.sin(t * 0.9) * 0.05),
    makeDemoZone("W1",       "West Stand 1",    6000,  0.48 + Math.cos(t * 1.1) * 0.04),
    makeDemoZone("W2",       "West Stand 2",    6000,  0.62 + Math.sin(t * 0.7) * 0.05),
    makeDemoZone("VIP_EAST", "VIP East Box",    1200,  0.71 + Math.sin(t * 0.5) * 0.02),
    makeDemoZone("VIP_WEST", "VIP West Box",    1200,  0.68 + Math.cos(t * 0.6) * 0.03),
    makeDemoZone("CONCOURSE","Concourse",        4000,  0.83 + Math.sin(t * 1.4) * 0.06),
    makeDemoZone("FIELD",    "Playing Field",      0,   0),
  ];
  const gates: GateData[] = [
    makeDemoGate("G1","Gate North 1","N1",  5 + Math.round(Math.random()*3)),
    makeDemoGate("G2","Gate North 2","N2",  12 + Math.round(Math.random()*4)),
    makeDemoGate("G3","Gate East 1", "E1",  3 + Math.round(Math.random()*2)),
    makeDemoGate("G4","Gate East 2", "E2",  18 + Math.round(Math.random()*5)),
    makeDemoGate("G5","Gate South 1","S1",  7 + Math.round(Math.random()*3)),
    makeDemoGate("G6","Gate South 2","S2",  9 + Math.round(Math.random()*4)),
    makeDemoGate("G7","Gate West 1", "W1",  4 + Math.round(Math.random()*2)),
    makeDemoGate("G8","VIP Gate",    "VIP_EAST", 1),
  ];
  const totalOcc = zones.reduce((s, z) => s + z.current_occupancy, 0);
  const totalCap = zones.reduce((s, z) => s + z.capacity, 0);
  const criticalZones = zones.filter(z => z.risk_level === "CRITICAL" || z.risk_level === "CRUSH_IMMINENT").map(z => z.zone_code);
  return {
    timestamp: new Date().toISOString(),
    total_occupancy: totalOcc,
    capacity: totalCap,
    fill_pct: parseFloat(((totalOcc / totalCap) * 100).toFixed(1)),
    active_incidents: criticalZones.length > 1 ? 2 : 0,
    open_gates: gates.filter(g => g.status === "OPEN").length,
    critical_zones: criticalZones,
    match_phase: "MATCH",
    zones,
    gates,
  };
}

export function useStadiumData(intervalMs = 3000) {
  const token = useAuthStore((s) => s.token);
  const [data, setData] = useState<StadiumSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isDemo, setIsDemo] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const failCount = useRef(0);

  const fetchData = useCallback(async () => {
    try {
      const snap = await apiFetch<StadiumSnapshot>(EP.snapshot, {}, token);
      setData(snap);
      setError(null);
      setIsDemo(false);
      failCount.current = 0;
    } catch (e) {
      failCount.current++;
      setError(e instanceof Error ? e.message : "Failed to fetch");
      // After 2 failures switch to demo mode
      if (failCount.current >= 2) {
        setIsDemo(true);
        setData(buildDemoSnapshot());
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  // In demo mode, update demo data on same interval
  const tick = useCallback(() => {
    if (isDemo) setData(buildDemoSnapshot());
    else fetchData();
  }, [isDemo, fetchData]);

  useEffect(() => {
    fetchData();
    timer.current = setInterval(tick, intervalMs);
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [fetchData, tick, intervalMs]);

  return { data, loading, error, isDemo, refetch: fetchData };
}
