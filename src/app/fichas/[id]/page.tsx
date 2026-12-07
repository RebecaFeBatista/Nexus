import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { normalizeSheet } from "@/lib/rules";
import { FichaClient } from "./FichaClient";

export const dynamic = "force-dynamic";

export default async function Ficha({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ mesa?: string }> }) {
  const { id } = await params;
  const user = await requireUser("/fichas/" + id);
  const row = db().prepare("SELECT id, data FROM sheets WHERE id = ? AND user_id = ?").get(Number(id), user.id) as { id: number; data: string } | undefined;
  if (!row) notFound();
  const mesa = (await searchParams).mesa;
  return <FichaClient id={row.id} initial={normalizeSheet(JSON.parse(row.data), user.username)} back={mesa && /^\d+$/.test(mesa) ? "/mesa/" + mesa : "/?aba=fichas"} />;
}
