import { api, body } from "@/lib/http";
import { Conflict, HttpError, runAction, tableView } from "@/lib/mesa";
import { publishCampaignChange } from "@/lib/realtime";

type Ctx = { params: Promise<{ id: string }> };

// Todas as ações da mesa passam por aqui; o view devolvido evita esperar a próxima consulta.
export const POST = api<Ctx>(async (req, user, { params }) => {
  const cid = Number((await params).id);
  const action = await body(req);
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const result = await runAction(cid, user, action);
      await publishCampaignChange(cid);
      return { ok: true, result: result ?? null, view: await tableView(cid, user) };
    } catch (e) {
      if (e instanceof Conflict && attempt < 3) continue;
      throw e;
    }
  }
  throw new HttpError(409, "A mesa mudou, tente de novo.");
});
