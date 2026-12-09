import { requireUser } from "@/lib/auth";
import { Header } from "@/components/Header";
import { MISSIONS } from "@/lib/prontas/missoes";
import { READY } from "@/lib/prontas/fichas";
import { listReadyFavorites } from "@/lib/prontas/favorites";
import { ProntasClient } from "./ProntasClient";

export const dynamic = "force-dynamic";

export default async function Prontas({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const user = await requireUser("/prontas");
  const [params, favorites] = await Promise.all([searchParams, listReadyFavorites(user.id)]);
  const missions = MISSIONS.map((m) => ({
    slug: m.slug, title: m.title, fonte: m.fonte, nex: m.nex, players: m.players, synopsis: m.synopsis,
    cover: m.dir + (m.cover ?? m.maps[0][0]) + ".webp",
    counts: { mapas: m.maps.length, npcs: m.entries.filter((e) => e.kind === "npc").length, ameacas: m.ameacas.length, pistas: m.pistas.length, documentos: m.handouts.length },
  }));
  return (
    <>
      <Header username={user.username} avatar={user.avatar} />
      <ProntasClient missions={missions} sheets={READY} initialTab={params.aba === "fichas" ? "fichas" : "missoes"} initialFavorites={favorites} />
    </>
  );
}
