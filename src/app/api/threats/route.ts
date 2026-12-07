import { api, body } from "@/lib/http";
import { db } from "@/lib/db";
import { findThreat } from "@/lib/threats";
import { HttpError } from "@/lib/mesa";

// Ameaças salvas nas campanhas em que o usuário é mestre: { [ameaça]: [ids de campanha] }
export const GET = api(async (_req, user) => {
  const rows = db().prepare("SELECT t.threat, t.campaign_id FROM campaign_threats t JOIN campaigns c ON c.id = t.campaign_id WHERE c.owner_id = ?").all(user.id) as { threat: string; campaign_id: number }[];
  const out: Record<string, number[]> = {};
  for (const r of rows) (out[r.threat] ??= []).push(r.campaign_id);
  return out;
});

export const POST = api(async (req, user) => {
  const b = await body(req);
  const cid = Number(b.campaignId);
  const threat = findThreat(String(b.threat ?? ""));
  if (!threat) throw new HttpError(404, "Ameaça não encontrada.");
  if (!db().prepare("SELECT 1 FROM campaigns WHERE id = ? AND owner_id = ?").get(cid, user.id)) throw new HttpError(403, "Só o mestre salva ameaças na campanha.");
  const has = db().prepare("SELECT 1 FROM campaign_threats WHERE campaign_id = ? AND threat = ?").get(cid, threat.name);
  if (has) db().prepare("DELETE FROM campaign_threats WHERE campaign_id = ? AND threat = ?").run(cid, threat.name);
  else db().prepare("INSERT INTO campaign_threats (campaign_id, threat) VALUES (?, ?)").run(cid, threat.name);
  return { saved: !has };
});
