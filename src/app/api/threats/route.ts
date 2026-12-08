import { api, body } from "@/lib/http";
import { all, get, run } from "@/lib/db";
import { findThreat } from "@/lib/threats";
import { HttpError } from "@/lib/mesa";

// Ameaças salvas nas campanhas em que o usuário é mestre: { [ameaça]: [ids de campanha] }
export const GET = api(async (_req, user) => {
  const rows = await all<{ threat: string; campaign_id: number }>("SELECT t.threat, t.campaign_id FROM campaign_threats t JOIN campaigns c ON c.id = t.campaign_id WHERE c.owner_id = ?", user.id);
  const out: Record<string, number[]> = {};
  for (const r of rows) (out[r.threat] ??= []).push(r.campaign_id);
  return out;
});

export const POST = api(async (req, user) => {
  const b = await body(req);
  const cid = Number(b.campaignId);
  const threat = findThreat(String(b.threat ?? ""));
  if (!threat) throw new HttpError(404, "Ameaça não encontrada.");
  if (!await get("SELECT 1 FROM campaigns WHERE id = ? AND owner_id = ?", cid, user.id)) throw new HttpError(403, "Só o mestre salva ameaças na campanha.");
  const has = await get("SELECT 1 FROM campaign_threats WHERE campaign_id = ? AND threat = ?", cid, threat.name);
  if (has) await run("DELETE FROM campaign_threats WHERE campaign_id = ? AND threat = ?", cid, threat.name);
  else await run("INSERT INTO campaign_threats (campaign_id, threat) VALUES (?, ?)", cid, threat.name);
  return { saved: !has };
});
