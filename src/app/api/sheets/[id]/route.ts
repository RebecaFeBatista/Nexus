import { api, body } from "@/lib/http";
import { all, batch, get, run } from "@/lib/db";
import { compute, normalizeSheet } from "@/lib/rules";
import { HttpError, pushMembers } from "@/lib/mesa";

type Ctx = { params: Promise<{ id: string }> };
const own = async (id: number, userId: number) => {
  const row = await get<{ id: number; data: string }>("SELECT id, data FROM sheets WHERE id = ? AND user_id = ?", id, userId);
  if (!row) throw new HttpError(404, "Ficha não encontrada.");
  return row;
};

export const GET = api<Ctx>(async (_req, user, { params }) => {
  const row = await own(Number((await params).id), user.id);
  return { id: row.id, data: normalizeSheet(JSON.parse(row.data), user.username) };
});

export const PUT = api<Ctx>(async (req, user, { params }) => {
  const id = Number((await params).id);
  await own(id, user.id);
  const s = normalizeSheet((await body(req)).data, user.username);
  const max = compute(s).max; // as regras valem no servidor também
  s.cur = { pv: Math.max(0, Math.min(max.pv, s.cur.pv)), pe: Math.max(0, Math.min(max.pe, s.cur.pe)), san: Math.max(0, Math.min(max.san, s.cur.san)) };
  await run("UPDATE sheets SET data = ?, updated_at = datetime('now') WHERE id = ?", JSON.stringify(s), id);
  for (const m of await all<{ campaign_id: number }>("SELECT campaign_id FROM members WHERE sheet_id = ?", id)) pushMembers(m.campaign_id);
  return { id, data: s };
});

export const DELETE = api<Ctx>(async (_req, user, { params }) => {
  const id = Number((await params).id);
  await own(id, user.id);
  const camps = await all<{ campaign_id: number }>("SELECT campaign_id FROM members WHERE sheet_id = ?", id);
  await batch([{ sql: "UPDATE members SET sheet_id = NULL WHERE sheet_id = ?", args: [id] }, { sql: "DELETE FROM sheets WHERE id = ?", args: [id] }]);
  for (const m of camps) pushMembers(m.campaign_id);
});
