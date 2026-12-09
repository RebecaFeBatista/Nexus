import { Header } from "@/components/Header";
import { requireUser } from "@/lib/auth";
import { listFavoritePosts } from "@/lib/posts";
import { READY } from "@/lib/prontas/fichas";
import { MISSIONS } from "@/lib/prontas/missoes";
import { listReadyFavorites } from "@/lib/prontas/favorites";
import { Comunidade } from "../comunidade/Comunidade";
import { ReadyFavorites } from "./ReadyFavorites";

export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await requireUser("/favoritos");
  const [favorites, readyFavorites] = await Promise.all([listFavoritePosts(user.id), listReadyFavorites(user.id)]);
  const missions = readyFavorites.flatMap((favorite) => {
    if (favorite.kind !== "missao") return [];
    const mission = MISSIONS.find((item) => item.slug === favorite.id);
    return mission ? [{
      slug: mission.slug, title: mission.title, fonte: mission.fonte, nex: mission.nex, players: mission.players, synopsis: mission.synopsis,
      cover: mission.dir + (mission.cover ?? mission.maps[0][0]) + ".webp",
    }] : [];
  });
  const sheets = readyFavorites.flatMap((favorite) => favorite.kind === "ficha" ? READY.filter((sheet) => sheet.id === favorite.id) : []);
  return (
    <>
      <Header username={user.username} avatar={user.avatar} />
      <Comunidade tables={[]} posts={[]} initialFavorites={favorites} favoritesOnly />
      <ReadyFavorites missions={missions} sheets={sheets} />
    </>
  );
}