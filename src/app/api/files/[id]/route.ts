import { all, get } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { RANDOM_ID_MIN } from "@/lib/files";

const no = () => new Response("Não encontrado", { status: 404 });

/**
 * Arquivos antigos têm id sequencial (adivinhável): só abrem para quem é o dono, joga uma campanha com o dono,
 * ou quando o arquivo está exposto de propósito (foto de perfil, publicação da Comunidade, capa de mesa pública).
 */
async function legacyAllowed(id: number, owner: number, me: number) {
  if (owner === me) return true;
  if (await get("SELECT 1 FROM users WHERE avatar = ?", "/api/files/" + id)) return true;
  const shared = await get(
    `SELECT 1 FROM (SELECT id AS c, owner_id AS u FROM campaigns UNION SELECT campaign_id, user_id FROM members) a
     JOIN (SELECT id AS c, owner_id AS u FROM campaigns UNION SELECT campaign_id, user_id FROM members) b ON a.c = b.c
     WHERE a.u = ? AND b.u = ? LIMIT 1`, owner, me);
  if (shared) return true;
  const ref = new RegExp(`(/api/files/${id}(?!\\d)|"(portrait|cover|img|avatar)":${id}(?!\\d))`);
  const posts = await all<{ data: string }>("SELECT data FROM posts WHERE data LIKE ?", `%${id}%`);
  if (posts.some((p) => ref.test(p.data))) return true;
  const camps = await all<{ data: string }>("SELECT data FROM campaigns WHERE owner_id = ? AND data LIKE ?", owner, `%"cover":${id}%`);
  return camps.some((c) => { try { const d = JSON.parse(c.data); return d.vis === "publica" && d.cover === id; } catch { return false; } });
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getUser();
  if (!me) return new Response("Faça login para continuar.", { status: 401 });
  const raw = (await params).id, id = Number(raw);
  if (!/^\d{1,16}$/.test(raw) || !Number.isSafeInteger(id)) return no();
  const row = await get<{ user_id: number; mime: string; data: ArrayBuffer | Uint8Array }>("SELECT user_id, mime, data FROM files WHERE id = ?", id);
  if (!row) return no();
  // Ids novos são sorteados (48 bits): quem tem o endereço recebeu de alguém que podia ver o arquivo.
  if (id < RANDOM_ID_MIN && !(await legacyAllowed(id, Number(row.user_id), me.id))) return no();
  return new Response(new Uint8Array(row.data), { headers: { "Content-Type": row.mime, "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
}
