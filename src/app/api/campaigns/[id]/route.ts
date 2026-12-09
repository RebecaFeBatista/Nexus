import { api, body } from "@/lib/http";
import { batch, run } from "@/lib/db";
import { campaignDeletes, HttpError, loadCampaign, tableView } from "@/lib/mesa";
import { publishCampaignChange } from "@/lib/realtime";

type Ctx = { params: Promise<{ id: string }> };

export const GET = api<Ctx>(async (_req, user, { params }) => await tableView(Number((await params).id), user));

export const DELETE = api<Ctx>(async (_req, user, { params }) => {
  const id = Number((await params).id);
  if ((await loadCampaign(id)).row.owner_id !== user.id) throw new HttpError(403, "Só o mestre pode apagar a campanha.");
  await batch(campaignDeletes(id));
  publishCampaignChange(id);
});

/** Edita os dados gerais da campanha (nome, sinopse, agenda e visibilidade). Só o mestre. */
export const PUT = api<Ctx>(async (req, user, { params }) => {
  const id = Number((await params).id);
  const { row, data } = await loadCampaign(id);
  if (row.owner_id !== user.id) throw new HttpError(403, "Só o mestre pode editar a campanha.");
  const b = await body(req);
  const name = String(b.name ?? row.name).trim().slice(0, 80);
  if (!name) throw new HttpError(400, "Dê um nome para a campanha.");
  const str = (k: "synopsis" | "firstDate" | "firstTime" | "freq", max: number) => (typeof b[k] === "string" ? (b[k] as string).slice(0, max) : data[k]);
  const firstDate = str("firstDate", 10), firstTime = str("firstTime", 5);
  if (firstDate && !/^\d{4}-\d{2}-\d{2}$/.test(firstDate)) throw new HttpError(400, "Data inválida.");
  if (firstTime && !/^\d{2}:\d{2}$/.test(firstTime)) throw new HttpError(400, "Horário inválido.");
  const next = { ...data, synopsis: str("synopsis", 2000), firstDate, firstTime, freq: str("freq", 30), vis: b.vis === "publica" || b.vis === "privada" ? b.vis : data.vis };
  await run("UPDATE campaigns SET name = ?, data = ?, rev = rev + 1 WHERE id = ?", name, JSON.stringify(next), id);
  publishCampaignChange(id);
  return { id, name, data: next };
});
