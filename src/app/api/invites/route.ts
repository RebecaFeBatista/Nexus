import { api, body } from "@/lib/http";
import { db } from "@/lib/db";
import { HttpError } from "@/lib/mesa";
import { invitesOf, inviteUser, joinByCode, pendingInvites } from "@/lib/join";

// GET: convites pendentes do usuário; com ?campanha=ID, a lista de convidados (só o mestre).
export const GET = api(async (req, user) => {
  const cid = Number(new URL(req.url).searchParams.get("campanha"));
  if (!cid) return pendingInvites(user.id);
  const c = db().prepare("SELECT owner_id FROM campaigns WHERE id = ?").get(cid) as { owner_id: number } | undefined;
  if (!c || c.owner_id !== user.id) throw new HttpError(403, "Só o mestre vê os convites.");
  return invitesOf(cid);
});

// POST: o mestre convida alguém pelo nome de usuário.
export const POST = api(async (req, user) => {
  const b = await body(req);
  const name = inviteUser(Number(b.campaignId), user, String(b.username ?? ""));
  return { name, invited: invitesOf(Number(b.campaignId)) };
});

// PUT: o convidado aceita ou recusa.
export const PUT = api(async (req, user) => {
  const b = await body(req);
  const cid = Number(b.campaignId);
  const inv = db().prepare("SELECT c.code FROM invites i JOIN campaigns c ON c.id = i.campaign_id WHERE i.campaign_id = ? AND i.user_id = ?").get(cid, user.id) as { code: string } | undefined;
  if (!inv) throw new HttpError(404, "Convite não encontrado.");
  if (!b.accept) { db().prepare("DELETE FROM invites WHERE campaign_id = ? AND user_id = ?").run(cid, user.id); return { id: null }; }
  return { id: joinByCode(inv.code, user) };
});
