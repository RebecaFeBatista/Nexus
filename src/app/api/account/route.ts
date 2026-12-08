import { api, body } from "@/lib/http";
import { all, batch, get, run } from "@/lib/db";
import { checkPassword, endSession, hashPassword, USERNAME } from "@/lib/auth";
import { fileUrl } from "@/lib/acervo";
import { bump, campaignDeletes, HttpError } from "@/lib/mesa";

const passOf = async (id: number) => (await get<{ pass_hash: string }>("SELECT pass_hash FROM users WHERE id = ?", id))!.pass_hash;

/** Edita a própria conta: nome de usuário, foto de perfil e senha (a senha exige a atual). */
export const PUT = api(async (req, user) => {
  const b = await body(req);
  let username = user.username, avatar = user.avatar;
  if (b.username !== undefined) {
    username = String(b.username).trim();
    if (!USERNAME.test(username)) throw new HttpError(400, "Usuário: 3 a 24 caracteres (letras, números, _ . -).");
    if (await get("SELECT 1 FROM users WHERE username = ? AND id != ?", username, user.id)) throw new HttpError(409, "Esse nome de usuário já existe.");
  }
  if (b.avatar !== undefined) {
    avatar = fileUrl(b.avatar);
    if (b.avatar && !avatar) throw new HttpError(400, "Foto inválida.");
    if (avatar && !await get("SELECT 1 FROM files WHERE id = ? AND user_id = ? AND mime LIKE 'image/%'", Number(avatar.split("/").pop()), user.id)) throw new HttpError(400, "Envie uma imagem para a foto de perfil.");
  }
  if (b.password !== undefined) {
    const next = String(b.password);
    if (next.length < 6) throw new HttpError(400, "A senha precisa de pelo menos 6 caracteres.");
    if (!checkPassword(String(b.current ?? ""), await passOf(user.id))) throw new HttpError(403, "Senha atual incorreta.");
    await run("UPDATE users SET pass_hash = ? WHERE id = ?", hashPassword(next), user.id);
  }
  await run("UPDATE users SET username = ?, avatar = ? WHERE id = ?", username, avatar, user.id);
  // as mesas em que a pessoa está mostram o nome novo no próximo sync
  if (username !== user.username) for (const c of await all<{ id: number }>("SELECT id FROM campaigns WHERE owner_id = ? UNION SELECT campaign_id FROM members WHERE user_id = ?", user.id, user.id)) await bump(c.id);
  return { id: user.id, username, avatar };
});

/** Apaga a conta e tudo o que é dela: campanhas que mestra, fichas, acervo e arquivos. Exige a senha. */
export const DELETE = api(async (req, user) => {
  const b = await body(req);
  if (!checkPassword(String(b.password ?? ""), await passOf(user.id))) throw new HttpError(403, "Senha incorreta.");
  const owned = await all<{ id: number }>("SELECT id FROM campaigns WHERE owner_id = ?", user.id);
  const joined = await all<{ id: number }>("SELECT campaign_id AS id FROM members WHERE user_id = ?", user.id);
  const u = [user.id] as unknown[];
  await batch([
    ...owned.flatMap((c) => campaignDeletes(c.id)),
    { sql: "UPDATE members SET sheet_id = NULL WHERE sheet_id IN (SELECT id FROM sheets WHERE user_id = ?)", args: u },
    ...["members", "invites", "presence", "sheets", "vault", "files", "sessions", "online", "posts"].map((t) => ({ sql: `DELETE FROM ${t} WHERE user_id = ?`, args: u })),
    { sql: "DELETE FROM follows WHERE follower_id = ? OR followed_id = ?", args: [...u, ...u] },
    { sql: "DELETE FROM users WHERE id = ?", args: u },
  ]);
  for (const c of joined) await bump(c.id);
  await endSession();
  return { ok: true };
});
