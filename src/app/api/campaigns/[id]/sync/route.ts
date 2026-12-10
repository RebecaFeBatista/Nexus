import { api } from "@/lib/http";
import { run, all } from "@/lib/db";
import { loadCampaign, PRESENCE_WINDOW, roleOf, tableView } from "@/lib/mesa";

type Ctx = { params: Promise<{ id: string }> };

export const GET = api<Ctx>(async (req, user, { params }) => {
  const cid = Number((await params).id);
  const { row, rev } = await loadCampaign(cid);
  await roleOf(row, user.id);

  const now = Date.now();
  await run(
    "INSERT INTO presence (campaign_id, user_id, seen_at) VALUES (?, ?, ?) ON CONFLICT (campaign_id, user_id) DO UPDATE SET seen_at = excluded.seen_at",
    cid,
    user.id,
    now,
  );
  const rows = await all<{ user_id: number }>(
    "SELECT user_id FROM presence WHERE campaign_id = ? AND seen_at >= ?",
    cid,
    now - PRESENCE_WINDOW,
  );
  const requested = Number(new URL(req.url).searchParams.get("rev") ?? "NaN");
  return {
    rev,
    online: rows.map((row) => row.user_id),
    ...(requested !== rev ? { view: await tableView(cid, user) } : {}),
  };
});
