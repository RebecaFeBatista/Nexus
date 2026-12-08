import { requireUser } from "@/lib/auth";
import { Header } from "@/components/Header";
import { DadoLab } from "./DadoLab";

export const dynamic = "force-dynamic";

/** Página de teste do dado 3D. Não está no menu: abra direto em /lab/dado. */
export default async function Page() {
  const user = await requireUser("/lab/dado");
  return (
    <>
      <Header username={user.username} avatar={user.avatar} />
      <DadoLab />
    </>
  );
}
