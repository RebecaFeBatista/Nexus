import { upgradeWebSocket, type WebSocketData } from "@vercel/functions";
import { api } from "@/lib/http";
import { HttpError, loadCampaign, roleOf } from "@/lib/mesa";
import { realtimeConfigured, subscribeCampaign } from "@/lib/realtime";

type Ctx = { params: Promise<{ id: string }> };

export const runtime = "nodejs";
export const maxDuration = 300;

export const GET = api<Ctx>(async (_req, user, { params }) => {
  const cid = Number((await params).id);
  if (!Number.isSafeInteger(cid) || cid < 1) throw new HttpError(400, "Mesa inválida.");
  const { row } = await loadCampaign(cid);
  await roleOf(row, user.id);
  if (!realtimeConfigured()) return Response.json({ error: "UPSTASH_REDIS_URL não está configurada." }, { status: 503 });

  return upgradeWebSocket(async (socket) => {
    let closed = false;
    let unsubscribe = () => {};
    const cleanup = () => {
      if (closed) return;
      closed = true;
      unsubscribe();
    };

    socket.on("message", (data: WebSocketData) => {
      if (data.toString() === "ping" && socket.readyState === 1) socket.send("pong");
    });
    socket.on("close", cleanup);
    socket.on("error", (error) => {
      console.error("[realtime] WebSocket connection error", error);
      cleanup();
    });

    try {
      const release = await subscribeCampaign(cid, (message) => {
        if (socket.readyState === 1) socket.send(message);
      });
      unsubscribe = release;
      if (closed) release();
      else socket.send(JSON.stringify({ type: "ready" }));
    } catch (error) {
      console.error("[realtime] Campaign subscription failed", error);
      if (socket.readyState === 1) socket.close(1011, "Realtime unavailable");
      cleanup();
    }
  });
});
