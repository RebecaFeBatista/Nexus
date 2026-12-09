import { requireUser } from "@/lib/auth";
import { publicCampaigns } from "@/lib/join";
import { listFavoritePosts, listPosts } from "@/lib/posts";
import { Header } from "@/components/Header";
import { Comunidade } from "./Comunidade";

export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await requireUser("/comunidade");
  const [tables, posts, favorites] = await Promise.all([
    publicCampaigns(user.id),
    listPosts(user.id),
    listFavoritePosts(user.id),
  ]);
  return (
    <>
      <Header username={user.username} avatar={user.avatar} />
      <Comunidade tables={tables} posts={posts} initialFavorites={favorites} />
    </>
  );
}
