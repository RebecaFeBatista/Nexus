import { api, body } from "@/lib/http";
import { db } from "@/lib/db";
import { checkPassword, startSession } from "@/lib/auth";
import { HttpError } from "@/lib/mesa";

export const POST = api(async (req) => {
  const b = await body(req);
  const row = db().prepare("SELECT id, username, pass_hash FROM users WHERE username = ?").get(String(b.username ?? "").trim()) as
    | { id: number; username: string; pass_hash: string } | undefined;
  if (!row || !checkPassword(String(b.password ?? ""), row.pass_hash)) throw new HttpError(401, "Usuário ou senha incorretos.");
  await startSession(row.id);
  return { id: row.id, username: row.username };
}, { public: true });
