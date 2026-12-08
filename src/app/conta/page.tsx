import { requireUser } from "@/lib/auth";
import { get } from "@/lib/db";
import { Header } from "@/components/Header";
import { ContaClient } from "./ContaClient";

export const dynamic = "force-dynamic";

export default async function Conta() {
  const user = await requireUser("/conta");
  const n = (await get<{ camps: number; sheets: number; vault: number }>(
    "SELECT (SELECT COUNT(*) FROM campaigns WHERE owner_id = ?) AS camps, (SELECT COUNT(*) FROM sheets WHERE user_id = ?) AS sheets, (SELECT COUNT(*) FROM vault WHERE user_id = ?) AS vault", user.id, user.id, user.id))!;
  return (
    <>
      <Header username={user.username} avatar={user.avatar} />
      <ContaClient user={user} counts={{ camps: Number(n.camps), sheets: Number(n.sheets), vault: Number(n.vault) }} />
    </>
  );
}
