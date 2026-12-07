// Acervo do mestre no banco. Só no servidor.
import { db } from "./db";
import { HttpError } from "./mesa";
import { cleanData, toThreat, VAULT_KINDS, type VaultItem, type VaultKind } from "./acervo";

type Row = { id: number; kind: VaultKind; name: string; data: string };
const toItem = (r: Row): VaultItem => ({ id: r.id, kind: r.kind, name: r.name, data: cleanData(r.kind, JSON.parse(r.data)) });
const kindOf = (v: unknown): VaultKind | null => ((VAULT_KINDS as readonly string[]).includes(String(v)) ? (String(v) as VaultKind) : null);

export function vaultOf(userId: number, kind?: unknown): VaultItem[] {
  const k = kindOf(kind);
  const rows = (k ? db().prepare("SELECT id, kind, name, data FROM vault WHERE user_id = ? AND kind = ? ORDER BY name COLLATE NOCASE").all(userId, k)
    : db().prepare("SELECT id, kind, name, data FROM vault WHERE user_id = ? ORDER BY name COLLATE NOCASE").all(userId)) as Row[];
  return rows.map(toItem);
}
export const customThreats = (userId: number) => vaultOf(userId, "ameaca").map(toThreat);

/** Cria (sem id) ou atualiza (com id) um registro do acervo do usuário. */
export function saveVault(userId: number, b: Record<string, unknown>): VaultItem {
  const name = String(b.name ?? "").trim().slice(0, 80);
  if (!name) throw new HttpError(400, "Dê um nome.");
  if (b.id) {
    const row = db().prepare("SELECT id, kind, name, data FROM vault WHERE id = ? AND user_id = ?").get(Number(b.id), userId) as Row | undefined;
    if (!row) throw new HttpError(404, "Não encontrado no seu acervo.");
    const data = cleanData(row.kind, b.data);
    db().prepare("UPDATE vault SET name = ?, data = ? WHERE id = ?").run(name, JSON.stringify(data), row.id);
    return { id: row.id, kind: row.kind, name, data };
  }
  const kind = kindOf(b.kind);
  if (!kind) throw new HttpError(400, "Tipo inválido.");
  const data = cleanData(kind, b.data);
  if (kind === "mapa" && !data.img) throw new HttpError(400, "Envie a imagem do mapa.");
  if ((db().prepare("SELECT COUNT(*) n FROM vault WHERE user_id = ?").get(userId) as { n: number }).n >= 500) throw new HttpError(400, "Seu acervo chegou ao limite de 500 registros.");
  const info = db().prepare("INSERT INTO vault (user_id, kind, name, data) VALUES (?,?,?,?)").run(userId, kind, name, JSON.stringify(data));
  return { id: Number(info.lastInsertRowid), kind, name, data };
}
export function removeVault(userId: number, id: number) {
  db().prepare("DELETE FROM vault WHERE id = ? AND user_id = ?").run(id, userId);
}
