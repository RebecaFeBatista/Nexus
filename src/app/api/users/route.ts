import { api } from "@/lib/http";
import { db } from "@/lib/db";

// Busca de jogadores pelo nome de usuário (para convidar).
export const GET = api(async (req, user) => {
  const q = (new URL(req.url).searchParams.get("q") || "").trim().slice(0, 40);
  if (q.length < 2) return [];
  const like = "%" + q.replace(/[\\%_]/g, "\\$&") + "%";
  return (db().prepare("SELECT username FROM users WHERE username LIKE ? ESCAPE '\\' AND id != ? ORDER BY username LIMIT 6").all(like, user.id) as { username: string }[]).map((u) => u.username);
});
