"use client";
import { motion } from "framer-motion";

interface MetricCardProps {
  title: string;
  value: string | number;
  sub?: string;
  icon?: React.ReactNode;
  color?: string;
  trend?: "up" | "down" | "neutral";
  alert?: boolean;
}

export function MetricCard({ title, value, sub, icon, color = "var(--cs-cyan)", trend, alert }: MetricCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="cs-card p-5 flex flex-col gap-3"
      style={alert ? { borderColor: "rgba(239,68,68,0.4)", background: "rgba(239,68,68,0.05)" } : {}}
    >
      <div className="flex items-center justify-between">
        <span style={{ fontSize: 12, color: "var(--cs-text-3)", fontWeight: 600, letterSpacing: "0.06em", textTransform: "uppercase" }}>{title}</span>
        {icon && <div style={{ color }}>{icon}</div>}
      </div>
      <div className="flex items-end gap-2">
        <span className="stat-number" style={{ fontSize: 32, fontWeight: 800, color, lineHeight: 1 }}>{value}</span>
        {trend && (
          <span style={{ fontSize: 12, color: trend === "up" ? "#EF4444" : trend === "down" ? "#10B981" : "var(--cs-text-3)", marginBottom: 4 }}>
            {trend === "up" ? "▲" : trend === "down" ? "▼" : "—"}
          </span>
        )}
      </div>
      {sub && <span style={{ fontSize: 12, color: "var(--cs-text-3)" }}>{sub}</span>}
    </motion.div>
  );
}
