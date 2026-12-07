import { api, body } from "@/lib/http";
import { db } from "@/lib/db";
import { hashPassword, startSession } from "@/lib/auth";
import { HttpError } from "@/lib/mesa";

export const POST = api(async (req) => {
  const b = await body(req);
  const username = String(b.username ?? "").trim();
  const password = String(b.password ?? "");
  if (!/^[A-Za-z0-9_.-]{3,24}$/.test(username)) throw new HttpError(400, "Usuário: 3 a 24 caracteres (letras, números, _ . -).");
  if (password.length < 6) throw new HttpError(400, "A senha precisa de pelo menos 6 caracteres.");
  if (db().prepare("SELECT 1 FROM users WHERE username = ?").get(username)) throw new HttpError(409, "Esse nome de usuário já existe.");
  const info = db().prepare("INSERT INTO users (username, pass_hash) VALUES (?, ?)").run(username, hashPassword(password));
  await startSession(Number(info.lastInsertRowid));
  return { id: Number(info.lastInsertRowid), username };
}, { public: true });
