import { requireUser } from "@/lib/auth";
import { CriarCampanha } from "./CriarCampanha";

export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await requireUser("/campanhas/nova");
  return <CriarCampanha username={user.username} />;
}
