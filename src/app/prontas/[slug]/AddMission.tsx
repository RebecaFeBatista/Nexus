"use client";
import Link from "next/link";
import { useState } from "react";
import { call } from "@/lib/client";

/** Cria uma campanha já preenchida com a missão, ou só copia o material para o acervo de quem está logado. */
export function AddMission({ slug, total, have: initial }: { slug: string; total: number; have: number }) {
  const [busy, setBusy] = useState(false);
  const [have, setHave] = useState(initial);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const all = have >= total;
  const add = async () => {
    setBusy(true); setError("");
    try { const r = await call<{ added: number; kept: number }>("/api/prontas", "POST", { mission: slug }); setHave(total); setNote(`${r.added} ${r.added === 1 ? "registro entrou" : "registros entraram"} no seu acervo.`); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  return (
    <div className="flex flex-col gap-2 pt-1">
      <div className="flex flex-wrap items-center gap-3">
        <Link href={"/campanhas/nova?missao=" + slug} className="btn btn-gold flex items-center" style={{ border: 0 }}>Criar campanha com esta missão</Link>
        {all
          ? <Link href="/acervo" className="btn btn-dash flex items-center">No seu acervo ✓ · abrir</Link>
          : <button type="button" onClick={add} disabled={busy} className="btn btn-dash" style={{ opacity: busy ? 0.6 : 1 }}>{busy ? "Adicionando…" : have ? `Completar no acervo (faltam ${total - have})` : "Só adicionar ao meu acervo"}</button>}
      </div>
      <p role="status" className="hint m-0">
        {note ? note + " " : ""}
        {all ? `Os ${total} registros desta missão já estão no seu acervo.` : `A campanha já nasce com os mapas, NPCs, documentos e pistas da missão. Só adicionar ao acervo copia ${total} registros para usar em qualquer campanha sua.`}
      </p>
      {error && <p role="alert" className="m-0 text-sm" style={{ color: "#E06A4E" }}>{error}</p>}
    </div>
  );
}
