"use client";
import { useState, useRef, useEffect, FormEvent } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { EP } from "@/lib/api";
import { useAuthStore } from "@/store/authStore";

interface Message {
  id: string;
  role: "user" | "ai";
  text: string;
  streaming?: boolean;
}

export function AgentChat() {
  const token = useAuthStore((s) => s.token);
  const [messages, setMessages] = useState<Message[]>([
    { id: "0", role: "ai", text: "CrowdSense AI ready. Ask me about crowd conditions, incident recommendations, or evacuation protocols." },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!input.trim() || loading) return;
    const q = input.trim();
    setInput("");
    setLoading(true);

    const userMsg: Message = { id: Date.now().toString(), role: "user", text: q };
    const aiId = (Date.now() + 1).toString();
    const aiMsg: Message = { id: aiId, role: "ai", text: "", streaming: true };
    setMessages((m) => [...m, userMsg, aiMsg]);

    try {
      const res = await fetch(EP.agentChat, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ message: q, context: "admin_dashboard" }),
      });
      const reader = res.body?.getReader();
      const decoder = new TextDecoder();
      let full = "";
      if (reader) {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value);
          // Parse SSE events
          chunk.split("\n").forEach((line) => {
            if (line.startsWith("data: ")) {
              try {
                const d = JSON.parse(line.slice(6));
                if (d.token) full += d.token;
                if (d.chunk) full += d.chunk;
              } catch {
                const raw = line.slice(6);
                if (raw && raw !== "[DONE]") full += raw;
              }
            }
          });
          setMessages((m) => m.map((msg) => msg.id === aiId ? { ...msg, text: full } : msg));
        }
      }
      setMessages((m) => m.map((msg) => msg.id === aiId ? { ...msg, text: full || "Analysis complete.", streaming: false } : msg));
    } catch {
      setMessages((m) => m.map((msg) => msg.id === aiId ? { ...msg, text: "⚠️ AI unavailable. Check backend connection.", streaming: false } : msg));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col h-full" style={{ minHeight: 400 }}>
      {/* Messages */}
      <div className="flex-1 overflow-y-auto flex flex-col gap-3 p-4" style={{ maxHeight: 420 }}>
        <AnimatePresence initial={false}>
          {messages.map((msg) => (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className={`p-3 max-w-[88%] ${msg.role === "user" ? "chat-bubble-user self-end" : "chat-bubble-ai self-start"}`}
            >
              {msg.role === "ai" && (
                <div style={{ fontSize: 11, fontWeight: 700, color: "var(--cs-cyan)", marginBottom: 4 }}>CrowdSense AI</div>
              )}
              <div
                style={{ fontSize: 14, color: "var(--cs-text-1)", lineHeight: 1.6, whiteSpace: "pre-wrap" }}
                className={msg.streaming && msg.text ? "typewriter-cursor" : ""}
              >
                {msg.text || (msg.streaming ? "" : "")}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <form onSubmit={submit} className="flex gap-2 p-4" style={{ borderTop: "1px solid var(--cs-border)" }}>
        <input
          className="cs-input flex-1"
          placeholder="Ask the AI agent anything…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={loading}
        />
        <button
          type="submit"
          className="cs-btn cs-btn-primary"
          disabled={loading || !input.trim()}
          style={{ minWidth: 80 }}
        >
          {loading ? "…" : "Send"}
        </button>
      </form>
    </div>
  );
}
