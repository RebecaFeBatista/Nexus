import { requireUser } from "@/lib/auth";
import { vaultOf } from "@/lib/vault";
import { Header } from "@/components/Header";
import { AcervoClient } from "./AcervoClient";

export const dynamic = "force-dynamic";

export default async function Acervo() {
  const user = await requireUser("/acervo");
  return (
    <>
      <Header username={user.username} avatar={user.avatar} />
      <AcervoClient initial={await vaultOf(user.id)} />
    </>
  );
}
