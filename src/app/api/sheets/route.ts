import { api, body } from "@/lib/http";
import { all, run } from "@/lib/db";
import { compute, newSheet, normalizeSheet } from "@/lib/rules";

// RF02 — criação e armazenamento de fichas
export const GET = api(async (_req, user) => {
  const rows = await all<{ id: number; data: string; updated_at: string }>("SELECT id, data, updated_at FROM sheets WHERE user_id = ? ORDER BY updated_at DESC", user.id);
  return rows.map((r) => ({ id: r.id, data: normalizeSheet(JSON.parse(r.data), user.username) }));
});

export const POST = api(async (req, user) => {
  const b = await body(req);
  const s = b.data ? normalizeSheet(b.data, user.username) : newSheet(user.username);
  s.cur = { ...compute(s).max };
  const info = await run("INSERT INTO sheets (user_id, data) VALUES (?, ?)", user.id, JSON.stringify(s));
  return { id: info.lastId };
});
