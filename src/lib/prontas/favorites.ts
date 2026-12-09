import { all, run } from "../db";
import { HttpError } from "../mesa";
import { READY } from "./fichas";
import { findMission } from "./missoes";

export type ReadyFavoriteKind = "missao" | "ficha";
export type ReadyFavorite = { kind: ReadyFavoriteKind; id: string };

export async function listReadyFavorites(userId: number): Promise<ReadyFavorite[]> {
  return await all<ReadyFavorite>(
    "SELECT kind, item_id AS id FROM ready_favorites WHERE user_id = ? ORDER BY created_at DESC, item_id",
    userId,
  );
}

function validKey(kind: string, id: string): ReadyFavorite {
  const cleanId = id.trim();
  if ((kind !== "missao" && kind !== "ficha") || !cleanId || cleanId.length > 100) {
    throw new HttpError(400, "Favorito inválido.");
  }
  return { kind, id: cleanId };
}

export async function addReadyFavorite(userId: number, kind: string, id: string) {
  const favorite = validKey(kind, id);
  const exists = favorite.kind === "missao"
    ? !!findMission(favorite.id)
    : READY.some((sheet) => sheet.id === favorite.id);
  if (!exists) throw new HttpError(404, "Conteúdo pronto não encontrado.");
  await run("INSERT OR IGNORE INTO ready_favorites (user_id, kind, item_id) VALUES (?, ?, ?)", userId, favorite.kind, favorite.id);
}

export async function removeReadyFavorite(userId: number, kind: string, id: string) {
  const favorite = validKey(kind, id);
  await run("DELETE FROM ready_favorites WHERE user_id = ? AND kind = ? AND item_id = ?", userId, favorite.kind, favorite.id);
}
