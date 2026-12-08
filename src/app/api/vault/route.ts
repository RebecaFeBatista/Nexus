import { api, body } from "@/lib/http";
import { removeVault, saveVault, vaultOf } from "@/lib/vault";

// Acervo do mestre: NPCs, ameaças, itens, pistas e mapas personalizados, guardados na conta.
export const GET = api(async (req, user) => { const q = new URL(req.url).searchParams; return await vaultOf(user.id, q.get("kind") ?? undefined, Number(q.get("camp")) || undefined); });
export const POST = api(async (req, user) => await saveVault(user.id, await body(req)));
export const DELETE = api(async (req, user) => { await removeVault(user.id, Number(new URL(req.url).searchParams.get("id"))); return { ok: true }; });
