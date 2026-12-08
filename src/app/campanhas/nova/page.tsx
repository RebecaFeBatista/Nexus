import { requireUser } from "@/lib/auth";
import { findMission } from "@/lib/prontas/missoes";
import { CriarCampanha } from "./CriarCampanha";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ missao?: string }> }) {
  const user = await requireUser("/campanhas/nova");
  const m = findMission((await searchParams).missao ?? "");
  const preset = m ? { slug: m.slug, title: m.title, synopsis: m.synopsis, nex: m.nex, cover: m.dir + (m.cover ?? m.maps[0][0]) + ".webp", counts: `${m.maps.length} mapas, ${m.entries.filter((e) => e.kind === "npc").length} NPCs, ${m.ameacas.length} ameaças, ${m.pistas.length} pistas` } : null;
  return <CriarCampanha username={user.username} preset={preset} />;
}
