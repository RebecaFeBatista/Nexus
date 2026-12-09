import { upgradeWebSocket } from "@vercel/functions";
import type { RawData } from "ws";
import { api } from "@/lib/http";
import { HttpError, loadCampaign, roleOf } from "@/lib/mesa";
import { publishTokenMove, realtimeConfigured, subscribeCampaign } from "@/lib/realtime";

type Ctx = { params: Promise<{ id: string }> };

export const runtime = "nodejs";
export const maxDuration = 300;

/** Intervalo mínimo entre posições de arrasto aceitas de um mesmo socket. */
const MOVE_INTERVAL = 40;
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
      // Posição de um token sendo arrastado. É só visual e não altera a mesa: quem recebe confere,
      // pelo `by` carimbado aqui, se o remetente pode mover aquele token. A posição final vai pela rota de ação.
      const now = Date.now();
      if (text.length > 200 || now - lastMove < MOVE_INTERVAL) return;
      let move: { type?: unknown; id?: unknown; x?: unknown; y?: unknown };
      try { move = JSON.parse(text); } catch { return; }
      if (!move || move.type !== "move" || typeof move.id !== "string" || !move.id || move.id.length > 64) return;
      if (typeof move.x !== "number" || typeof move.y !== "number" || !Number.isFinite(move.x) || !Number.isFinite(move.y)) return;
      lastMove = now;
      const clamp = (n: number) => Math.min(98, Math.max(2, n));
      publishTokenMove(cid, { id: move.id, x: clamp(move.x), y: clamp(move.y), by: user.id });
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
