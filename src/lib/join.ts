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
  db().prepare("UPDATE invites SET status = 'aceitou' WHERE campaign_id = ? AND user_id = ?").run(c.id, user.id);
  pushMembers(c.id);
  return c.id;
}

/** Convida um usuário pelo nome (só o mestre). Devolve o nome como está cadastrado. */
export function inviteUser(campaignId: number, owner: User, username: string): string {
  const c = db().prepare("SELECT owner_id FROM campaigns WHERE id = ?").get(campaignId) as { owner_id: number } | undefined;
  if (!c || c.owner_id !== owner.id) throw new HttpError(403, "Só o mestre convida jogadores.");
  const u = db().prepare("SELECT id, username FROM users WHERE username = ?").get(username.trim()) as { id: number; username: string } | undefined;
  if (!u) throw new HttpError(404, "Usuário não encontrado.");
  if (u.id === owner.id) throw new HttpError(400, "Você já é o mestre desta mesa.");
  const member = db().prepare("SELECT 1 FROM members WHERE campaign_id = ? AND user_id = ?").get(campaignId, u.id);
  db().prepare("INSERT OR IGNORE INTO invites (campaign_id, user_id, status) VALUES (?, ?, ?)").run(campaignId, u.id, member ? "aceitou" : "pendente");
  return u.username;
}

export function invitesOf(campaignId: number) {
  return db().prepare("SELECT u.username AS name, i.status FROM invites i JOIN users u ON u.id = i.user_id WHERE i.campaign_id = ? ORDER BY i.created_at").all(campaignId) as { name: string; status: string }[];
}

/** Convites pendentes do usuário (aparecem no sino). */
export function pendingInvites(userId: number) {
  return db().prepare(
    `SELECT c.id AS campaignId, c.name, u.username AS master FROM invites i JOIN campaigns c ON c.id = i.campaign_id JOIN users u ON u.id = c.owner_id
     WHERE i.user_id = ? AND i.status = 'pendente' ORDER BY i.created_at DESC`
  ).all(userId) as { campaignId: number; name: string; master: string }[];
}

export function publicCampaigns(userId: number) {
  const rows = db().prepare(
    `SELECT c.id, c.name, c.code, c.data, c.owner_id, u.username AS master, (SELECT COUNT(*) FROM members m WHERE m.campaign_id = c.id) AS players,
            EXISTS(SELECT 1 FROM members m WHERE m.campaign_id = c.id AND m.user_id = ?) AS mine
     FROM campaigns c JOIN users u ON u.id = c.owner_id ORDER BY c.id DESC`
  ).all(userId) as { id: number; name: string; code: string; data: string; owner_id: number; master: string; players: number; mine: number }[];
  return rows.map((r) => ({ r, d: { ...defaultCampData(), ...JSON.parse(r.data) } as CampData })).filter((x) => x.d.vis === "publica")
    .map(({ r, d }) => ({ id: r.id, name: r.name, code: r.code, master: r.master, players: r.players, max: d.maxPlayers, format: d.format, cover: d.cover, tags: d.tags, synopsis: d.synopsis, rating: d.rating, nex: d.nex, inside: !!r.mine || r.owner_id === userId }));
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

