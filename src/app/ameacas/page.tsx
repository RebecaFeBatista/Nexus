import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Header } from "@/components/Header";
import { AmeacasClient } from "./AmeacasClient";

export const dynamic = "force-dynamic";

export default async function Ameacas() {
  const user = await requireUser("/ameacas");
  const camps = db().prepare("SELECT id, name FROM campaigns WHERE owner_id = ? ORDER BY id DESC").all(user.id) as { id: number; name: string }[];
  const rows = db().prepare("SELECT t.threat, t.campaign_id FROM campaign_threats t JOIN campaigns c ON c.id = t.campaign_id WHERE c.owner_id = ?").all(user.id) as { threat: string; campaign_id: number }[];
  const saved: Record<string, number[]> = {};
  for (const r of rows) (saved[r.threat] ??= []).push(r.campaign_id);
  return (
    <>
      <Header username={user.username} />
      <AmeacasClient camps={camps} initialSaved={saved} />
    </>
  );
}
