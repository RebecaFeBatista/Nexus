import { api, body } from "@/lib/http";
import { get } from "@/lib/db";
import { checkPassword, startSession } from "@/lib/auth";
import { HttpError } from "@/lib/mesa";
import { clear, guard, ipOf, strike } from "@/lib/limit";

const WINDOW = 15 * 60 * 1000;

export const POST = api(async (req) => {
  const b = await body(req);
  const name = String(b.username ?? "").trim().slice(0, 40), ip = ipOf(req);
  // Limite por conta+endereço (10 erros em 15 min) e por endereço (40): quem erra de outro lugar não tranca o dono da conta.
  const pair = "login:" + name.toLowerCase() + "|" + ip, addr = "login-ip:" + ip;
  await guard(pair, 10, WINDOW); await guard(addr, 40, WINDOW);
  const row = await get<{ id: number; username: string; pass_hash: string }>("SELECT id, username, pass_hash FROM users WHERE username = ?", name);
  if (!row || !checkPassword(String(b.password ?? ""), row.pass_hash)) { await strike(pair, addr); throw new HttpError(401, "Usuário ou senha incorretos."); }
  await clear(pair);
  await startSession(row.id);
  return { id: row.id, username: row.username };
}, { public: true });
