import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { listCampaigns } from "@/lib/join";
import { currentRes, normalizeSheet } from "@/lib/rules";
import { Header } from "@/components/Header";
import { HomeClient } from "./HomeClient";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ aba?: string; entrar?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const games = await listCampaigns(user.id);
  const rows = await all<{ id: number; data: string; camp: string | null }>(
    `SELECT s.id, s.data, (SELECT c.name FROM members m JOIN campaigns c ON c.id = m.campaign_id WHERE m.sheet_id = s.id LIMIT 1) AS camp
     FROM sheets s WHERE s.user_id = ? ORDER BY s.updated_at DESC`, user.id);
  const sheets = rows.map((r) => {
    const s = normalizeSheet(JSON.parse(r.data), user.username);
    const res = currentRes(s);
    return { id: r.id, name: s.name || "Agente sem nome", classe: s.classe || "Sem classe", nex: s.nex, portrait: s.portrait, camp: r.camp, pv: res.pv, pe: res.pe, san: res.san, max: res.max };
  });
  return (
    <>
      <Header username={user.username} avatar={user.avatar} />
      <HomeClient games={games} sheets={sheets} initialTab={sp.aba === "fichas" ? "sheets" : "games"} joinOpen={!!sp.entrar} />
    </>
  );
}
