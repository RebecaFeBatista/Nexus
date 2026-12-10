import { api } from "@/lib/http";
import { HttpError, loadCampaign, roleOf } from "@/lib/mesa";
import { realtimeStatus } from "@/lib/realtime";

type Ctx = { params: Promise<{ id: string }> };

export const runtime = "nodejs";

/** Diagnóstico do tempo real da mesa: diz por que o socket não está ativo (variável ausente, Redis fora do ar). */
export const GET = api<Ctx>(async (_req, user, { params }) => {
  const cid = Number((await params).id);
  if (!Number.isSafeInteger(cid) || cid < 1) throw new HttpError(400, "Mesa inválida.");
  const { row } = await loadCampaign(cid);
  await roleOf(row, user.id);
  return { ...(await realtimeStatus()), vercel: !!process.env.VERCEL, region: process.env.VERCEL_REGION ?? null };
});
