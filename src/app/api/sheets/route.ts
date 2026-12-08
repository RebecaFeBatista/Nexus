import { api, body } from "@/lib/http";
import { all, run } from "@/lib/db";
import { compute, newSheet, normalizeSheet } from "@/lib/rules";
import { HttpError } from "@/lib/mesa";
import { readySheet } from "@/lib/prontas/fichas";

// RF02 — criação e armazenamento de fichas
export const GET = api(async (_req, user) => {
  const rows = await all<{ id: number; data: string; updated_at: string }>("SELECT id, data, updated_at FROM sheets WHERE user_id = ? ORDER BY updated_at DESC", user.id);
  return rows.map((r) => ({ id: r.id, data: normalizeSheet(JSON.parse(r.data), user.username) }));
});

export const POST = api(async (req, user) => {
  const b = await body(req);
  // "pronta": copia uma ficha pronta do catálogo para as fichas do usuário
  const ready = b.pronta ? readySheet(String(b.pronta), user.username) : null;
  if (b.pronta && !ready) throw new HttpError(404, "Ficha pronta não encontrada.");
  const s = ready ?? (b.data ? normalizeSheet(b.data, user.username) : newSheet(user.username));
  s.cur = { ...compute(s).max };
  const info = await run("INSERT INTO sheets (user_id, data) VALUES (?, ?)", user.id, JSON.stringify(s));
  return { id: info.lastId };
});
