import { api } from "@/lib/http";
import { run } from "@/lib/db";
import { HttpError, loadCampaign, tableView } from "@/lib/mesa";

type Ctx = { params: Promise<{ id: string }> };

export const GET = api<Ctx>(async (_req, user, { params }) => await tableView(Number((await params).id), user));

export const DELETE = api<Ctx>(async (_req, user, { params }) => {
  const id = Number((await params).id);
  if ((await loadCampaign(id)).row.owner_id !== user.id) throw new HttpError(403, "Só o mestre pode apagar a campanha.");
  await run("DELETE FROM campaigns WHERE id = ?", id);
});
