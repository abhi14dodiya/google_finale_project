"use client";
import { useEffect, useRef, useCallback, useState } from "react";
import { EP } from "@/lib/api";

export type WSRoom = "admin" | "guard" | "fan";

export interface WSMessage {
  type: string;
  [key: string]: unknown;
}

export function useWebSocket(
  room: WSRoom,
  userId: string,
  zone?: string,
  onMessage?: (msg: WSMessage) => void
) {
  const ws = useRef<WebSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const [lastMessage, setLastMessage] = useState<WSMessage | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(true);

  const connect = useCallback(() => {
    if (!userId || !mounted.current) return;
    const url = EP.ws(room, userId, zone);
    const socket = new WebSocket(url);

    socket.onopen = () => { if (mounted.current) setConnected(true); };
    socket.onclose = () => {
      if (!mounted.current) return;
      setConnected(false);
      // Auto-reconnect after 3s
      reconnectTimer.current = setTimeout(connect, 3000);
    };
    socket.onerror = () => socket.close();
    socket.onmessage = (e) => {
      try {
        const msg: WSMessage = JSON.parse(e.data);
        if (mounted.current) { setLastMessage(msg); onMessage?.(msg); }
      } catch { /* ignore */ }
    };
    ws.current = socket;
  }, [room, userId, zone, onMessage]);

  useEffect(() => {
    mounted.current = true;
    connect();
    return () => {
      mounted.current = false;
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      ws.current?.close();
    };
  }, [connect]);

  const send = useCallback((data: unknown) => {
    if (ws.current?.readyState === WebSocket.OPEN) ws.current.send(JSON.stringify(data));
  }, []);

  return { connected, lastMessage, send };
}
