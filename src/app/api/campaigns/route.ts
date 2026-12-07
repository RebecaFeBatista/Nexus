import { api, body } from "@/lib/http";
import { db } from "@/lib/db";
import { defaultCampData, defaultState, HttpError, newCode, type CampData } from "@/lib/mesa";
import { listCampaigns } from "@/lib/join";

export const GET = api(async (_req, user) => listCampaigns(user.id));

export const POST = api(async (req, user) => {
  const b = await body(req);
  const name = String(b.name ?? "").trim().slice(0, 80);
  if (!name) throw new HttpError(400, "Dê um nome para a campanha.");
  const d = { ...defaultCampData(), ...((b.data as object) || {}) } as CampData;
  d.rules = { ...defaultCampData().rules, ...(d.rules || {}) };
  const code = newCode();
  const info = db().prepare("INSERT INTO campaigns (owner_id, name, code, data, state) VALUES (?,?,?,?,?)").run(user.id, name, code, JSON.stringify(d), JSON.stringify(defaultState()));
  return { id: Number(info.lastInsertRowid), code };
});
