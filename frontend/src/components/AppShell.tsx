"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuthStore } from "@/store/authStore";
import { motion } from "framer-motion";

interface NavItem { href: string; label: string; icon: string; badge?: number; }

const ADMIN_NAV: NavItem[] = [
  { href: "/admin",           label: "Command Centre", icon: "⚡" },
  { href: "/admin/analytics", label: "Analytics",      icon: "📊" },
  { href: "/admin/cctv",      label: "CCTV & Vision",  icon: "📹" },
  { href: "/admin/heatmap",   label: "Heatmap",        icon: "🗺️" },
  { href: "/admin/gates",     label: "Gates",          icon: "🚧" },
  { href: "/admin/incidents", label: "Incidents",      icon: "🚨" },
  { href: "/admin/agents",    label: "AI Agents",      icon: "🤖" },
  { href: "/admin/vip",       label: "VIP",            icon: "👑" },
];

const GUARD_NAV: NavItem[] = [
  { href: "/guard",         label: "Dashboard", icon: "🛡️" },
  { href: "/guard/alerts",  label: "Alerts",    icon: "🔔" },
  { href: "/guard/report",  label: "Report",    icon: "📋" },
];

const FAN_NAV: NavItem[] = [
  { href: "/fan",            label: "Home",        icon: "🏟️" },
  { href: "/fan/navigate",   label: "Navigate",    icon: "🧭" },
  { href: "/fan/assistant",  label: "AI Assistant",icon: "💬" },
];

const VIP_NAV: NavItem[] = [
  { href: "/vip",            label: "VIP Lounge",  icon: "👑" },
  { href: "/vip/route",      label: "Safe Route",  icon: "🛤️" },
  { href: "/fan/assistant",  label: "Assistant",   icon: "💬" },
];

const ROLE_THEME = {
  admin: { color: "#00D4FF", bg: "rgba(0,212,255,0.1)",  label: "Admin" },
  guard: { color: "#F59E0B", bg: "rgba(245,158,11,0.1)", label: "Guard" },
  fan:   { color: "#10B981", bg: "rgba(16,185,129,0.1)", label: "Fan" },
  vip:   { color: "#A78BFA", bg: "rgba(167,139,250,0.1)",label: "VIP" },
};

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuthStore();
  const role = user?.role ?? "fan";
  const nav = role === "admin" ? ADMIN_NAV : role === "guard" ? GUARD_NAV : role === "vip" ? VIP_NAV : FAN_NAV;
  const theme = ROLE_THEME[role] ?? ROLE_THEME.fan;

  return (
    <aside style={{ width: 230, minHeight: "100vh", background: "linear-gradient(180deg, #0d1424 0%, #0A0E1A 100%)", borderRight: "1px solid var(--cs-border)", display: "flex", flexDirection: "column", padding: "0 0 16px" }}>
      {/* Logo bar */}
      <div style={{ padding: "22px 20px 18px", borderBottom: "1px solid var(--cs-border)" }}>
        <Link href={role === "admin" ? "/admin" : role === "guard" ? "/guard" : role === "vip" ? "/vip" : "/fan"}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, cursor: "pointer" }}>
            <div style={{ width: 40, height: 40, borderRadius: 12, background: "linear-gradient(135deg, var(--cs-cyan), #7C3AED)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, boxShadow: "0 0 20px rgba(0,212,255,0.25)", flexShrink: 0 }}>🏟️</div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 900, color: "var(--cs-text-1)", fontFamily: "'Space Grotesk', sans-serif", lineHeight: 1 }}>CrowdSense</div>
              <div style={{ fontSize: 10, color: "var(--cs-cyan)", fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase" }}>AI Platform</div>
            </div>
          </div>
        </Link>
      </div>

      {/* User badge */}
      <div style={{ padding: "14px 16px", margin: "14px 12px 4px", borderRadius: 12, background: theme.bg, border: `1px solid ${theme.color}20` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 36, height: 36, borderRadius: 10, background: theme.color + "20", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>
            {role === "admin" ? "⚡" : role === "guard" ? "🛡️" : role === "vip" ? "👑" : "🏏"}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--cs-text-1)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{user?.full_name?.split(" ")[0] ?? "User"}</div>
            <div style={{ fontSize: 11, color: theme.color, fontWeight: 600 }}>{theme.label}{user?.assigned_zone ? ` · ${user.assigned_zone}` : ""}</div>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <nav style={{ flex: 1, padding: "8px 12px", display: "flex", flexDirection: "column", gap: 2, overflowY: "auto" }}>
        {nav.map((item) => {
          const active = pathname === item.href;
          return (
            <Link key={item.href} href={item.href} style={{ textDecoration: "none" }}>
              <motion.div whileHover={{ x: 2 }} className={`nav-item${active ? " active" : ""}`}>
                <div className="nav-icon"><span>{item.icon}</span></div>
                <span style={{ flex: 1, fontSize: 13.5 }}>{item.label}</span>
                {item.badge != null && item.badge > 0 && (
                  <div style={{ background: "#EF4444", borderRadius: "50%", width: 18, height: 18, fontSize: 10, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>{item.badge}</div>
                )}
                {active && <div style={{ width: 4, height: 4, borderRadius: "50%", background: "var(--cs-cyan)" }} />}
              </motion.div>
            </Link>
          );
        })}
      </nav>

      {/* Bottom */}
      <div style={{ padding: "0 12px" }}>
        <div style={{ height: 1, background: "var(--cs-border)", marginBottom: 12 }} />
        <button onClick={() => { logout(); router.push("/login"); }}
          style={{ width: "100%", padding: "10px 12px", background: "rgba(239,68,68,0.07)", border: "1px solid rgba(239,68,68,0.15)", borderRadius: 10, color: "#EF4444", fontSize: 13, fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center", gap: 8 }}>
          <span>↩</span><span>Sign Out</span>
        </button>
      </div>
    </aside>
  );
}

export function AppShell({ children, title, subtitle }: { children: React.ReactNode; title?: string; subtitle?: string }) {
  return (
    <div style={{ display: "flex", minHeight: "100vh", background: "var(--cs-navy)" }}>
      <Sidebar />
      <main style={{ flex: 1, overflow: "auto", minHeight: "100vh" }}>
        {/* Page header */}
        {title && (
          <div style={{ padding: "24px 28px 0", borderBottom: "1px solid var(--cs-border)", paddingBottom: 20, marginBottom: 0, background: "rgba(0,0,0,0.15)", backdropFilter: "blur(8px)", position: "sticky", top: 0, zIndex: 10 }}>
            <h1 style={{ fontSize: 22, fontWeight: 900, color: "var(--cs-text-1)", fontFamily: "'Space Grotesk', sans-serif", margin: 0 }}>{title}</h1>
            {subtitle && <p style={{ fontSize: 13, color: "var(--cs-text-3)", margin: "4px 0 0" }}>{subtitle}</p>}
          </div>
        )}
        <div style={{ padding: "24px 28px" }}>{children}</div>
      </main>
    </div>
  );
}

