import { api, body } from "@/lib/http";
import { removeVault, saveVault, vaultOf } from "@/lib/vault";

// Acervo do mestre: NPCs, ameaças, itens, pistas e mapas personalizados, guardados na conta.
export const GET = api(async (req, user) => vaultOf(user.id, new URL(req.url).searchParams.get("kind") ?? undefined));
export const POST = api(async (req, user) => saveVault(user.id, await body(req)));
export const DELETE = api(async (req, user) => { removeVault(user.id, Number(new URL(req.url).searchParams.get("id"))); return { ok: true }; });
