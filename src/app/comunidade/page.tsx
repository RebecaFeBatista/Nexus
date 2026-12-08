import { requireUser } from "@/lib/auth";
import { publicCampaigns } from "@/lib/join";
import { listPosts } from "@/lib/posts";
import { Header } from "@/components/Header";
import { Comunidade } from "./Comunidade";

export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await requireUser("/comunidade");
  return (
    <>
      <Header username={user.username} avatar={user.avatar} />
      <Comunidade tables={await publicCampaigns(user.id)} posts={await listPosts(user.id)} />
    </>
  );
}
