"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TableView } from "@/lib/mesa";

export function useSync(
  id: number,
  initial: TableView,
  onView: (view: TableView, prev: TableView) => void,
): { live: boolean; refresh: () => void } {
  const rev = useRef(initial.rev);
  const prev = useRef(initial);
  const failures = useRef(0);
  const unchanged = useRef(0);
  const [live, setLive] = useState(true);
  const [socketConnected, setSocketConnected] = useState(false);

  const refresh = useCallback(async () => {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    try {
      const res = await fetch(`/api/campaigns/${id}/sync?rev=${rev.current}`, { cache: "no-store" });
      if (!res.ok) throw new Error("sync");
      const data = await res.json() as { rev: number; online: number[]; view?: TableView };
      failures.current = 0;
      setLive(true);
      if (data.view) {
        unchanged.current = 0;
        const next = data.view;
        onView(next, prev.current);
        prev.current = next;
        rev.current = data.rev;
      } else if (data.rev !== rev.current) {
        unchanged.current = 0;
        rev.current = data.rev;
      } else {
        unchanged.current++;
      }
      if (prev.current.rev !== data.rev && data.view) prev.current = { ...prev.current, rev: data.rev };
    } catch {
      failures.current++;
      if (failures.current >= 2) setLive(false);
    }
  }, [id, onView]);

  useEffect(() => {
    let socket: WebSocket | null = null;
    let reconnectTimer: number | undefined;
    let heartbeat: number | undefined;
    let closed = false;
    let delay = 1000;
    const connect = () => {
      if (closed) return;
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const current = new WebSocket(`${protocol}//${window.location.host}/api/campaigns/${id}/socket`);
      socket = current;
      current.addEventListener("open", () => {
        if (closed) { current.close(); return; }
        setSocketConnected(true);
        delay = 1000;
        void refresh();
        heartbeat = window.setInterval(() => {
          if (current.readyState === WebSocket.OPEN) current.send("ping");
        }, 25_000);
      });
      current.addEventListener("message", (event) => {
        if (event.data === "pong") return;
        try {
          const message = JSON.parse(String(event.data)) as { type?: string };
          if (message.type === "change") void refresh();
        } catch {
          return;
        }
      });
      current.addEventListener("error", () => current.close());
      current.addEventListener("close", () => {
        if (socket === current) socket = null;
        if (heartbeat !== undefined) { window.clearInterval(heartbeat); heartbeat = undefined; }
        if (closed) return;
        setSocketConnected(false);
        const wait = delay + Math.random() * 250;
        reconnectTimer = window.setTimeout(connect, wait);
        delay = Math.min(delay * 2, 30_000);
      });
    };
    connect();
    return () => {
      closed = true;
      if (reconnectTimer !== undefined) window.clearTimeout(reconnectTimer);
      if (heartbeat !== undefined) window.clearInterval(heartbeat);
      if (socket && socket.readyState < WebSocket.CLOSING) socket.close();
    };
  }, [id, refresh]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(async () => {
        await refresh();
        schedule();
      }, socketConnected ? 10_000 : unchanged.current >= 90 ? 4000 : 2000);
    };
    const visible = () => {
      clearTimeout(timer);
      if (document.visibilityState === "hidden") return;
      unchanged.current = 0;
      void refresh();
      schedule();
    };
    schedule();
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [refresh, socketConnected]);

  return { live, refresh };
}
