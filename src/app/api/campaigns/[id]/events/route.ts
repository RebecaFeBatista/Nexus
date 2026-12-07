import { getUser } from "@/lib/auth";
import { subscribe } from "@/lib/bus";
import { HttpError, loadCampaign, pushPresence, roleOf } from "@/lib/mesa";

export const dynamic = "force-dynamic";

// Tempo real da mesa por Server-Sent Events.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return new Response("401", { status: 401 });
  const cid = Number((await params).id);
  let isMaster = false;
  try {
    isMaster = roleOf(loadCampaign(cid).row, user.id) === "master";
  } catch (e) {
    return new Response(e instanceof HttpError ? e.message : "erro", { status: e instanceof HttpError ? e.status : 500 });
  }
  const enc = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(ctrl) {
      const send = (event: string, data: unknown) => ctrl.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      const off = subscribe(cid, { userId: user.id, isMaster, send });
      const beat = setInterval(() => { try { ctrl.enqueue(enc.encode(": ping\n\n")); } catch { cleanup(); } }, 20000);
      let closed = false;
      cleanup = () => {
        if (closed) return;
        closed = true; clearInterval(beat); off(); pushPresence(cid);
        try { ctrl.close(); } catch { /* já fechado */ }
      };
      req.signal.addEventListener("abort", cleanup);
      send("hello", { ok: true });
      pushPresence(cid);
    },
    cancel() { cleanup(); },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" } });
}
