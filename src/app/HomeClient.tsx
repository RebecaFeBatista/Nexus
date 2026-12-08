"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { call } from "@/lib/client";
import { portraitUrl, type Portrait } from "@/lib/rules";

type Game = { id: number; name: string; role: string; players: number; format: string; cover: number | null; firstDate: string; firstTime: string };
type SheetCard = { id: number; name: string; classe: string; nex: number; portrait: Portrait; camp: string | null; pv: number; pe: number; san: number; max: { pv: number; pe: number; san: number } };
const FMT: Record<string, string> = { serie: "Série", missao: "Missão", avulso: "Episódio avulso" };

export function HomeClient({ games, sheets, initialTab, joinOpen = false }: { games: Game[]; sheets: SheetCard[]; initialTab: "games" | "sheets"; joinOpen?: boolean }) {
  const router = useRouter();
  const [tab, setTab] = useState(initialTab);
  const [joining, setJoining] = useState(joinOpen);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const newSheet = async () => {
    setBusy(true);
    try { const { id } = await call<{ id: number }>("/api/sheets", "POST", {}); router.push("/fichas/" + id); }
    catch (e) { setError((e as Error).message); setBusy(false); }
  };
  const join = async (e: React.FormEvent) => {
    e.preventDefault(); setError(""); setBusy(true);
    try { const { id } = await call<{ id: number }>("/api/campaigns/join", "POST", { code }); router.push("/mesa/" + id); }
    catch (err) { setError((err as Error).message); setBusy(false); }
  };
  const bar = (v: number, max: number, color: string) => (
    <span className="mt-1 block h-1.5 overflow-hidden rounded-sm bg-bg"><span className="block h-full" style={{ width: (max ? Math.round((v / max) * 100) : 0) + "%", background: color }} /></span>
  );

  return (
    <>
      <section className="relative flex min-h-[460px] items-end overflow-hidden border-b border-line md:min-h-[540px]">
        <div role="img" aria-label="Agentes reunidos diante de uma parede vermelha" className="absolute inset-0" style={{ background: "#0D0D0B var(--cover) center 25%/cover no-repeat" }} />
        <div aria-hidden="true" className="absolute inset-0" style={{ background: "linear-gradient(0deg, #151512 0%, rgba(21,21,18,0.6) 40%, rgba(21,21,18,0.05) 100%)" }} />
        <div className="relative mx-auto flex w-full max-w-[1360px] flex-wrap items-end justify-between gap-6 px-5 py-12 md:px-10">
          <div className="max-w-[620px]">
            <p className="mb-2 mt-0 text-[13px] uppercase tracking-[0.12em] text-muted">Ordem Paranormal RPG</p>
            <p className="sig mb-2.5 mt-0 text-[22px] text-accent" aria-hidden="true">sua proxima missao</p>
            <h1 className="mb-3 mt-0 text-4xl leading-[1.05] text-title md:text-5xl">Sua próxima missão começa aqui</h1>
            <p className="m-0 text-[17px] leading-normal">Crie fichas, abra uma sessão e jogue com seu grupo em tempo real, sem ferramentas externas.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/campanhas/nova" className="btn btn-gold !min-h-[50px] px-6">Criar mesa</Link>
            <button onClick={() => { setJoining(true); setError(""); }} className="btn btn-line !min-h-[50px] px-6 shadow-gold">Entrar com código</button>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-[1360px] px-5 pb-16 pt-9 md:px-10">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div role="tablist" className="flex gap-2 rounded-xl bg-card p-1.5 shadow-gold">
            {([["games", "Meus Jogos"], ["sheets", "Minhas Fichas"]] as const).map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={"min-h-11 cursor-pointer rounded-lg border-0 px-5 text-[15px] font-medium " + (tab === id ? "bg-gold text-bg" : "bg-transparent text-text")}>{label}</button>
            ))}
          </div>
          {tab === "games" ? <Link href="/campanhas/nova" className="btn btn-dash">+ Nova campanha</Link> : <button onClick={newSheet} disabled={busy} className="btn btn-dash">+ Nova ficha</button>}
        </div>
        {error && !joining && <p role="alert" className="text-err">{error}</p>}

        {tab === "games" && (
          games.length === 0 ? (
            <div className="card text-muted">Você ainda não participa de nenhuma campanha. Crie uma mesa como mestre ou entre com o código que o mestre enviou.</div>
          ) : (
            <div className="grid gap-6" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))" }}>
              {games.map((g) => (
                <Link key={g.id} href={"/mesa/" + g.id} className="flex flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-gold hover:border-accent">
                  <div className="ph flex h-40 items-start justify-end p-3" style={g.cover ? { background: `url(/api/files/${g.cover}) center/cover` } : undefined}>
                    <span className="rounded-full bg-gold px-2.5 py-1 text-xs font-semibold text-bg">{g.role}</span>
                  </div>
                  <div className="flex flex-col gap-1.5 p-[18px]">
                    <span className="text-[19px] font-bold text-title">{g.name}</span>
                    <span className="text-sm text-muted">{FMT[g.format] || "Série"} · {g.players} {g.players === 1 ? "jogador" : "jogadores"}</span>
                    <span className="mt-2.5 text-sm">Próxima sessão: {g.firstDate ? g.firstDate.split("-").reverse().join("/") + (g.firstTime ? " às " + g.firstTime : "") : "sem data marcada"}</span>
                  </div>
                </Link>
              ))}
            </div>
          )
        )}

        {tab === "sheets" && (
          sheets.length === 0 ? (
            <div className="card text-muted">Nenhuma ficha ainda. Clique em “+ Nova ficha” para criar seu primeiro agente.</div>
          ) : (
            <div className="grid gap-6" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))" }}>
              {sheets.map((s) => (
                <Link key={s.id} href={"/fichas/" + s.id} className="flex flex-col gap-3.5 rounded-2xl border border-line bg-card p-[18px] shadow-gold hover:border-accent">
                  <div className="flex items-center gap-3.5">
                    <span className="ph h-16 w-16 flex-none rounded-xl" style={portraitUrl(s.portrait) ? { background: `url(${portraitUrl(s.portrait)}) center/cover` } : undefined} />
                    <div className="flex min-w-0 flex-col gap-1">
                      <span className="truncate text-lg font-bold text-title">{s.name}</span>
                      <span className="text-sm text-muted">{s.classe} · NEX {s.nex}%</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs text-muted">
                    <span>PV {s.pv}/{s.max.pv}{bar(s.pv, s.max.pv, "var(--color-accent)")}</span>
                    <span>PE {s.pe}/{s.max.pe}{bar(s.pe, s.max.pe, "var(--color-gold)")}</span>
                    <span>SAN {s.san}/{s.max.san}{bar(s.san, s.max.san, "var(--color-text)")}</span>
                  </div>
                  <span className="text-[13px] text-muted">Campanha: {s.camp || "nenhuma"}</span>
                </Link>
              ))}
            </div>
          )
        )}
        <p className="mt-10 text-xs text-off">Ordem Paranormal é um produto da Jambô Editora e seus criadores. Conteúdo usado aqui só como protótipo acadêmico.</p>
      </main>

      {joining && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setJoining(false)}>
          <form onSubmit={join} onClick={(e) => e.stopPropagation()} className="card flex w-full max-w-sm flex-col gap-4" role="dialog" aria-label="Entrar com código">
            <h2 className="h2 !mb-0">Entrar com código</h2>
            <p className="m-0 text-sm text-muted">Digite o código da mesa que o mestre compartilhou.</p>
            <input className="f text-center !text-2xl uppercase tracking-[0.3em]" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="XXXXXX" maxLength={6} autoFocus aria-label="Código da mesa" />
            {error && <p role="alert" className="m-0 text-sm text-err">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setJoining(false)}>Cancelar</button>
              <button className="btn btn-gold" disabled={busy || code.length < 6}>Entrar</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
