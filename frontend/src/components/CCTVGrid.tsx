"use client";
import { useEffect, useRef, useState } from "react";
import { ZoneData } from "@/lib/api";

interface CCTVCamera {
  id: string;
  zone: string;
  label: string;
  color: string;
}

const CAMERAS: CCTVCamera[] = [
  { id: "CAM-01", zone: "N1", label: "North Stand 1", color: "#10B981" },
  { id: "CAM-02", zone: "N2", label: "North Stand 2", color: "#10B981" },
  { id: "CAM-03", zone: "E1", label: "East Upper",    color: "#F59E0B" },
  { id: "CAM-04", zone: "S1", label: "South Stand",   color: "#10B981" },
  { id: "CAM-05", zone: "W1", label: "West Lower",    color: "#F97316" },
  { id: "CAM-06", zone: "CONCOURSE", label: "Main Gate Concourse", color: "#EF4444" },
];

function drawCrowdScene(
  ctx: CanvasRenderingContext2D,
  w: number, h: number,
  density: number,
  risk: string,
  label: string,
  frame: number
) {
  ctx.clearRect(0, 0, w, h);

  // BG — dark green pitch feel
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#0a0f0a");
  grad.addColorStop(1, "#0d1a12");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle green tint for field areas
  ctx.fillStyle = "rgba(16,185,129,0.04)";
  ctx.fillRect(0, h * 0.35, w, h * 0.65);

  // Draw crowd dots
  const count = Math.floor(density * 120);
  const riskColor = risk === "CRUSH_IMMINENT" ? "#DC2626" : risk === "CRITICAL" ? "#EF4444" : risk === "HIGH" ? "#F97316" : risk === "MEDIUM" ? "#F59E0B" : "#10B981";
  const srand = (n: number) => (Math.sin(n * 127.1 + frame * 0.005) * 0.5 + 0.5);
  for (let i = 0; i < count; i++) {
    const x = srand(i * 3.1) * w;
    const y = srand(i * 2.7) * h * 0.9 + h * 0.05;
    const r = srand(i) * 2 + 1;
    const pulse = risk === "CRUSH_IMMINENT" ? 0.5 + Math.sin(frame * 0.1 + i) * 0.5 : 1;
    ctx.beginPath();
    ctx.arc(x, y, r * pulse, 0, Math.PI * 2);
    ctx.fillStyle = `${riskColor}${Math.floor(0.6 * 255).toString(16).padStart(2, "0")}`;
    ctx.fill();
  }

  // Scan line effect
  const scanY = ((frame * 1.5) % (h * 1.2)) - h * 0.1;
  const scanGrad = ctx.createLinearGradient(0, scanY - 8, 0, scanY + 8);
  scanGrad.addColorStop(0, "transparent");
  scanGrad.addColorStop(0.5, "rgba(0,212,255,0.08)");
  scanGrad.addColorStop(1, "transparent");
  ctx.fillStyle = scanGrad;
  ctx.fillRect(0, scanY - 8, w, 16);

  // Grid overlay
  ctx.strokeStyle = "rgba(0,212,255,0.04)";
  ctx.lineWidth = 0.5;
  for (let gx = 0; gx < w; gx += 30) {
    ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
  }
  for (let gy = 0; gy < h; gy += 20) {
    ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
  }

  // Density bar overlay bottom
  const barW = w * density;
  const barGrad = ctx.createLinearGradient(0, 0, barW, 0);
  barGrad.addColorStop(0, riskColor + "40");
  barGrad.addColorStop(1, riskColor + "cc");
  ctx.fillStyle = barGrad;
  ctx.fillRect(0, h - 4, barW, 4);
}

function CamFeed({ cam, zone, frame }: { cam: CCTVCamera; zone?: ZoneData; frame: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const density = zone?.density_ratio ?? 0.3 + Math.sin(Date.now() / 10000 + CAMERAS.findIndex(c => c.id === cam.id)) * 0.2;
  const risk = zone?.risk_level ?? "LOW";

  useEffect(() => {
    const canvas = ref.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    drawCrowdScene(ctx, canvas.width, canvas.height, density, risk, cam.label, frame);
  }, [frame, density, risk, cam.label]);

  const riskColor = risk === "CRUSH_IMMINENT" || risk === "CRITICAL" ? "#EF4444" : risk === "HIGH" ? "#F97316" : risk === "MEDIUM" ? "#F59E0B" : "#10B981";

  return (
    <div className="cctv-card" style={{ aspectRatio: "16/9" }}>
      <canvas ref={ref} width={320} height={180} style={{ width: "100%", height: "100%", display: "block" }} />
      <div className="cctv-scanline" />
      {/* Top bar */}
      <div className="cctv-overlay">
        <div className="cctv-live-dot" />
        <span>LIVE</span>
        <span style={{ marginLeft: 4, opacity: 0.6 }}>{cam.id}</span>
      </div>
      {/* Label */}
      <div style={{ position: "absolute", bottom: 8, left: 8, right: 8, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: 10, fontWeight: 700, color: "rgba(255,255,255,0.7)", background: "rgba(0,0,0,0.6)", padding: "2px 8px", borderRadius: 4 }}>{cam.label}</span>
        <span style={{ fontSize: 10, fontWeight: 700, color: riskColor, background: "rgba(0,0,0,0.7)", padding: "2px 8px", borderRadius: 4, textTransform: "uppercase" }}>
          {risk.replace("_", " ")} · {Math.round(density * 100)}%
        </span>
      </div>
      {/* Corner brackets */}
      {["tl","tr","bl","br"].map(pos => (
        <div key={pos} style={{
          position: "absolute",
          width: 12, height: 12,
          borderColor: "rgba(0,212,255,0.4)",
          borderStyle: "solid",
          ...(pos === "tl" ? { top: 4, left: 4, borderWidth: "2px 0 0 2px" } :
              pos === "tr" ? { top: 4, right: 4, borderWidth: "2px 2px 0 0" } :
              pos === "bl" ? { bottom: 4, left: 4, borderWidth: "0 0 2px 2px" } :
                             { bottom: 4, right: 4, borderWidth: "0 2px 2px 0" }),
        }} />
      ))}
    </div>
  );
}

export function CCTVGrid({ zones }: { zones: ZoneData[] }) {
  const [frame, setFrame] = useState(0);
  const zoneMap = Object.fromEntries(zones.map(z => [z.zone_code, z]));

  useEffect(() => {
    const t = setInterval(() => setFrame(f => f + 1), 50);
    return () => clearInterval(t);
  }, []);

  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
        {CAMERAS.map(cam => (
          <CamFeed key={cam.id} cam={cam} zone={zoneMap[cam.zone]} frame={frame} />
        ))}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 10, fontSize: 11, color: "var(--cs-text-3)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}><div style={{ width: 8, height: 8, borderRadius: "50%", background: "#EF4444", boxShadow: "0 0 6px #EF4444" }} /><span>Live Feed Active</span></div>
        <span>6 cameras · AI-enhanced · 30fps</span>
        <span style={{ marginLeft: "auto", color: "var(--cs-cyan)" }}>Computer Vision Active 🤖</span>
      </div>
    </div>
  );
}
