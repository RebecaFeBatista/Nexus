import { db } from "./db";
import type { User } from "./auth";
import { defaultCampData, HttpError, pushMembers, type CampData } from "./mesa";

/** Entra na campanha pelo código da mesa; devolve o id da campanha. */
export function joinByCode(rawCode: string, user: User): number {
  const code = rawCode.trim().toUpperCase();
  const c = db().prepare("SELECT id, owner_id, data FROM campaigns WHERE code = ?").get(code) as { id: number; owner_id: number; data: string } | undefined;
  if (!c) throw new HttpError(404, "Código de mesa não encontrado.");
  if (c.owner_id === user.id) return c.id;
  if (db().prepare("SELECT 1 FROM members WHERE campaign_id = ? AND user_id = ?").get(c.id, user.id)) return c.id;
  const d = { ...defaultCampData(), ...JSON.parse(c.data) } as CampData;
  const n = (db().prepare("SELECT COUNT(*) AS n FROM members WHERE campaign_id = ?").get(c.id) as { n: number }).n;
  if (n >= d.maxPlayers) throw new HttpError(409, "Esta mesa já está cheia.");
  db().prepare("INSERT INTO members (campaign_id, user_id) VALUES (?, ?)").run(c.id, user.id);
  pushMembers(c.id);
  return c.id;
}

export function listCampaigns(userId: number) {
  const rows = db().prepare(
    `SELECT c.id, c.name, c.code, c.data, c.owner_id, (SELECT COUNT(*) FROM members m WHERE m.campaign_id = c.id) AS players
     FROM campaigns c WHERE c.owner_id = ? OR c.id IN (SELECT campaign_id FROM members WHERE user_id = ?) ORDER BY c.id DESC`
  ).all(userId, userId) as { id: number; name: string; code: string; data: string; owner_id: number; players: number }[];
  return rows.map((r) => {
    const d = { ...defaultCampData(), ...JSON.parse(r.data) } as CampData;
    return { id: r.id, name: r.name, role: r.owner_id === userId ? "Mestre" : "Jogador", players: r.players, format: d.format, cover: d.cover, firstDate: d.firstDate, firstTime: d.firstTime };
  });
}

