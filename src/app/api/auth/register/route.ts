import { api, body } from "@/lib/http";
import { get, run } from "@/lib/db";
import { hashPassword, startSession, USERNAME } from "@/lib/auth";
import { HttpError } from "@/lib/mesa";
import { guard, ipOf, strike } from "@/lib/limit";

export const POST = api(async (req) => {
  const b = await body(req);
  const username = String(b.username ?? "").trim();
  const password = String(b.password ?? "");
  if (!USERNAME.test(username)) throw new HttpError(400, "Usuário: 3 a 24 caracteres (letras, números, _ . -).");
  if (password.length < 6) throw new HttpError(400, "A senha precisa de pelo menos 6 caracteres.");
  const addr = "register-ip:" + ipOf(req);
  await guard(addr, 10, 60 * 60 * 1000);
  if (await get("SELECT 1 FROM users WHERE username = ?", username)) throw new HttpError(409, "Esse nome de usuário já existe.");
  const info = await run("INSERT INTO users (username, pass_hash) VALUES (?, ?)", username, hashPassword(password));
  await strike(addr);
  await startSession(info.lastId);
  return { id: info.lastId, username };
}, { public: true });
