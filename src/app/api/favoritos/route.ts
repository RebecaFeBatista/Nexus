import { api, body } from "@/lib/http";
import { addFavorite, listFavoritePosts, removeFavorite } from "@/lib/posts";
import { addReadyFavorite, listReadyFavorites, removeReadyFavorite } from "@/lib/prontas/favorites";

export const GET = api(async (_req, user) => ({
  posts: await listFavoritePosts(user.id),
  ready: await listReadyFavorites(user.id),
}));
export const POST = api(async (req, user) => {
  const b = await body(req), kind = String(b.kind ?? "post"), id = String(b.id ?? "");
  if (kind === "post") await addFavorite(user.id, Number(id));
  else await addReadyFavorite(user.id, kind, id);
  return { ok: true };
});
export const DELETE = api(async (req, user) => {
  const p = new URL(req.url).searchParams, kind = p.get("kind") ?? "post", id = p.get("id") ?? "";
  if (kind === "post") await removeFavorite(user.id, Number(id));
  else await removeReadyFavorite(user.id, kind, id);
  return { ok: true };
});