"use client";
import { useState, FormEvent, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { EP, apiFetch } from "@/lib/api";
import { useAuthStore, UserRole } from "@/store/authStore";
import toast from "react-hot-toast";

/* ── Hardcoded demo accounts (work 100% offline) ─────────────────────────── */
const DEMO_ACCOUNTS: Record<string, { role: UserRole; name: string; zone?: string; seat?: string; badge?: string }> = {
  "admin1":  { role: "admin",  name: "Admin Rajesh Kumar" },
  "guard1":  { role: "guard",  name: "Guard Priya Sharma", zone: "N1", badge: "G-001" },
  "user1":   { role: "fan",    name: "Fan Arjun Mehta", seat: "N1-Row5-Seat12" },
  "vip1":    { role: "vip",    name: "VIP Ananya Singh", seat: "VIP-BOX-3" },
};

/* ── Animated crowd particle canvas ─────────────────────────────────────── */
function StadiumCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    let raf: number;
    const resize = () => { canvas.width = canvas.offsetWidth; canvas.height = canvas.offsetHeight; };
    resize();
    window.addEventListener("resize", resize);

    // Particles represent crowd members
    const DOTS = 260;
    const dots = Array.from({ length: DOTS }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      vx: (Math.random() - 0.5) * 0.4,
      vy: (Math.random() - 0.5) * 0.4,
      r: Math.random() * 2 + 1,
      hue: Math.random() < 0.15 ? 200 : Math.random() < 0.08 ? 0 : 160,
      a: Math.random() * 0.5 + 0.2,
    }));

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      dots.forEach((d) => {
        d.x += d.vx; d.y += d.vy;
        if (d.x < 0 || d.x > canvas.width)  d.vx *= -1;
        if (d.y < 0 || d.y > canvas.height) d.vy *= -1;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${d.hue},80%,65%,${d.a})`;
        ctx.fill();
      });
      // Draw subtle stadium oval
      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.strokeStyle = "rgba(0,212,255,0.07)";
      ctx.lineWidth = 60;
      ctx.beginPath();
      ctx.ellipse(0, 0, canvas.width * 0.46, canvas.height * 0.4, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(0,212,255,0.12)";
      ctx.stroke();
      // Pitch
      ctx.fillStyle = "rgba(16,185,129,0.06)";
      ctx.beginPath();
      ctx.ellipse(0, 0, canvas.width * 0.22, canvas.height * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
  }, []);
  return <canvas ref={ref} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0.7 }} />;
}

/* ── Role quick-select tiles ─────────────────────────────────────────────── */
const ROLES = [
  { id: "admin1",  label: "Admin",     icon: "⚡", sub: "Command Centre", color: "#00D4FF",  bg: "rgba(0,212,255,0.08)" },
  { id: "guard1",  label: "Guard",     icon: "🛡️", sub: "Field Security",  color: "#F59E0B",  bg: "rgba(245,158,11,0.08)" },
  { id: "user1",   label: "Fan",       icon: "🏏", sub: "Stadium Fan",     color: "#10B981",  bg: "rgba(16,185,129,0.08)" },
  { id: "vip1",    label: "VIP",       icon: "👑", sub: "Priority Access", color: "#A78BFA",  bg: "rgba(167,139,250,0.08)" },
];

export default function LoginPage() {
  const router = useRouter();
  const { setToken, setUser } = useAuthStore();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  function doLogin(u: string, p: string) {
    if (p !== "1234" && p !== u) { toast.error("Wrong password. Use 1234"); return; }
    const account = DEMO_ACCOUNTS[u];
    if (!account) { toast.error("Unknown account. Try admin1, guard1, user1, vip1"); return; }
    setToken("demo-" + u);
    setUser({ id: Object.keys(DEMO_ACCOUNTS).indexOf(u) + 1, email: u + "@crowdsense.ai", full_name: account.name, role: account.role, badge_number: account.badge, assigned_zone: account.zone, seat_number: account.seat });
    toast.success("Welcome, " + account.name.split(" ")[0] + "! 🏟️");
    const r = account.role;
    router.push(r === "admin" ? "/admin" : r === "guard" ? "/guard" : r === "vip" ? "/vip" : "/fan");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!username || !password) { toast.error("Enter username and password"); return; }
    setLoading(true);
    try {
      // Try real API first
      const data = await apiFetch<{ access_token: string; user: { id: number; email: string; full_name: string; role: string } }>(
        EP.login, { method: "POST", body: JSON.stringify({ username, password }) }
      );
      setToken(data.access_token);
      setUser({ ...data.user, role: data.user.role as UserRole });
      const r = data.user.role;
      router.push(r === "admin" ? "/admin" : r === "guard" ? "/guard" : "/fan");
    } catch {
      // Offline demo fallback
      doLogin(username, password);
    } finally { setLoading(false); }
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", overflow: "hidden", position: "relative" }}>
      {/* Left panel — stadium visual */}
      <div style={{ flex: "0 0 55%", position: "relative", background: "#060A14", display: "flex", flexDirection: "column", justifyContent: "flex-end", padding: "48px" }}
        className="hidden md:flex">
        <StadiumCanvas />
        {/* Overlay content */}
        <div style={{ position: "relative", zIndex: 2 }}>
          <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--cs-cyan)", letterSpacing: "0.2em", textTransform: "uppercase", marginBottom: 16 }}>
              🏏 IPL · BCCI · Stadium Intelligence
            </div>
            <h1 style={{ fontSize: 52, fontWeight: 900, lineHeight: 1.05, fontFamily: "'Space Grotesk', sans-serif", marginBottom: 20 }}>
              <span style={{ color: "#F1F5F9" }}>Real-Time</span><br />
              <span className="gradient-text">Crowd Control</span><br />
              <span style={{ color: "#F1F5F9" }}>AI Platform</span>
            </h1>
            <p style={{ fontSize: 16, color: "var(--cs-text-2)", lineHeight: 1.7, maxWidth: 440, marginBottom: 32 }}>
              Managing 100,000+ fans with precision. AI-driven crowd intelligence, instant emergency response, and real-time gate orchestration — all in one command centre.
            </p>
            {/* Stats */}
            <div style={{ display: "flex", gap: 32 }}>
              {[["100K+", "Fan Capacity"], ["12", "AI Zones"], ["<2s", "Response Time"]].map(([v, l]) => (
                <div key={l}>
                  <div style={{ fontSize: 26, fontWeight: 900, color: "var(--cs-cyan)" }}>{v}</div>
                  <div style={{ fontSize: 11, color: "var(--cs-text-3)", marginTop: 2 }}>{l}</div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
        {/* Bottom gradient */}
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(0deg, #060A14 0%, transparent 50%)", zIndex: 1, pointerEvents: "none" }} />
      </div>

      {/* Right panel — login form */}
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "32px 24px", background: "var(--cs-navy)", position: "relative" }}>
        <div style={{ position: "absolute", inset: 0 }} className="seat-pattern" />
        <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} style={{ width: "100%", maxWidth: 420, position: "relative" }}>
          {/* Logo */}
          <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 36 }}>
            <div style={{ width: 52, height: 52, borderRadius: 16, background: "linear-gradient(135deg, var(--cs-cyan), #7C3AED)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26, flexShrink: 0, boxShadow: "0 0 30px rgba(0,212,255,0.3)" }}>
              🏟️
            </div>
            <div>
              <div style={{ fontSize: 24, fontWeight: 900, fontFamily: "'Space Grotesk', sans-serif", color: "var(--cs-text-1)" }}>CrowdSense AI</div>
              <div style={{ fontSize: 12, color: "var(--cs-text-3)" }}>Stadium Intelligence Platform</div>
            </div>
          </div>

          {/* Quick-access role tiles */}
          <div style={{ marginBottom: 28 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--cs-text-3)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 12 }}>
              Quick Demo Access (password: 1234)
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              {ROLES.map((r) => (
                <motion.button
                  key={r.id}
                  whileHover={{ scale: 1.02, y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => { setSelected(r.id); setUsername(r.id); setPassword("1234"); doLogin(r.id, "1234"); }}
                  style={{
                    background: selected === r.id ? r.bg.replace("0.08", "0.18") : r.bg,
                    border: `1px solid ${selected === r.id ? r.color + "60" : r.color + "25"}`,
                    borderRadius: 14, padding: "14px 16px",
                    display: "flex", flexDirection: "column", gap: 4,
                    cursor: "pointer", textAlign: "left",
                    boxShadow: selected === r.id ? `0 0 20px ${r.color}20` : "none",
                    transition: "all 0.2s",
                  }}
                  disabled={loading}
                >
                  <span style={{ fontSize: 22 }}>{r.icon}</span>
                  <span style={{ fontSize: 14, fontWeight: 700, color: r.color }}>{r.label}</span>
                  <span style={{ fontSize: 11, color: "var(--cs-text-3)" }}>{r.sub}</span>
                </motion.button>
              ))}
            </div>
          </div>

          {/* Divider */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
            <div style={{ flex: 1, height: 1, background: "var(--cs-border)" }} />
            <span style={{ fontSize: 12, color: "var(--cs-text-3)" }}>or sign in with credentials</span>
            <div style={{ flex: 1, height: 1, background: "var(--cs-border)" }} />
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: "var(--cs-text-2)", display: "block", marginBottom: 6 }}>Username</label>
              <input className="cs-input" type="text" placeholder="admin1 / guard1 / user1 / vip1" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" />
            </div>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: "var(--cs-text-2)", display: "block", marginBottom: 6 }}>Password</label>
              <input className="cs-input" type="password" placeholder="1234" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            </div>
            <motion.button whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.99 }} type="submit" disabled={loading}
              style={{ padding: "14px", background: "linear-gradient(135deg, var(--cs-cyan), #7C3AED)", border: "none", borderRadius: 12, color: "#000", fontSize: 15, fontWeight: 800, cursor: "pointer", marginTop: 4, boxShadow: "0 4px 20px rgba(0,212,255,0.25)" }}>
              {loading ? "Signing in…" : "Sign In →"}
            </motion.button>
          </form>

          <p style={{ textAlign: "center", fontSize: 11, color: "var(--cs-text-3)", marginTop: 24 }}>
            Powered by <span style={{ color: "var(--cs-cyan)" }}>Gemini 2.5 Flash</span> · Google Cloud · ADK Agents
          </p>
        </motion.div>
      </div>
    </div>
  );
}

