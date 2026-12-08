import { api, body } from "@/lib/http";
import { get, run } from "@/lib/db";
import { defaultCampData, defaultState, HttpError, newCode, type CampData } from "@/lib/mesa";
import { inviteUser, listCampaigns } from "@/lib/join";
import { findMission } from "@/lib/prontas/missoes";
import { fillCampaign, importMission, missionCover } from "@/lib/prontas/importar";

// GET: minhas campanhas; com ?codigo=1, reserva um código de mesa para mostrar no convite antes de criar.
export const GET = api(async (req, user) => (new URL(req.url).searchParams.get("codigo") ? { code: await newCode() } : await listCampaigns(user.id)));

export const POST = api(async (req, user) => {
  const b = await body(req);
  const name = String(b.name ?? "").trim().slice(0, 80);
  if (!name) throw new HttpError(400, "Dê um nome para a campanha.");
  const d = { ...defaultCampData(), ...((b.data as object) || {}) } as CampData;
  d.rules = { ...defaultCampData().rules, ...(d.rules || {}) };
  // criada a partir de uma missão pronta: capa da missão (se não enviaram outra) e, depois, o material dela
  const mission = b.mission ? findMission(String(b.mission)) : null;
  if (mission && !d.cover) d.cover = await missionCover(user.id, mission, new URL(req.url).origin);
  const wanted = String(b.code ?? "").toUpperCase();
  const code = /^[A-HJ-NP-Z2-9]{6}$/.test(wanted) && !await get("SELECT 1 FROM campaigns WHERE code = ?", wanted) ? wanted : await newCode();
  const info = await run("INSERT INTO campaigns (owner_id, name, code, data, state) VALUES (?,?,?,?,?)", user.id, name, code, JSON.stringify(d), JSON.stringify(defaultState()));
  const id = info.lastId;
  if (mission) { await importMission(user.id, mission, id); await fillCampaign(id, mission, defaultState()); }
  for (const name of Array.isArray(b.invite) ? b.invite.slice(0, 8) : []) { try { await inviteUser(id, user, String(name)); } catch { /* usuário sumiu: ignora */ } }
  return { id, code };
});
