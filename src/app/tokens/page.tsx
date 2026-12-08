import { requireUser } from "@/lib/auth";
import { all } from "@/lib/db";
import { normalizeSheet } from "@/lib/rules";
import { Header } from "@/components/Header";
import { TokenMaker } from "./TokenMaker";

export const dynamic = "force-dynamic";

export default async function Tokens({ searchParams }: { searchParams: Promise<{ ficha?: string }> }) {
  const user = await requireUser("/tokens");
  const sheets = (await all<{ id: number; data: string }>("SELECT id, data FROM sheets WHERE user_id = ? ORDER BY updated_at DESC", user.id)).map((s) => ({ id: s.id, name: normalizeSheet(JSON.parse(s.data)).name || "Agente sem nome" }));
  return (
    <>
      <Header username={user.username} avatar={user.avatar} />
      <TokenMaker sheets={sheets} forSheet={Number((await searchParams).ficha) || null} />
    </>
  );
}
