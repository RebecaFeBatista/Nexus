import { api, body } from "@/lib/http";
import { db } from "@/lib/db";
import { defaultCampData, defaultState, HttpError, newCode, type CampData } from "@/lib/mesa";
import { inviteUser, listCampaigns } from "@/lib/join";

// GET: minhas campanhas; com ?codigo=1, reserva um código de mesa para mostrar no convite antes de criar.
export const GET = api(async (req, user) => (new URL(req.url).searchParams.get("codigo") ? { code: newCode() } : listCampaigns(user.id)));

export const POST = api(async (req, user) => {
  const b = await body(req);
  const name = String(b.name ?? "").trim().slice(0, 80);
  if (!name) throw new HttpError(400, "Dê um nome para a campanha.");
  const d = { ...defaultCampData(), ...((b.data as object) || {}) } as CampData;
  d.rules = { ...defaultCampData().rules, ...(d.rules || {}) };
  const wanted = String(b.code ?? "").toUpperCase();
  const code = /^[A-HJ-NP-Z2-9]{6}$/.test(wanted) && !db().prepare("SELECT 1 FROM campaigns WHERE code = ?").get(wanted) ? wanted : newCode();
  const info = db().prepare("INSERT INTO campaigns (owner_id, name, code, data, state) VALUES (?,?,?,?,?)").run(user.id, name, code, JSON.stringify(d), JSON.stringify(defaultState()));
  const id = Number(info.lastInsertRowid);
  for (const name of Array.isArray(b.invite) ? b.invite.slice(0, 8) : []) { try { inviteUser(id, user, String(name)); } catch { /* usuário sumiu: ignora */ } }
  return { id, code };
});
