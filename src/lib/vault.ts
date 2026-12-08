// Acervo do mestre no banco. Só no servidor.
import { all, get, run } from "./db";
import { HttpError } from "./mesa";
import { cleanData, inCamp, isAudioKind, toThreat, VAULT_KINDS, type VaultItem, type VaultKind } from "./acervo";

type Row = { id: number; kind: VaultKind; name: string; data: string };
const toItem = (r: Row): VaultItem => ({ id: r.id, kind: r.kind, name: r.name, data: cleanData(r.kind, JSON.parse(r.data)) });
const kindOf = (v: unknown): VaultKind | null => ((VAULT_KINDS as readonly string[]).includes(String(v)) ? (String(v) as VaultKind) : null);

export async function vaultOf(userId: number, kind?: unknown, campId?: number): Promise<VaultItem[]> {
  if (campId) return (await vaultOf(userId, kind)).filter((it) => inCamp(it, campId));
  const k = kindOf(kind);
  const rows = k ? await all<Row>("SELECT id, kind, name, data FROM vault WHERE user_id = ? AND kind = ? ORDER BY name COLLATE NOCASE", userId, k)
    : await all<Row>("SELECT id, kind, name, data FROM vault WHERE user_id = ? ORDER BY name COLLATE NOCASE", userId);
  return rows.map(toItem);
}
export const customThreats = async (userId: number) => (await vaultOf(userId, "ameaca")).map(toThreat);

/** Cria (sem id) ou atualiza (com id) um registro do acervo do usuário. */
export async function saveVault(userId: number, b: Record<string, unknown>): Promise<VaultItem> {
  const name = String(b.name ?? "").trim().slice(0, 80);
  if (!name) throw new HttpError(400, "Dê um nome.");
  if (b.id) {
    const row = await get<Row>("SELECT id, kind, name, data FROM vault WHERE id = ? AND user_id = ?", Number(b.id), userId);
    if (!row) throw new HttpError(404, "Não encontrado no seu acervo.");
    const data = cleanData(row.kind, b.data);
    if (isAudioKind(row.kind) && !data.audio) throw new HttpError(400, "Envie o arquivo de áudio.");
    await run("UPDATE vault SET name = ?, data = ? WHERE id = ?", name, JSON.stringify(data), row.id);
    return { id: row.id, kind: row.kind, name, data };
  }
  const kind = kindOf(b.kind);
  if (!kind) throw new HttpError(400, "Tipo inválido.");
  const data = cleanData(kind, b.data);
  if (kind === "mapa" && !data.img) throw new HttpError(400, "Envie a imagem do mapa.");
  if (isAudioKind(kind) && !data.audio) throw new HttpError(400, "Envie o arquivo de áudio.");
  if ((await get<{ n: number }>("SELECT COUNT(*) n FROM vault WHERE user_id = ?", userId))!.n >= 500) throw new HttpError(400, "Seu acervo chegou ao limite de 500 registros.");
  const info = await run("INSERT INTO vault (user_id, kind, name, data) VALUES (?,?,?,?)", userId, kind, name, JSON.stringify(data));
  return { id: info.lastId, kind, name, data };
}
export async function removeVault(userId: number, id: number) {
  await run("DELETE FROM vault WHERE id = ? AND user_id = ?", id, userId);
}
