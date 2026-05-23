const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const WS_BASE = process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:8000";

export const API = BASE;
export const WS = WS_BASE;

export const EP = {
  health:        `${BASE}/health`,
  root:          `${BASE}/`,
  login:         `${BASE}/api/v1/auth/login`,
  register:      `${BASE}/api/v1/auth/register`,
  me:            `${BASE}/api/v1/auth/me`,
  snapshot:      `${BASE}/api/v1/stadium/snapshot`,
  zones:         `${BASE}/api/v1/stadium/zones`,
  gates:         `${BASE}/api/v1/stadium/gates`,
  gateStatus:    (code: string) => `${BASE}/api/v1/stadium/gates/${code}/status`,
  simPhase:      `${BASE}/api/v1/stadium/simulator/phase`,
  simSurge:      `${BASE}/api/v1/stadium/simulator/surge`,
  incidents:     `${BASE}/api/v1/incidents/`,
  incident:      (id: number) => `${BASE}/api/v1/incidents/${id}`,
  alerts:        `${BASE}/api/v1/alerts/`,
  agentChat:     `${BASE}/api/v1/agent/chat/stream`,
  fanChat:       `${BASE}/api/v1/agent/chat/fan`,
  agentStatus:   `${BASE}/api/v1/agent/status`,
  guards:        `${BASE}/api/v1/guards/`,
  guardLocation: `${BASE}/api/v1/guards/location`,
  guardAssign:   `${BASE}/api/v1/guards/assign`,
  vip:           `${BASE}/api/v1/vip/`,
  vipActivate:   (id: number) => `${BASE}/api/v1/vip/${id}/activate`,
  vipComplete:   (id: number) => `${BASE}/api/v1/vip/${id}/complete`,
  fanCheckin:    `${BASE}/api/v1/fans/checkin`,
  fanNavigate:   `${BASE}/api/v1/fans/navigate`,
  fanGates:      `${BASE}/api/v1/fans/status/gates`,
  ws: (room: "admin" | "guard" | "fan", userId: string, zone?: string) =>
    `${WS_BASE}/ws/${room}?user_id=${userId}${zone ? `&zone_code=${zone}` : ""}`,
};

export async function apiFetch<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail ?? "Request failed");
  }
  return res.json();
}

export interface StadiumSnapshot {
  timestamp: string;
  total_occupancy: number;
  capacity: number;
  fill_pct: number;
  active_incidents: number;
  open_gates: number;
  match_phase: string;
  critical_zones: string[];
  zones: ZoneData[];
  gates: GateData[];
}
export interface ZoneData {
  zone_code: string;
  name: string;
  capacity: number;
  current_occupancy: number;
  density_ratio: number;
  risk_level: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" | "CRUSH_IMMINENT";
  is_locked: boolean;
  map_x: number; map_y: number; map_width: number; map_height: number;
}
export interface GateData {
  gate_code: string;
  name: string;
  gate_type: string;
  zone_code: string;
  queue_length: number;
  wait_time_minutes: number;
  throughput_per_min: number;
  status: "OPEN" | "CLOSED" | "THROTTLED" | "EMERGENCY_OPEN" | "VIP_LOCKED";
  scans_total: number;
}
export interface Incident {
  id: number; incident_type: string; status: string; severity: number;
  zone_code: string; description: string; ai_analysis?: string;
  ai_recommended_action?: string; created_at: string; reported_by: number;
}
export interface Alert {
  id: number; title: string; message: string;
  severity: "INFO" | "WARNING" | "HIGH" | "CRITICAL" | "EMERGENCY";
  target: string; target_zone?: string; created_at: string;
}
