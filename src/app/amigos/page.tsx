import { requireUser } from "@/lib/auth";
import { Header } from "@/components/Header";
import { circle, friendsTables, myTables } from "@/lib/social";
import { AmigosClient } from "./AmigosClient";

export const dynamic = "force-dynamic";

export default async function Amigos() {
  const user = await requireUser("/amigos");
  return (
    <>
      <Header username={user.username} avatar={user.avatar} />
      <AmigosClient initial={await circle(user.id)} tables={await myTables(user.id)} open={await friendsTables(user.id)} />
    </>
  );
}
