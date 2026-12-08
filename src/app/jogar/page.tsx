import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { listCampaigns } from "@/lib/join";

export const dynamic = "force-dynamic";

// "Jogar": vai direto para a mesa mais recente; sem mesa, abre "Entrar com código" na Home.
export default async function Jogar() {
  const user = await requireUser("/jogar");
  const games = await listCampaigns(user.id);
  redirect(games.length ? "/mesa/" + games[0].id : "/?entrar=1");
}
