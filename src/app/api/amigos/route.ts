import { api, body } from "@/lib/http";
import { circle, follow, friendsOnline, markSeen, newFollowers, removeFollower, searchPeople, touch, unfollow } from "@/lib/social";

// GET: minhas ligações; ?q= busca pessoas; ?novos=1 quem começou a me seguir (sino).
export const GET = api(async (req, user) => {
  const p = new URL(req.url).searchParams;
  // chamada do cabeçalho (a cada minuto): também serve de sinal de que estou online
  if (p.get("novos")) { await touch(user.id); return { novos: await newFollowers(user.id), online: await friendsOnline(user.id) }; }
  if (p.get("q") !== null) return await searchPeople(user.id, p.get("q") || "");
  return await circle(user.id);
});
// POST: seguir alguém pelo nome de usuário.
export const POST = api(async (req, user) => { await follow(user.id, String((await body(req)).username ?? "")); return { ok: true }; });
// PUT: marca os novos seguidores como vistos.
export const PUT = api(async (_req, user) => { await markSeen(user.id); return { ok: true }; });
// DELETE: deixar de seguir (?username=) ou tirar um seguidor (?seguidor=).
export const DELETE = api(async (req, user) => {
  const p = new URL(req.url).searchParams;
  if (p.get("seguidor")) await removeFollower(user.id, p.get("seguidor")!);
  else await unfollow(user.id, p.get("username") || "");
  return { ok: true };
});
