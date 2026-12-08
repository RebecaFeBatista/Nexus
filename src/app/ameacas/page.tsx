import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { Header } from "@/components/Header";
import { AmeacasClient } from "./AmeacasClient";

export const dynamic = "force-dynamic";

export default async function Ameacas() {
  const user = await requireUser("/ameacas");
  const camps = await all<{ id: number; name: string }>("SELECT id, name FROM campaigns WHERE owner_id = ? ORDER BY id DESC", user.id);
  const rows = await all<{ threat: string; campaign_id: number }>("SELECT t.threat, t.campaign_id FROM campaign_threats t JOIN campaigns c ON c.id = t.campaign_id WHERE c.owner_id = ?", user.id);
  const saved: Record<string, number[]> = {};
  for (const r of rows) (saved[r.threat] ??= []).push(r.campaign_id);
  return (
    <>
      <Header username={user.username} avatar={user.avatar} />
      <AmeacasClient camps={camps} initialSaved={saved} />
    </>
  );
}
