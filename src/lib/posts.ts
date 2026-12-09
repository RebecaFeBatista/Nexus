// Publicações da Comunidade: fichas, registros do acervo e aventuras (o acervo de uma campanha) que um usuário
// compartilha e os outros copiam para a própria conta. A publicação guarda uma cópia do momento em que foi feita. Só no servidor.
import { all, batch, get, run } from "./db";
import type { User } from "./auth";
import { HttpError, defaultCampData, type CampData } from "./mesa";
import { cleanData, isAudioKind, VAULT_KINDS, type VaultData, type VaultKind } from "./acervo";
import { compute, normalizeSheet, portraitUrl, type Sheet } from "./rules";

export const POST_KINDS = ["aventura", "ficha", "mapa", "npc", "ameaca", "item", "pista"] as const;
export type PostKind = (typeof POST_KINDS)[number];
type Entry = { kind: VaultKind; name: string; data: VaultData };
type Adventure = { synopsis: string; nex: number; cover: number | null; items: Entry[] };
export type PostCard = { id: number; kind: PostKind; name: string; desc: string; author: string; mine: boolean; favorite: boolean; copies: number; img: string | null; meta: string; at: string };
export type Sources = { sheets: { id: number; name: string }[]; camps: { id: number; name: string; n: number }[]; vault: { id: number; kind: string; name: string }[] };

type Row = { id: number; user_id: number; kind: PostKind; name: string; descr: string; data: string; copies: number; created_at: string; author: string; favorite?: number | boolean };
const shareable = (k: string): k is VaultKind => (VAULT_KINDS as readonly string[]).includes(k) && !isAudioKind(k);
const count = (n: number, one: string, many: string) => n + " " + (n === 1 ? one : many);

function card(r: Row, userId: number): PostCard {
  const d = JSON.parse(r.data);
  let img: string | null = null, meta = "";
  if (r.kind === "ficha") { const s = normalizeSheet(d); img = portraitUrl(s.portrait); meta = [s.classe || "Sem classe", s.trilha, "NEX " + s.nex + "%"].filter(Boolean).join(" · "); }
  else if (r.kind === "aventura") {
    const a = d as Adventure, by = (k: string) => a.items.filter((i) => i.kind === k).length;
    img = a.cover ? "/api/files/" + a.cover : a.items.find((i) => i.kind === "mapa")?.data.img ?? null;
    meta = ["NEX " + a.nex + "%", by("mapa") && count(by("mapa"), "mapa", "mapas"), by("npc") && count(by("npc"), "NPC", "NPCs"), by("ameaca") && count(by("ameaca"), "ameaça", "ameaças"), by("pista") && count(by("pista"), "pista", "pistas"), by("item") && count(by("item"), "item", "itens")].filter(Boolean).join(" · ");
  } else { const v = cleanData(r.kind as VaultKind, d); img = v.img; meta = r.kind === "ameaca" && v.stats ? `VD ${v.stats.vd} · PV ${v.stats.pv} · Defesa ${v.stats.def}` : v.el || ""; }
  return { id: r.id, kind: r.kind, name: r.name, desc: r.descr, author: r.author, mine: r.user_id === userId, favorite: Boolean(r.favorite), copies: r.copies, img, meta, at: r.created_at };
}

export async function listPosts(userId: number): Promise<PostCard[]> {
  return (await all<Row>(
    `SELECT p.*, u.username AS author, EXISTS(SELECT 1 FROM favorites f WHERE f.user_id = ? AND f.post_id = p.id) AS favorite
     FROM posts p JOIN users u ON u.id = p.user_id ORDER BY p.id DESC LIMIT 300`
  , userId)).map((r) => card(r, userId));
}

export async function listFavoritePosts(userId: number): Promise<PostCard[]> {
  return (await all<Row>(
    `SELECT p.*, u.username AS author, 1 AS favorite FROM favorites f
     JOIN posts p ON p.id = f.post_id JOIN users u ON u.id = p.user_id
     WHERE f.user_id = ? ORDER BY f.created_at DESC, f.post_id DESC`
  , userId)).map((r) => card(r, userId));
}

function validPostId(id: number) {
  if (!Number.isSafeInteger(id) || id < 1) throw new HttpError(400, "Publicação inválida.");
  return id;
}

export async function addFavorite(userId: number, id: number) {
  const postId = validPostId(id);
  if (!await get("SELECT 1 FROM posts WHERE id = ?", postId)) throw new HttpError(404, "Publicação não encontrada.");
  await run("INSERT OR IGNORE INTO favorites (user_id, post_id) VALUES (?, ?)", userId, postId);
}

export async function removeFavorite(userId: number, id: number) {
  await run("DELETE FROM favorites WHERE user_id = ? AND post_id = ?", userId, validPostId(id));
}

/** O que o usuário tem para publicar. */
export async function sourcesOf(userId: number): Promise<Sources> {
  const sheets = (await all<{ id: number; data: string }>("SELECT id, data FROM sheets WHERE user_id = ? ORDER BY updated_at DESC", userId)).map((s) => ({ id: s.id, name: normalizeSheet(JSON.parse(s.data)).name || "Agente sem nome" }));
  const vault = (await all<{ id: number; kind: string; name: string; data: string }>("SELECT id, kind, name, data FROM vault WHERE user_id = ? ORDER BY name COLLATE NOCASE", userId)).filter((v) => shareable(v.kind));
  const camps = (await all<{ id: number; name: string }>("SELECT id, name FROM campaigns WHERE owner_id = ? ORDER BY id DESC", userId))
    .map((c) => ({ ...c, n: vault.filter((v) => cleanData(v.kind as VaultKind, JSON.parse(v.data)).camps.includes(c.id)).length }));
  return { sheets, camps, vault: vault.map(({ id, kind, name }) => ({ id, kind, name })) };
}

