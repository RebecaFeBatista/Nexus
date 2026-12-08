import { api, body } from "@/lib/http";
import { copyPost, listPosts, publish, removePost, sourcesOf } from "@/lib/posts";

// GET: publicações da comunidade; com ?fontes=1, o que eu tenho para publicar.
export const GET = api(async (req, user) => (new URL(req.url).searchParams.get("fontes") ? await sourcesOf(user.id) : await listPosts(user.id)));
// POST: publica uma ficha, um registro do acervo ou uma aventura (o acervo ligado a uma campanha).
export const POST = api(async (req, user) => await publish(user, await body(req)));
// PUT: copia a publicação para a minha conta.
export const PUT = api(async (req, user) => await copyPost(user, Number((await body(req)).id)));
// DELETE: apaga uma publicação minha.
export const DELETE = api(async (req, user) => { await removePost(user.id, Number(new URL(req.url).searchParams.get("id"))); return { ok: true }; });
