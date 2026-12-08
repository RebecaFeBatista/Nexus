"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { call } from "@/lib/client";

type T = { id: number; name: string; code: string; master: string; players: number; max: number; format: string; cover: number | null; tags: string[]; synopsis: string; rating: string; nex: number; inside: boolean };
const FMT: Record<string, string> = { serie: "Série", missao: "Missão", avulso: "Episódio avulso" };

/** Mesas públicas (campanhas criadas com visibilidade "Pública"). */
export function Comunidade({ tables }: { tables: T[] }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(0);
  const join = async (t: T) => {
    setBusy(t.id); setError("");
    try { const { id } = await call<{ id: number }>("/api/campaigns/join", "POST", { code: t.code }); router.push("/mesa/" + id); }
    catch (e) { setError((e as Error).message); setBusy(0); }
  };
  return (
    <main style={{ maxWidth: 1360, margin: "0 auto", padding: "32px clamp(16px, 3vw, 40px) 64px" }}>
      <p className="sig" aria-hidden="true" style={{ margin: "0 0 6px", fontSize: 22, color: "var(--color-accent)" }}>comunidade</p>
      <h1 style={{ margin: 0, fontSize: 40, color: "var(--color-title)" }}>Comunidade</h1>
      <p style={{ margin: "6px 0 28px", color: "var(--color-muted)", fontSize: 16 }}>Mesas públicas procurando jogadores. Para aparecer aqui, crie a campanha com visibilidade “Pública”.</p>
      {error && <p role="alert" style={{ color: "#E06A4E" }}>{error}</p>}
      {tables.length === 0 && (
        <div style={{ padding: 32, borderRadius: 16, border: "1px dashed var(--color-accent)", textAlign: "center", color: "var(--color-muted)" }}>
          <p style={{ margin: "0 0 14px" }}>Nenhuma mesa pública por enquanto.</p>
          <Link href="/campanhas/nova" className="btn btn-gold" style={{ display: "inline-flex", alignItems: "center" }}>Criar mesa</Link>
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 20 }}>
        {tables.map((t) => (
          <article key={t.id} style={{ background: "var(--color-card)", border: "1px solid var(--color-line)", borderRadius: 16, overflow: "hidden", boxShadow: "4px 5px 7px -4px var(--shadow-c)", display: "flex", flexDirection: "column" }}>
            <div className="ph" style={{ height: 150, display: "flex", alignItems: "flex-start", justifyContent: "flex-end", padding: 12, ...(t.cover ? { background: `url(/api/files/${t.cover}) center/cover` } : {}) }}>
              <span style={{ fontSize: 12, padding: "4px 10px", borderRadius: 99, background: "var(--color-bg)", border: "1px solid var(--color-line)" }}>{t.rating}</span>
            </div>
            <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 6, flex: 1 }}>
              <span style={{ fontSize: 18, fontWeight: 700, color: "var(--color-title)" }}>{t.name}</span>
              <span style={{ fontSize: 14, color: "var(--color-muted)" }}>{FMT[t.format] || "Série"} · NEX {t.nex}% · Mestre: {t.master}</span>
              {t.synopsis && <p style={{ margin: 0, fontSize: 14, color: "var(--color-muted)", display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{t.synopsis}</p>}
              {t.tags.length > 0 && <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{t.tags.slice(0, 4).map((g) => <span key={g} style={{ fontSize: 12, padding: "3px 9px", borderRadius: 99, border: "1px solid var(--color-line)", color: "var(--color-muted)" }}>{g}</span>)}</div>}
              <div style={{ flex: 1 }} />
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8 }}>
                <span style={{ flex: 1, fontSize: 14, color: "var(--color-muted)" }}>{t.players} de {t.max} jogadores</span>
                {t.inside ? <Link href={"/mesa/" + t.id} className="btn btn-line btn-sm" style={{ display: "inline-flex", alignItems: "center" }}>Abrir mesa</Link>
                  : <button type="button" className="btn btn-gold btn-sm" disabled={busy === t.id || t.players >= t.max} onClick={() => join(t)}>{t.players >= t.max ? "Mesa cheia" : "Entrar"}</button>}
              </div>
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}
