import { api, body } from "@/lib/http";
import { runAction } from "@/lib/mesa";

type Ctx = { params: Promise<{ id: string }> };

// Todas as ações da mesa (chat, dados, tokens, combate, pistas...) passam por aqui; o resultado chega a todos por SSE.
export const POST = api<Ctx>(async (req, user, { params }) => ({ ok: true, result: runAction(Number((await params).id), user, await body(req)) ?? null }));
