"use client";
import { useState, useRef, useEffect, FormEvent } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { EP } from "@/lib/api";
import { useAuthStore } from "@/store/authStore";
import Link from "next/link";

interface Msg { id: string; role: "user" | "ai"; text: string; }

const QUICK_QUESTIONS = [
  "Which gate has the shortest queue?",
  "What time does the next innings start?",
  "Where is the nearest toilet?",
  "Is it safe to move around now?",
  "Where can I get food?",
];

export default function FanAssistant() {
  const { user, token } = useAuthStore();
  const [messages, setMessages] = useState<Msg[]>([
    { id: "0", role: "ai", text: "Hi! I'm your stadium AI assistant 🏏 Ask me anything — gate queues, navigation, facilities, match updates or safety." },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  async function ask(question: string) {
    if (!question.trim() || loading) return;
    setInput("");
    setLoading(true);
    setMessages((m) => [...m, { id: Date.now().toString(), role: "user", text: question }]);
    const aiId = (Date.now() + 1).toString();
    setMessages((m) => [...m, { id: aiId, role: "ai", text: "" }]);

    try {
      const res = await fetch(EP.fanChat, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ message: question, user_id: user?.id, seat_number: user?.seat_number }),
      });
      const data = await res.json();
      const text = data.response ?? data.message ?? JSON.stringify(data);
      setMessages((m) => m.map((msg) => msg.id === aiId ? { ...msg, text } : msg));
    } catch {
      setMessages((m) => m.map((msg) => msg.id === aiId ? { ...msg, text: "Sorry, I couldn't connect to the AI right now. Please check with stadium staff." } : msg));
    } finally { setLoading(false); }
  }

  return (
    <div style={{ background: "var(--cs-navy)", height: "100vh", display: "flex", flexDirection: "column", color: "var(--cs-text-1)" }}>
      <div className="guard-app" style={{ flex: 1, display: "flex", flexDirection: "column", height: "100%" }}>
        {/* Header */}
        <div style={{ background: "var(--cs-navy-2)", borderBottom: "1px solid var(--cs-border)", padding: "16px 20px", display: "flex", alignItems: "center", gap: 12, flexShrink: 0 }}>
          <Link href="/fan"><span style={{ color: "var(--cs-text-3)", fontSize: 22, cursor: "pointer" }}>←</span></Link>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 16, fontWeight: 800 }}>AI Assistant</div>
            <div style={{ fontSize: 12, color: "var(--cs-text-3)" }}>Powered by Gemini 2.5 Flash</div>
          </div>
          <div style={{ width: 10, height: 10, borderRadius: "50%", background: "#10B981", boxShadow: "0 0 8px #10B981" }} />
        </div>

        {/* Messages */}
        <div style={{ flex: 1, overflowY: "auto", padding: "16px 20px", display: "flex", flexDirection: "column", gap: 12 }}>
          <AnimatePresence initial={false}>
            {messages.map((msg) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                style={{ display: "flex", justifyContent: msg.role === "user" ? "flex-end" : "flex-start" }}
              >
                <div
                  className={msg.role === "user" ? "chat-bubble-user" : "chat-bubble-ai"}
                  style={{ padding: "12px 16px", maxWidth: "85%" }}
                >
                  {msg.role === "ai" && (
                    <div style={{ fontSize: 11, fontWeight: 700, color: "#A78BFA", marginBottom: 4 }}>🤖 AI Assistant</div>
                  )}
                  <div style={{ fontSize: 14, color: "var(--cs-text-1)", lineHeight: 1.6, whiteSpace: "pre-wrap" }}>
                    {msg.text || (loading && msg.role === "ai" ? (
                      <span style={{ color: "var(--cs-text-3)" }}>Thinking…</span>
                    ) : "")}
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
          <div ref={bottomRef} />
        </div>

        {/* Quick questions */}
        <div style={{ padding: "8px 20px", borderTop: "1px solid var(--cs-border)", overflowX: "auto" }}>
          <div style={{ display: "flex", gap: 8, paddingBottom: 4 }}>
            {QUICK_QUESTIONS.map((q) => (
              <button
                key={q}
                onClick={() => ask(q)}
                disabled={loading}
                style={{ padding: "6px 12px", background: "rgba(124,58,237,0.1)", border: "1px solid rgba(124,58,237,0.2)", borderRadius: 999, fontSize: 12, color: "#A78BFA", fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Input */}
        <form
          onSubmit={(e: FormEvent) => { e.preventDefault(); ask(input); }}
          style={{ padding: "12px 20px 20px", display: "flex", gap: 10, flexShrink: 0 }}
        >
          <input
            className="cs-input"
            placeholder="Ask me anything…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            style={{ padding: "10px 18px", background: "var(--cs-cyan)", border: "none", borderRadius: 10, color: "#000", fontWeight: 800, fontSize: 14, cursor: "pointer", flexShrink: 0 }}
          >
            {loading ? "…" : "→"}
          </button>
        </form>
      </div>
    </div>
  );
}
