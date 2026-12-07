import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { listCampaigns } from "@/lib/join";
import { currentRes, normalizeSheet } from "@/lib/rules";
import { Header } from "@/components/Header";
import { HomeClient } from "./HomeClient";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ aba?: string; entrar?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const games = listCampaigns(user.id);
  const rows = db().prepare(
    `SELECT s.id, s.data, (SELECT c.name FROM members m JOIN campaigns c ON c.id = m.campaign_id WHERE m.sheet_id = s.id LIMIT 1) AS camp
     FROM sheets s WHERE s.user_id = ? ORDER BY s.updated_at DESC`
  ).all(user.id) as { id: number; data: string; camp: string | null }[];
  const sheets = rows.map((r) => {
    const s = normalizeSheet(JSON.parse(r.data), user.username);
    const res = currentRes(s);
    return { id: r.id, name: s.name || "Agente sem nome", classe: s.classe || "Sem classe", nex: s.nex, portrait: s.portrait, camp: r.camp, pv: res.pv, pe: res.pe, san: res.san, max: res.max };
  });
  return (
    <>
      <Header username={user.username} />
      <HomeClient games={games} sheets={sheets} initialTab={sp.aba === "fichas" ? "sheets" : "games"} joinOpen={!!sp.entrar} />
    </>
  );
}
