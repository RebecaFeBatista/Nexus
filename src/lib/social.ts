// Amizades: seguir é livre (sem aprovação); quando os dois se seguem, são amigos. Só no servidor.
import { all, get, run } from "./db";
import { HttpError } from "./mesa";

export type Person = { username: string; avatar: string | null; /** Eu sigo essa pessoa. */ following: boolean; /** Essa pessoa me segue. */ follower: boolean;
  /** Só para amigos (os dois se seguem): está com o Nexus aberto / está numa mesa agora. */
  online: boolean; playing: boolean };
type Row = { username: string; avatar: string | null; following: number; follower: number; online: number; playing: number };
const NOW = "(CAST(strftime('%s','now') AS INTEGER) * 1000)";
const SEL = `SELECT u.username, u.avatar,
  EXISTS(SELECT 1 FROM follows f WHERE f.follower_id = ?1 AND f.followed_id = u.id) AS following,
  EXISTS(SELECT 1 FROM follows f WHERE f.follower_id = u.id AND f.followed_id = ?1) AS follower,
  EXISTS(SELECT 1 FROM online o WHERE o.user_id = u.id AND o.seen_at >= ${NOW} - 150000) AS online,
  EXISTS(SELECT 1 FROM presence p WHERE p.user_id = u.id AND p.seen_at >= ${NOW} - 30000) AS playing FROM users u`;
const person = (r: Row): Person => {
  const friend = !!r.following && !!r.follower;
  return { username: r.username, avatar: r.avatar || null, following: !!r.following, follower: !!r.follower, online: friend && (!!r.online || !!r.playing), playing: friend && !!r.playing };
};
/** Marca que o usuário está com o Nexus aberto (o cabeçalho chama a cada minuto). */
export const touch = async (userId: number) => { await run("INSERT INTO online (user_id, seen_at) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET seen_at = excluded.seen_at", userId, Date.now()); };
/** Quantos amigos estão online agora. */
export const friendsOnline = async (userId: number) => (await circle(userId)).filter((p) => p.online).length;

/** Todo mundo com quem tenho alguma ligação (sigo, me segue ou os dois). */
export async function circle(userId: number): Promise<Person[]> {
  return (await all<Row>(SEL + ` WHERE u.id != ?1 AND (u.id IN (SELECT followed_id FROM follows WHERE follower_id = ?1) OR u.id IN (SELECT follower_id FROM follows WHERE followed_id = ?1)) ORDER BY u.username COLLATE NOCASE`, userId)).map(person);
}
/** Busca de pessoas pelo nome de usuário, já dizendo a relação comigo. */
export async function searchPeople(userId: number, q: string): Promise<Person[]> {
  const term = q.trim().slice(0, 40);
  if (term.length < 2) return [];
  return (await all<Row>(SEL + ` WHERE u.id != ?1 AND u.username LIKE ?2 ESCAPE '\\' ORDER BY u.username COLLATE NOCASE LIMIT 12`, userId, "%" + term.replace(/[\\%_]/g, "\\$&") + "%")).map(person);
}
/** Quem começou a me seguir e eu ainda não vi (aparece no sino). */
export async function newFollowers(userId: number): Promise<Person[]> {
  return (await all<Row>(SEL + ` JOIN follows n ON n.follower_id = u.id AND n.followed_id = ?1 AND n.seen = 0 ORDER BY n.created_at DESC LIMIT 20`, userId)).map(person);
}
export const markSeen = async (userId: number) => { await run("UPDATE follows SET seen = 1 WHERE followed_id = ? AND seen = 0", userId); };

const idOf = async (username: string) => (await get<{ id: number }>("SELECT id FROM users WHERE username = ?", username.trim()))?.id;
export async function follow(userId: number, username: string) {
  const id = await idOf(username);
  if (!id) throw new HttpError(404, "Usuário não encontrado.");
  if (id === userId) throw new HttpError(400, "Você não pode seguir a si mesmo.");
  if ((await get<{ n: number }>("SELECT COUNT(*) AS n FROM follows WHERE follower_id = ?", userId))!.n >= 500) throw new HttpError(400, "Você já segue 500 pessoas, que é o limite.");
  await run("INSERT OR IGNORE INTO follows (follower_id, followed_id) VALUES (?, ?)", userId, id);
  // seguir de volta já conta como ter visto o aviso de que a pessoa me seguiu
  await run("UPDATE follows SET seen = 1 WHERE follower_id = ? AND followed_id = ?", id, userId);
}
export async function unfollow(userId: number, username: string) {
  const id = await idOf(username);
  if (id) await run("DELETE FROM follows WHERE follower_id = ? AND followed_id = ?", userId, id);
}
/** Tira alguém dos meus seguidores. */
export async function removeFollower(userId: number, username: string) {
  const id = await idOf(username);
  if (id) await run("DELETE FROM follows WHERE follower_id = ? AND followed_id = ?", id, userId);
}

/** Mesas em que posso chamar gente: as que eu mestro. */
export const myTables = async (userId: number) => await all<{ id: number; name: string }>("SELECT id, name FROM campaigns WHERE owner_id = ? ORDER BY id DESC", userId);
/** Mesas públicas mestradas por quem eu sigo. */
export async function friendsTables(userId: number) {
  const rows = await all<{ id: number; name: string; code: string; data: string; master: string }>(
    `SELECT c.id, c.name, c.code, c.data, u.username AS master FROM campaigns c JOIN users u ON u.id = c.owner_id
     WHERE c.owner_id IN (SELECT followed_id FROM follows WHERE follower_id = ?) ORDER BY c.id DESC LIMIT 60`, userId);
  return rows.filter((r) => { try { return JSON.parse(r.data).vis === "publica"; } catch { return false; } }).map((r) => ({ id: r.id, name: r.name, code: r.code, master: r.master }));
}
