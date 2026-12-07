import { api, body } from "@/lib/http";
import { db } from "@/lib/db";
import { compute, normalizeSheet } from "@/lib/rules";
import { HttpError, pushMembers } from "@/lib/mesa";

type Ctx = { params: Promise<{ id: string }> };
const own = (id: number, userId: number) => {
  const row = db().prepare("SELECT id, data FROM sheets WHERE id = ? AND user_id = ?").get(id, userId) as { id: number; data: string } | undefined;
  if (!row) throw new HttpError(404, "Ficha não encontrada.");
  return row;
};

export const GET = api<Ctx>(async (_req, user, { params }) => {
  const row = own(Number((await params).id), user.id);
  return { id: row.id, data: normalizeSheet(JSON.parse(row.data), user.username) };
});

export const PUT = api<Ctx>(async (req, user, { params }) => {
  const id = Number((await params).id);
  own(id, user.id);
  const s = normalizeSheet((await body(req)).data, user.username);
  const max = compute(s).max; // as regras valem no servidor também
  s.cur = { pv: Math.max(0, Math.min(max.pv, s.cur.pv)), pe: Math.max(0, Math.min(max.pe, s.cur.pe)), san: Math.max(0, Math.min(max.san, s.cur.san)) };
  db().prepare("UPDATE sheets SET data = ?, updated_at = datetime('now') WHERE id = ?").run(JSON.stringify(s), id);
  for (const m of db().prepare("SELECT campaign_id FROM members WHERE sheet_id = ?").all(id) as { campaign_id: number }[]) pushMembers(m.campaign_id);
  return { id, data: s };
});

export const DELETE = api<Ctx>(async (_req, user, { params }) => {
  const id = Number((await params).id);
  own(id, user.id);
  db().prepare("DELETE FROM sheets WHERE id = ?").run(id);
});
