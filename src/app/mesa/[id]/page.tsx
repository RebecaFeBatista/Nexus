import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { HttpError, tableView, type TableView } from "@/lib/mesa";
import { normalizeSheet } from "@/lib/rules";
import { MesaClient } from "./MesaClient";

export const dynamic = "force-dynamic";

export default async function Mesa({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser("/mesa/" + id);
  let view: TableView;
  try {
    view = tableView(Number(id), user);
  } catch (e) {
    if (e instanceof HttpError) notFound();
    throw e;
  }
  const mySheets = (db().prepare("SELECT id, data FROM sheets WHERE user_id = ? ORDER BY updated_at DESC").all(user.id) as { id: number; data: string }[]).map((r) => {
    const s = normalizeSheet(JSON.parse(r.data));
    return { id: r.id, label: (s.name || "Agente sem nome") + " · " + (s.classe || "sem classe") + " · NEX " + s.nex + "%" };
  });
  return <MesaClient initial={view} mySheets={mySheets} />;
}
