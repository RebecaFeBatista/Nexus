import { upgradeWebSocket } from "@vercel/functions";
import type { RawData } from "ws";
import { api } from "@/lib/http";
import { HttpError, loadCampaign, roleOf } from "@/lib/mesa";
import { publishTokenMove, realtimeConfigured, subscribeCampaign } from "@/lib/realtime";

type Ctx = { params: Promise<{ id: string }> };

export const runtime = "nodejs";
export const maxDuration = 300;

/** Intervalo mínimo entre trechos de arrasto aceitos de um mesmo socket (o cliente envia a cada ~45ms). */
const MOVE_INTERVAL = 15;
/** Amostras por trecho e tamanho máximo da mensagem. */
const MOVE_SAMPLES = 32, MOVE_BYTES = 1500;
const OPEN = 1;

export const GET = api<Ctx>(async (_req, user, { params }) => {
  const cid = Number((await params).id);
  if (!Number.isSafeInteger(cid) || cid < 1) throw new HttpError(400, "Mesa inválida.");
  const { row } = await loadCampaign(cid);
  await roleOf(row, user.id);
  if (!realtimeConfigured()) return Response.json({ error: "UPSTASH_REDIS_URL não está configurada." }, { status: 503 });

  return upgradeWebSocket(async (socket) => {
    let closed = false;
    let lastMove = 0;
    let unsubscribe = () => {};
    const cleanup = () => {
      if (closed) return;
      closed = true;
      unsubscribe();
    };

    socket.on("message", (data: RawData) => {
      if (socket.readyState !== OPEN) return;
      const text = data.toString();
      if (text === "ping") { socket.send("pong"); return; }
      // Trecho do arrasto de um token. É só visual e não altera a mesa: quem recebe confere, pelo `by`
      // carimbado aqui, se o remetente pode mover aquele token. A posição final vai pela rota de ação.
      const now = Date.now();
      if (text.length > MOVE_BYTES) return;
      let move: { type?: unknown; id?: unknown; t?: unknown; p?: unknown; end?: unknown; c?: unknown };
      try { move = JSON.parse(text); } catch { return; }
      if (!move || move.type !== "move" || typeof move.id !== "string" || !move.id || move.id.length > 64) return;
      // o trecho final (token solto) sempre passa: sem ele quem assiste fica esperando o resto do movimento
      if (!move.end && now - lastMove < MOVE_INTERVAL) return;
      const num = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
      if (!num(move.t) || !Array.isArray(move.p) || !move.p.length || move.p.length > MOVE_SAMPLES) return;
      const clamp = (n: number) => Math.min(98, Math.max(2, n));
      const p: [number, number, number][] = [];
      for (const s of move.p) {
        if (!Array.isArray(s) || s.length !== 3 || !num(s[0]) || !num(s[1]) || !num(s[2]) || s[0] < 0 || s[0] > 5000) return;
        p.push([s[0], clamp(s[1]), clamp(s[2])]);
      }
      lastMove = now;
      const c = typeof move.c === "string" && /^[a-z0-9]{1,16}$/.test(move.c) ? move.c : undefined;
      publishTokenMove(cid, { id: move.id, t: move.t, p, ...(move.end ? { end: true } : {}), ...(c ? { c } : {}), by: user.id });
    });
    socket.on("close", cleanup);
    socket.on("error", (error) => {
      console.error("[realtime] WebSocket connection error", error);
      cleanup();
    });

    try {
      const release = await subscribeCampaign(
        cid,
        (message) => { if (socket.readyState === OPEN) socket.send(message); },
        // O Redis caiu: fecha para o cliente voltar ao polling rápido e reconectar.
        () => { if (socket.readyState === OPEN) socket.close(1013, "Realtime unavailable"); },
      );
      unsubscribe = release;
      if (closed) release();
      else if (socket.readyState === OPEN) socket.send(JSON.stringify({ type: "ready" }));
    } catch (error) {
      console.error("[realtime] Campaign subscription failed", error);
      if (socket.readyState === OPEN) socket.close(1011, "Realtime unavailable");
      cleanup();
    }
  });
});
