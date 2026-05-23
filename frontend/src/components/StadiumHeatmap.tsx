"use client";
import { useState } from "react";
import { ZoneData } from "@/lib/api";

const CX = 310, CY = 290;
const PITCH_R  = 68;
const INNER_R  = 88;
const OUTER_R  = 225;
const CONC_R   = 240;

// Sub-sector row bands within each slice
const ROW_BANDS = [
  { r1Factor: 0,    r2Factor: 0.22, label: "Lower" },
  { r1Factor: 0.22, r2Factor: 0.44, label: "Mid-Low" },
  { r1Factor: 0.44, r2Factor: 0.66, label: "Mid" },
  { r1Factor: 0.66, r2Factor: 0.82, label: "Upper" },
  { r1Factor: 0.82, r2Factor: 1.0,  label: "Top" },
];

const toRad = (d: number) => (d * Math.PI) / 180;

function densityColor(ratio: number): string {
  if (ratio >= 0.92) return "#DC2626";
  if (ratio >= 0.85) return "#EF4444";
  if (ratio >= 0.75) return "#F97316";
  if (ratio >= 0.60) return "#F59E0B";
  if (ratio >= 0.40) return "#84CC16";
  return "#10B981";
}

function sectorPath(cx: number, cy: number, r1: number, r2: number, startDeg: number, endDeg: number, gap = 1.5): string {
  let end = endDeg;
  if (end <= startDeg) end += 360;
  const s = toRad(startDeg + gap);
  const e = toRad(end - gap);
  const span = (end - gap) - (startDeg + gap);
  const large = span > 180 ? 1 : 0;
  const x1 = cx + r1 * Math.cos(s), y1 = cy + r1 * Math.sin(s);
  const x2 = cx + r1 * Math.cos(e), y2 = cy + r1 * Math.sin(e);
  const x3 = cx + r2 * Math.cos(e), y3 = cy + r2 * Math.sin(e);
  const x4 = cx + r2 * Math.cos(s), y4 = cy + r2 * Math.sin(s);
  return `M${x1.toFixed(1)},${y1.toFixed(1)} A${r1},${r1} 0 ${large},1 ${x2.toFixed(1)},${y2.toFixed(1)} L${x3.toFixed(1)},${y3.toFixed(1)} A${r2},${r2} 0 ${large},0 ${x4.toFixed(1)},${y4.toFixed(1)} Z`;
}

function arcMid(cx: number, cy: number, r: number, startDeg: number, endDeg: number) {
  let end = endDeg;
  if (end <= startDeg) end += 360;
  const mid = toRad((startDeg + end) / 2);
  return { x: cx + r * Math.cos(mid), y: cy + r * Math.sin(mid) };
}

// Main sector definitions
const SECTORS: { code: string; label: string; s: number; e: number; isVIP?: boolean }[] = [
  { code: "N1",       label: "N1",    s: 225, e: 270 },
  { code: "N2",       label: "N2",    s: 270, e: 315 },
  { code: "E1",       label: "E1",    s: 315, e: 360 },
  { code: "E2",       label: "E2",    s: 0,   e: 45  },
  { code: "S1",       label: "S1",    s: 45,  e: 90  },
  { code: "S2",       label: "S2",    s: 90,  e: 135 },
  { code: "W1",       label: "W1",    s: 135, e: 180 },
  { code: "W2",       label: "W2",    s: 180, e: 225 },
  { code: "VIP_EAST", label: "VIP E", s: 330, e: 30,  isVIP: true },
  { code: "VIP_WEST", label: "VIP W", s: 150, e: 210, isVIP: true },
];

interface Props { zones: ZoneData[]; onZoneClick?: (z: ZoneData) => void; selectedZone?: string; }

