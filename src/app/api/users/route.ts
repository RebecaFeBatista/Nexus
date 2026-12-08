import { api } from "@/lib/http";
import { all } from "@/lib/db";

// Busca de jogadores pelo nome de usuário (para convidar).
export const GET = api(async (req, user) => {
  const q = (new URL(req.url).searchParams.get("q") || "").trim().slice(0, 40);
  if (q.length < 2) return [];
  const like = "%" + q.replace(/[\\%_]/g, "\\$&") + "%";
  return (await all<{ username: string }>("SELECT username FROM users WHERE username LIKE ? ESCAPE '\\' AND id != ? ORDER BY username LIMIT 6", like, user.id)).map((u) => u.username);
});
