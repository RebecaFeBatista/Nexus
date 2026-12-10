"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TableView } from "@/lib/mesa";
import type { MoveSignal } from "@/lib/realtime";

/** Medidas do socket, para o resumo que o mapa escreve no console ao fim de cada arrasto. */
export const socketStats = { rtt: -1, connects: 0, sent: 0 };

const HEARTBEAT = 25_000;
/** Sem `pong` por este tempo, o socket é dado como morto e fechado (o polling rápido assume). */
const PONG_TIMEOUT = 60_000;
/** Depois de tantas tentativas sem nunca assinar (realtime desligado, fora da Vercel), tenta só de vez em quando. */
const GIVE_UP_AFTER = 4;
const SLOW_RETRY = 5 * 60_000;

export function useSync(
  id: number,
  initial: TableView,
  onView: (view: TableView, prev: TableView) => void,
  onMove?: (move: MoveSignal) => void,
): {
  live: boolean;
  refresh: () => void;
  /** Aplica a visão devolvida por uma ação própria, para o aviso dela não refazer o /sync. */
  adopt: (view: TableView) => void;
  /** O socket está assinado: os trechos de arrasto chegam aos outros na hora. */
  realtime: boolean;
  /** Por que o tempo real não está ativo (vazio enquanto está, ou enquanto ainda tenta pela primeira vez). */
  realtimeIssue: string;
  /** Envia um trecho do arrasto de um token: amostras `[ms desde t, x, y]` (só visual; sem socket, não faz nada). */
  sendMove: (tokenId: string, t: number, samples: [number, number, number][], end: boolean) => void;
} {
  const rev = useRef(initial.rev);
  const prev = useRef(initial);
  const failures = useRef(0);
  const unchanged = useRef(0);
  const inFlight = useRef(false);
  const queued = useRef(false);
  const socketRef = useRef<WebSocket | null>(null);
  const onMoveRef = useRef(onMove);
  /** Identidade desta aba nos trechos de arrasto: o eco do que ela mesma enviou é ignorado. */
  const clientId = useRef("");
  if (!clientId.current) clientId.current = Math.random().toString(36).slice(2, 12);
  const [live, setLive] = useState(true);
  const [socketConnected, setSocketConnected] = useState(false);
  const [realtimeIssue, setRealtimeIssue] = useState("");

  useEffect(() => { onMoveRef.current = onMove; }, [onMove]);

  const apply = useCallback((next: TableView) => {
    onView(next, prev.current);
    prev.current = next;
    rev.current = next.rev;
  }, [onView]);

  const adopt = useCallback((view: TableView) => {
    if (view.rev >= rev.current) apply(view);
  }, [apply]);

  const syncOnce = useCallback(async () => {
    try {
      const res = await fetch(`/api/campaigns/${id}/sync?rev=${rev.current}`, { cache: "no-store" });
      if (!res.ok) throw new Error("sync");
      const data = await res.json() as { rev: number; online: number[]; view?: TableView };
      failures.current = 0;
      setLive(true);
      if (data.rev < rev.current) return; // resposta mais velha que a visão atual (uma ação própria chegou antes)
      if (data.view) {
        unchanged.current = 0;
        apply({ ...data.view, rev: data.rev });
      } else if (data.rev !== rev.current) {
        unchanged.current = 0;
        rev.current = data.rev;
      } else {
        unchanged.current++;
      }
    } catch {
      failures.current++;
      if (failures.current >= 2) setLive(false);
    }
  }, [id, apply]);

  /** Uma requisição por vez: avisos que chegam durante um /sync viram uma única rodada seguinte. */
  const refresh = useCallback(async () => {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    if (inFlight.current) { queued.current = true; return; }
    inFlight.current = true;
    try {
      do {
        queued.current = false;
        await syncOnce();
      } while (queued.current);
    } finally {
      inFlight.current = false;
    }
  }, [syncOnce]);

  useEffect(() => {
    let socket: WebSocket | null = null;
    let reconnectTimer: number | undefined;
    let heartbeat: number | undefined;
    let closed = false;
    let delay = 1000;
    let neverReady = 0;
    /** O socket não chegou a assinar: pergunta ao servidor o motivo, para aparecer na mesa e no console. */
    const diagnose = async (code: number) => {
      let issue = `O WebSocket foi recusado (código ${code}).`;
      try {
        const res = await fetch(`/api/campaigns/${id}/realtime`, { cache: "no-store" });
        const d = await res.json() as { configured?: boolean; tls?: boolean; redis?: string; vercel?: boolean };
        if (!res.ok) issue = `Diagnóstico indisponível (HTTP ${res.status}).`;
        else if (!d.configured) issue = "UPSTASH_REDIS_URL não está configurada neste deploy.";
        else if (d.redis !== "ok") issue = `O servidor não alcança o Redis (${d.redis}).` + (d.tls ? "" : " A URL não usa TLS (rediss://).");
        else if (!d.vercel) issue = "Este servidor não é a Vercel: o WebSocket da mesa só existe lá.";
        else issue = `Redis ok, mas o WebSocket foi recusado (código ${code}). Confira se o Fluid Compute está habilitado no projeto.`;
      } catch { /* fica a mensagem genérica */ }
      if (closed) return;
      console.warn("[realtime] Sem tempo real, usando polling:", issue);
      setRealtimeIssue(issue);
    };
    const connect = () => {
      if (closed) return;
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const current = new WebSocket(`${protocol}//${window.location.host}/api/campaigns/${id}/socket`);
      let ready = false;
      let lastPong = Date.now(), pingAt = 0;
      socket = current;
      current.addEventListener("open", () => {
        if (closed) { current.close(); return; }
        lastPong = Date.now();
        heartbeat = window.setInterval(() => {
          if (current.readyState !== WebSocket.OPEN) return;
          if (Date.now() - lastPong > PONG_TIMEOUT) { current.close(); return; }
          pingAt = performance.now(); current.send("ping");
        }, HEARTBEAT);
      });
      current.addEventListener("message", (event) => {
        if (event.data === "pong") { lastPong = Date.now(); if (pingAt) { socketStats.rtt = Math.round(performance.now() - pingAt); pingAt = 0; } return; }
        let message: { type?: string; rev?: unknown };
        try { message = JSON.parse(String(event.data)); } catch { return; }
        if (message.type === "ready") {
          // Só aqui a assinatura no Redis existe: antes disso os avisos ainda não chegam.
          ready = true;
          neverReady = 0;
          delay = 1000;
          socketRef.current = current;
          setSocketConnected(true);
          setRealtimeIssue("");
          socketStats.connects++;
          pingAt = performance.now(); current.send("ping"); // mede a ida e volta até o servidor logo de saída
          void refresh();
        } else if (message.type === "change") {
          if (typeof message.rev === "number" && message.rev <= rev.current) return;
          void refresh();
        } else if (message.type === "move") {
          const move = message as MoveSignal;
          if (move.c !== clientId.current) onMoveRef.current?.(move);
        }
      });
      current.addEventListener("error", () => current.close());
      current.addEventListener("close", (event) => {
        if (socket === current) socket = null;
        if (socketRef.current === current) socketRef.current = null;
        if (heartbeat !== undefined) { window.clearInterval(heartbeat); heartbeat = undefined; }
        if (closed) return;
        setSocketConnected(false);
        if (!ready) {
          neverReady++;
          if (neverReady === 1) void diagnose(event.code);
        } else setRealtimeIssue("A conexão de tempo real caiu; reconectando.");
        const wait = neverReady >= GIVE_UP_AFTER ? SLOW_RETRY : delay + Math.random() * 250;
        reconnectTimer = window.setTimeout(connect, wait);
        delay = Math.min(delay * 2, 30_000);
      });
    };
    connect();
    return () => {
      closed = true;
      socketRef.current = null;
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

  const sendMove = useCallback((tokenId: string, t: number, samples: [number, number, number][], end: boolean) => {
    const socket = socketRef.current;
    if (socket?.readyState !== WebSocket.OPEN || !samples.length) return;
    const r = (n: number) => Math.round(n * 100) / 100;
    socket.send(JSON.stringify({ type: "move", id: tokenId, c: clientId.current, n: socketStats.sent++, t: Math.round(t), p: samples.map(([dt, x, y]) => [Math.round(dt), r(x), r(y)]), ...(end ? { end: true } : {}) }));
  }, []);

  return { live, refresh, adopt, sendMove, realtime: socketConnected, realtimeIssue };
}