export function StadiumHeatmap({ zones, onZoneClick, selectedZone }: Props) {
  const [hovered, setHovered] = useState<string | null>(null);
  const zoneMap = Object.fromEntries(zones.map(z => [z.zone_code, z]));
  const concourse = zoneMap["CONCOURSE"];
  const RING = OUTER_R - INNER_R; // total ring width

  return (
    <div style={{ position: "relative", width: "100%" }}>
      <svg viewBox="0 0 620 580" style={{ width: "100%", background: "rgba(0,0,0,0.25)", borderRadius: 18, border: "1px solid rgba(255,255,255,0.07)" }}>
        <defs>
          <radialGradient id="pitchGrad" cx="50%" cy="50%" r="50%">
            <stop offset="0%"   stopColor="#16a34a" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#14532d" stopOpacity="0.12" />
          </radialGradient>
          <filter id="sectorGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>

        {/* Outer stadium boundary ring */}
        <circle cx={CX} cy={CY} r={CONC_R + 14} fill="rgba(255,255,255,0.012)" stroke="rgba(255,255,255,0.06)" strokeWidth="1.5" />

        {/* Concourse outer ring */}
        {concourse && (
          <circle cx={CX} cy={CY} r={OUTER_R + 10}
            fill="none" stroke={densityColor(concourse.density_ratio)}
            strokeWidth={16} strokeOpacity={0.2 + concourse.density_ratio * 0.5}
            onClick={() => onZoneClick?.(concourse)} style={{ cursor: "pointer" }}
          />
        )}

        {/* Main seating sectors — each divided into ROW_BANDS sub-sectors */}
        {SECTORS.map(sec => {
          const zone = zoneMap[sec.code];
          const density = zone?.density_ratio ?? 0;
          const isSelected = selectedZone === sec.code;
          const isHovered = hovered === sec.code;
          const isLocked = zone?.is_locked;
          const isCritical = zone?.risk_level === "CRUSH_IMMINENT";
          const baseColor = sec.isVIP ? "#A78BFA" : densityColor(density);

          // VIP zones: thinner inner band only, no sub-sector rows
          if (sec.isVIP) {
            const r1 = INNER_R, r2 = INNER_R + 58;
            const path = sectorPath(CX, CY, r1, r2, sec.s, sec.e);
            const lMid = arcMid(CX, CY, r1 + 29, sec.s, sec.e);
            return (
              <g key={sec.code} onClick={() => zone && onZoneClick?.(zone)}
                onMouseEnter={() => setHovered(sec.code)} onMouseLeave={() => setHovered(null)} style={{ cursor: "pointer" }}>
                {(isSelected || isHovered) && <path d={path} fill={baseColor} fillOpacity={0.1} stroke={baseColor} strokeWidth={5} strokeOpacity={0.2} filter="url(#sectorGlow)" />}
                <path d={path} fill={baseColor} fillOpacity={0.18 + density * 0.45}
                  stroke={isSelected ? "#00D4FF" : "#A78BFA"} strokeWidth={isSelected ? 2 : 1.5} />
                <text x={lMid.x} y={lMid.y - 4} textAnchor="middle" fontSize={9} fontWeight="800" fill="rgba(255,255,255,0.9)" style={{ pointerEvents: "none" }}>{sec.label}</text>
                {zone && <text x={lMid.x} y={lMid.y + 8} textAnchor="middle" fontSize={7} fill="rgba(255,255,255,0.6)" fontWeight="600" style={{ pointerEvents: "none" }}>{Math.round(density * 100)}%</text>}
              </g>
            );
          }

          // Regular sectors: draw 5 concentric row bands per slice
          // Each row gets a slightly different density shade (fill from bottom = lower = busier first)
          const lMid = arcMid(CX, CY, INNER_R + RING * 0.55, sec.s, sec.e);
          const fullPath = sectorPath(CX, CY, INNER_R, OUTER_R, sec.s, sec.e, 2.5);

          return (
            <g key={sec.code}
              onClick={() => zone && onZoneClick?.(zone)}
              onMouseEnter={() => setHovered(sec.code)}
              onMouseLeave={() => setHovered(null)}
              style={{ cursor: "pointer" }}>

              {/* Glow effects */}
              {isCritical && <path d={fullPath} fill={baseColor} fillOpacity={0.08} stroke={baseColor} strokeWidth={8} strokeOpacity={0.3} filter="url(#sectorGlow)" />}
              {(isSelected || isHovered) && <path d={fullPath} fill={baseColor} fillOpacity={0.08} stroke={baseColor} strokeWidth={5} strokeOpacity={0.2} filter="url(#sectorGlow)" />}

              {/* Row bands — inner rows darker/more occupied visually */}
              {ROW_BANDS.map((band, bi) => {
                const r1 = INNER_R + RING * band.r1Factor;
                const r2 = INNER_R + RING * band.r2Factor;
                // Rows fill from bottom up as density increases
                const rowFilled = density > (bi / ROW_BANDS.length);
                // Row density: inner rows always have people, outer rows fill as density rises
                const rowDensity = Math.min(1, density * (1 + (ROW_BANDS.length - 1 - bi) * 0.12));
                const rowColor = densityColor(Math.min(rowDensity, 1));
                const alpha = rowFilled ? (0.12 + rowDensity * 0.62) : 0.04;
                const path = sectorPath(CX, CY, r1, r2, sec.s, sec.e, 1.5);
                return (
                  <path key={bi} d={path}
                    fill={rowColor}
                    fillOpacity={alpha}
                    stroke={isSelected ? "#00D4FF" : "rgba(255,255,255,0.06)"}
                    strokeWidth={isSelected ? 0.8 : 0.4}
                    strokeDasharray={isLocked ? "4,2" : undefined}
                  />
                );
              })}

              {/* Selection outline */}
              {isSelected && <path d={fullPath} fill="none" stroke="#00D4FF" strokeWidth={2} />}

              {/* Lock dashed outline */}
              {isLocked && <path d={fullPath} fill="none" stroke="#EF4444" strokeWidth={1.5} strokeDasharray="5,3" />}

              {/* Labels — only on wider slices */}
              <text x={lMid.x} y={lMid.y - 3} textAnchor="middle" fontSize={10} fontWeight="800" fill="rgba(255,255,255,0.9)" style={{ pointerEvents: "none" }}>{sec.label}</text>
              {zone && <text x={lMid.x} y={lMid.y + 9} textAnchor="middle" fontSize={8} fill="rgba(255,255,255,0.6)" fontWeight="600" style={{ pointerEvents: "none" }}>{Math.round(density * 100)}%</text>}
              {isLocked && <text x={lMid.x} y={lMid.y + 20} textAnchor="middle" fontSize={11} style={{ pointerEvents: "none" }}>🔒</text>}
            </g>
          );
        })}

        {/* Cricket pitch */}
        <ellipse cx={CX} cy={CY} rx={PITCH_R + 14} ry={PITCH_R} fill="url(#pitchGrad)" stroke="rgba(22,163,74,0.22)" strokeWidth="1.5" />
        <ellipse cx={CX} cy={CY} rx={26} ry={17} fill="rgba(22,163,74,0.18)" stroke="rgba(22,163,74,0.28)" strokeWidth="1" />
        <line x1={CX - 20} y1={CY} x2={CX + 20} y2={CY} stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
        <text x={CX} y={CY + 5} textAnchor="middle" fontSize="10" fill="rgba(255,255,255,0.3)" fontWeight="700">PITCH</text>

        {/* Compass */}
        {([["N", CX, CY - CONC_R - 20], ["S", CX, CY + CONC_R + 24], ["E", CX + CONC_R + 22, CY + 4], ["W", CX - CONC_R - 18, CY + 4]] as const).map(([d, x, y]) => (
          <text key={d} x={x} y={y} textAnchor="middle" fontSize="12" fontWeight="900" fill="rgba(255,255,255,0.2)">{d}</text>
        ))}

        {/* Row legend (right side) */}
        {ROW_BANDS.map((b, i) => (
          <g key={b.label} transform={`translate(562, ${490 - i * 16})`}>
            <rect width={8} height={10} rx={2} fill="rgba(255,255,255,0.15)" />
            <text x={12} y={9} fontSize={8} fill="rgba(255,255,255,0.3)">{b.label}</text>
          </g>
        ))}
        <text x={570} y={575} textAnchor="middle" fontSize={8} fill="rgba(255,255,255,0.2)">Rows ↑</text>

        {/* Hover tooltip */}
        {hovered && zoneMap[hovered] && (() => {
          const z = zoneMap[hovered];
          const sec = SECTORS.find(s => s.code === hovered);
          if (!sec) return null;
          const tip = arcMid(CX, CY, INNER_R + RING * 0.55 + 20, sec.s, sec.e);
          const color = sec.isVIP ? "#A78BFA" : densityColor(z.density_ratio);
          const tx = Math.min(Math.max(tip.x - 60, 4), 490);
          const ty = Math.min(Math.max(tip.y - 56, 4), 504);
          return (
            <g style={{ pointerEvents: "none" }}>
              <rect x={tx} y={ty} width={120} height={58} rx={9} fill="rgba(8,12,24,0.97)" stroke={color} strokeWidth="1.5" />
              <text x={tx + 60} y={ty + 17} textAnchor="middle" fontSize="11" fontWeight="800" fill="white">{z.name}</text>
              <text x={tx + 60} y={ty + 31} textAnchor="middle" fontSize="10" fill={color}>{Math.round(z.density_ratio * 100)}% — {z.risk_level.replace("_"," ")}</text>
              <text x={tx + 60} y={ty + 46} textAnchor="middle" fontSize="9" fill="rgba(255,255,255,0.45)">{z.current_occupancy.toLocaleString()} / {z.capacity.toLocaleString()}</text>
            </g>
          );
        })()}
      </svg>

      {/* Legend */}
      <div style={{ display: "flex", gap: 12, marginTop: 10, flexWrap: "wrap", justifyContent: "center" }}>
        {[["#10B981","Safe <60%"],["#84CC16","60-75%"],["#F59E0B","75-85%"],["#EF4444","85-92%"],["#DC2626",">92% DANGER"],["#A78BFA","VIP"]].map(([c, l]) => (
          <div key={l} style={{ display: "flex", alignItems: "center", gap: 5 }}>
            <div style={{ width: 10, height: 10, borderRadius: 2, background: c }} />
            <span style={{ fontSize: 10, color: "rgba(255,255,255,0.4)" }}>{l}</span>
          </div>
        ))}
      </div>
    </div>
  );
}


