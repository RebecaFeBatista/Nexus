import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { joinByCode } from "@/lib/join";
import { HttpError } from "@/lib/mesa";

export const dynamic = "force-dynamic";

// Link de convite: nexus/convite/CODIGO
export default async function Convite({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const user = await requireUser("/convite/" + code);
  let id: number;
  try {
    id = await joinByCode(code, user);
  } catch (e) {
    return (
      <main className="flex min-h-screen items-center justify-center p-5">
        <div className="card max-w-md">
          <h1 className="h2">Convite</h1>
          <p className="text-muted">{e instanceof HttpError ? e.message : "Não foi possível entrar na mesa."}</p>
          <Link href="/" className="btn btn-gold mt-2">Voltar para a Home</Link>
        </div>
      </main>
    );
  }
  redirect("/mesa/" + id);
}
