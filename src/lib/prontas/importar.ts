// Copia o material de uma missão pronta para o acervo do usuário e, se pedido, para dentro de uma campanha. Só no servidor.
import { randomFileId } from "@/lib/files";
import { all, batch, run } from "../db";
import { HttpError, type TableState } from "../mesa";
import { cleanData, type VaultKind } from "../acervo";
import type { Mission } from "./missoes";

const key = (kind: string, name: string) => kind + "\n" + name.slice(0, 80).toLowerCase();

/** Quantos registros da missão já estão no acervo do usuário (mesmo tipo e nome). */
export async function missionInVault(userId: number, m: Mission) {
  const have = new Set((await all<{ kind: string; name: string }>("SELECT kind, name FROM vault WHERE user_id = ?", userId)).map((h) => key(h.kind, h.name)));
  return m.entries.filter((e) => have.has(key(e.kind, e.name))).length;
}

/**
 * Põe no acervo o que ainda não está lá (o que já existe é mantido como está).
 * Com `campId`, liga os registros da missão a essa campanha, inclusive os que já existiam.
 */
export async function importMission(userId: number, m: Mission, campId?: number) {
  const rows = await all<{ id: number; kind: VaultKind; name: string; data: string }>("SELECT id, kind, name, data FROM vault WHERE user_id = ?", userId);
  const byKey = new Map(rows.map((r) => [key(r.kind, r.name), r]));
  const fresh = m.entries.filter((e) => !byKey.has(key(e.kind, e.name)));
  if (rows.length + fresh.length > 500) throw new HttpError(400, "Não cabe: seu acervo tem limite de 500 registros.");
  const stmts = fresh.map((e) => ({ sql: "INSERT INTO vault (user_id, kind, name, data) VALUES (?,?,?,?)", args: [userId, e.kind, e.name.slice(0, 80), JSON.stringify(cleanData(e.kind, { ...e.data, camps: campId ? [campId] : [] }))] as unknown[] }));
  if (campId) for (const e of m.entries) {
    const r = byKey.get(key(e.kind, e.name));
    if (!r) continue;
    const d = cleanData(r.kind, JSON.parse(r.data));
    if (!d.camps.includes(campId)) stmts.push({ sql: "UPDATE vault SET data = ? WHERE id = ?", args: [JSON.stringify({ ...d, camps: [...d.camps, campId] }), r.id] });
  }
  if (stmts.length) await batch(stmts);
  return { added: fresh.length, kept: m.entries.length - fresh.length };
}

/** Deixa a campanha pronta para jogar a missão: mapas na cena, NPCs e documentos na biblioteca e pistas (tudo só para o mestre). */
export async function fillCampaign(campId: number, m: Mission, state: TableState) {
  state.scene.maps = m.maps.map(([f, name]) => ({ src: m.dir + f + ".webp", name }));
  state.scene.map = state.scene.maps[0]?.src ?? state.scene.map;
  const lib = m.entries.filter((e) => e.kind === "npc" || e.kind === "item");
  await batch([
    { sql: "UPDATE campaigns SET state = ? WHERE id = ?", args: [JSON.stringify(state), campId] },
    ...lib.map((e) => ({ sql: "INSERT INTO library (campaign_id, tab, name, meta, img, notes) VALUES (?,?,?,?,?,?)", args: [campId, e.kind === "npc" ? "npcs" : "itens", e.name.slice(0, 80), (e.data.desc || "").slice(0, 2000), e.data.img ?? null, (e.data.notes || "").slice(0, 4000)] as unknown[] })),
    ...m.pistas.map((p) => ({ sql: "INSERT INTO clues (campaign_id, kind, text, by_name, vis) VALUES (?,?,?,?,?)", args: [campId, p.clue === "principal" ? "principal" : "complementar", (p.name + ": " + p.desc).slice(0, 1000), null, "gm"] as unknown[] })),
  ]);
}

/** Guarda a capa da missão como arquivo do usuário, para servir de capa da campanha. Sem capa se o arquivo não puder ser lido. */
export async function missionCover(userId: number, m: Mission, origin: string): Promise<number | null> {
  try {
    const res = await fetch(origin + m.dir + (m.cover ?? m.maps[0][0]) + ".webp");
    if (!res.ok) return null;
    const id = randomFileId();
    await run("INSERT INTO files (id, user_id, mime, data) VALUES (?,?,?,?)", id, userId, "image/webp", new Uint8Array(await res.arrayBuffer()));
    return id;
  } catch { return null; }
}