export async function publish(user: User, b: Record<string, unknown>): Promise<PostCard> {
  const kind = String(b.kind), src = Number(b.source), descr = String(b.desc ?? "").trim().slice(0, 600);
  if ((await get<{ n: number }>("SELECT COUNT(*) AS n FROM posts WHERE user_id = ?", user.id))!.n >= 60) throw new HttpError(400, "Você chegou ao limite de 60 publicações. Apague alguma para publicar outra.");
  let name = "", data: unknown, k: PostKind;
  if (kind === "ficha") {
    const row = await get<{ data: string }>("SELECT data FROM sheets WHERE id = ? AND user_id = ?", src, user.id);
    if (!row) throw new HttpError(404, "Ficha não encontrada.");
    const s = normalizeSheet(JSON.parse(row.data));
    s.player = ""; s.cur = { ...compute(s).max };
    name = s.name || "Agente sem nome"; data = s; k = "ficha";
  } else if (kind === "aventura") {
    const c = await get<{ name: string; data: string }>("SELECT name, data FROM campaigns WHERE id = ? AND owner_id = ?", src, user.id);
    if (!c) throw new HttpError(404, "Campanha não encontrada.");
    const d = { ...defaultCampData(), ...JSON.parse(c.data) } as CampData;
    const items = (await all<{ kind: string; name: string; data: string }>("SELECT kind, name, data FROM vault WHERE user_id = ? ORDER BY kind, name COLLATE NOCASE", user.id))
      .filter((v) => shareable(v.kind)).map((v) => ({ kind: v.kind as VaultKind, name: v.name, data: cleanData(v.kind as VaultKind, JSON.parse(v.data)) })).filter((v) => v.data.camps.includes(src))
      .map((v): Entry => ({ ...v, data: { ...v.data, camps: [] } }));
    if (!items.length) throw new HttpError(400, "Essa campanha ainda não tem nada do acervo ligado a ela. No acervo, marque a campanha nos mapas, NPCs, ameaças e pistas da aventura.");
    name = c.name; k = "aventura";
    data = { synopsis: d.synopsis, nex: d.nex, cover: d.cover, items } satisfies Adventure;
  } else {
    const v = await get<{ kind: string; name: string; data: string }>("SELECT kind, name, data FROM vault WHERE id = ? AND user_id = ?", src, user.id);
    if (!v || !shareable(v.kind)) throw new HttpError(404, "Registro do acervo não encontrado.");
    name = v.name; k = v.kind as PostKind; data = { ...cleanData(v.kind, JSON.parse(v.data)), camps: [] };
  }
  const info = await run("INSERT INTO posts (user_id, kind, name, descr, data) VALUES (?,?,?,?,?)", user.id, k, name.slice(0, 80), descr, JSON.stringify(data));
  return card((await get<Row>("SELECT p.*, u.username AS author FROM posts p JOIN users u ON u.id = p.user_id WHERE p.id = ?", info.lastId))!, user.id);
}

/** Copia a publicação para a conta de quem pediu. Devolve para onde ir e o que entrou. */
export async function copyPost(user: User, id: number): Promise<{ href: string; note: string }> {
  const p = await get<{ kind: PostKind; name: string; data: string }>("SELECT kind, name, data FROM posts WHERE id = ?", id);
  if (!p) throw new HttpError(404, "Essa publicação não existe mais.");
  const d = JSON.parse(p.data);
  let out: { href: string; note: string };
  if (p.kind === "ficha") {
    const s: Sheet = normalizeSheet(d, user.username);
    s.player = user.username; s.cur = { ...compute(s).max };
    const info = await run("INSERT INTO sheets (user_id, data) VALUES (?, ?)", user.id, JSON.stringify(s));
    out = { href: "/fichas/" + info.lastId, note: "Ficha copiada." };
  } else {
    const items: Entry[] = p.kind === "aventura" ? (d as Adventure).items : [{ kind: p.kind as VaultKind, name: p.name, data: d }];
    const have = await all<{ kind: string; name: string }>("SELECT kind, name FROM vault WHERE user_id = ?", user.id);
    const seen = new Set(have.map((h) => h.kind + "\n" + h.name.toLowerCase()));
    const fresh = items.filter((e) => shareable(e.kind) && !seen.has(e.kind + "\n" + e.name.slice(0, 80).toLowerCase()));
    if (have.length + fresh.length > 500) throw new HttpError(400, "Não cabe: seu acervo tem limite de 500 registros.");
    if (fresh.length) await batch(fresh.map((e) => ({ sql: "INSERT INTO vault (user_id, kind, name, data) VALUES (?,?,?,?)", args: [user.id, e.kind, e.name.slice(0, 80), JSON.stringify({ ...cleanData(e.kind, e.data), camps: [] })] })));
    out = { href: "/acervo?aba=" + (p.kind === "aventura" ? "mapa" : p.kind), note: fresh.length ? `${count(fresh.length, "registro entrou", "registros entraram")} no seu acervo.` : "Você já tinha tudo isso no acervo." };
  }
  await run("UPDATE posts SET copies = copies + 1 WHERE id = ?", id);
  return out;
}

export async function removePost(userId: number, id: number) { await run("DELETE FROM posts WHERE id = ? AND user_id = ?", id, userId); }
