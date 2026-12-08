"use client";
import { ask } from "@/components/Confirm";
import Link from "next/link";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { call } from "@/lib/client";
import { portraitUrl, type Portrait } from "@/lib/rules";
import { DatePicker } from "@/components/DatePicker";
import { TimePicker } from "@/components/TimePicker";
import { GlideSelect } from "@/components/GlideSelect";

type Game = { id: number; name: string; role: string; players: number; format: string; cover: number | null; firstDate: string; firstTime: string; freq: string; synopsis: string; vis: "privada" | "publica" };
type SheetCard = { id: number; name: string; classe: string; nex: number; portrait: Portrait; camp: string | null; pv: number; pe: number; san: number; max: { pv: number; pe: number; san: number } };
const FMT: Record<string, string> = { serie: "Série", missao: "Missão", avulso: "Episódio avulso" };

export function HomeClient({ games, sheets, initialTab, joinOpen = false }: { games: Game[]; sheets: SheetCard[]; initialTab: "games" | "sheets"; joinOpen?: boolean }) {
  const router = useRouter();
  // A aba vem da URL: assim o link "Minhas fichas" do menu funciona mesmo com a Home já aberta.
  const aba = useSearchParams().get("aba");
  const tab = aba === null ? initialTab : aba === "fichas" ? "sheets" : "games";
  const setTab = (id: "games" | "sheets") => window.history.replaceState(null, "", id === "sheets" ? "/?aba=fichas" : "/?aba=jogos");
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
  const [editing, setEditing] = useState<Game | null>(null);
  const saveGame = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setError(""); setBusy(true);
    try { await call("/api/campaigns/" + editing.id, "PUT", { name: editing.name, synopsis: editing.synopsis, firstDate: editing.firstDate, firstTime: editing.firstTime, freq: editing.freq, vis: editing.vis }); setEditing(null); router.refresh(); }
    catch (err) { setError((err as Error).message); }
    setBusy(false);
  };
  const del = async (url: string, title: string, text: string) => {
    if (!await ask({ title, text, ok: "Apagar", danger: true })) return;
    setError("");
    try { await call(url, "DELETE"); router.refresh(); } catch (err) { setError((err as Error).message); }
  };
  const bar = (v: number, max: number, color: string) => (
    <span className="mt-1 block h-1.5 overflow-hidden rounded-sm bg-bg"><span className="block h-full" style={{ width: (max ? Math.round((v / max) * 100) : 0) + "%", background: color }} /></span>
  );

  return (
    <>
      <section className="relative flex min-h-[460px] items-end overflow-hidden border-b border-line md:min-h-[540px]">
        <div role="img" aria-label="Agentes reunidos diante de uma parede vermelha" className="absolute inset-0" style={{ background: "var(--color-bg) var(--cover) var(--cover-pos)/cover no-repeat" }} />
        <div aria-hidden="true" className="absolute inset-0" style={{ background: "linear-gradient(0deg, rgb(var(--bg-rgb)) 0%, rgb(var(--bg-rgb) / 0.6) 40%, rgb(var(--bg-rgb) / 0.05) 100%)" }} />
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
          {tab === "games" ? <Link href="/campanhas/nova" className="btn btn-dash">+ Nova campanha</Link> : <span className="flex flex-wrap gap-2"><Link href="/prontas?aba=fichas" className="btn btn-dash flex items-center">Fichas prontas</Link><button onClick={newSheet} disabled={busy} className="btn btn-dash">+ Nova ficha</button></span>}
        </div>
        {error && !joining && !editing && <p role="alert" className="text-err">{error}</p>}

        {tab === "games" && (
          games.length === 0 ? (
            <div className="card text-muted">Você ainda não participa de nenhuma campanha. Crie uma mesa como mestre ou entre com o código que o mestre enviou.</div>
          ) : (
            <div className="grid gap-6" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))" }}>
              {games.map((g) => (
                <div key={g.id} className="flex flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-gold hover:border-accent">
                <Link href={"/mesa/" + g.id} className="flex flex-1 flex-col">
                  <div className="ph flex h-40 items-start justify-end p-3" style={g.cover ? { background: `url(/api/files/${g.cover}) center/cover` } : undefined}>
                    <span className="rounded-full bg-gold px-2.5 py-1 text-xs font-semibold text-bg">{g.role}</span>
                  </div>
                  <div className="flex flex-col gap-1.5 p-[18px]">
                    <span className="text-[19px] font-bold text-title">{g.name}</span>
                    <span className="text-sm text-muted">{FMT[g.format] || "Série"} · {g.players} {g.players === 1 ? "jogador" : "jogadores"}</span>
                    <span className="mt-2.5 text-sm">Próxima sessão: {g.firstDate ? g.firstDate.split("-").reverse().join("/") + (g.firstTime ? " às " + g.firstTime : "") : "sem data marcada"}</span>
                  </div>
                </Link>
                {g.role === "Mestre" && (
                  <div className="flex gap-2 border-t border-line px-[18px] py-3">
                    <button type="button" className="btn btn-ghost btn-sm flex-1" onClick={() => { setError(""); setEditing(g); }}>Editar</button>
                    <button type="button" className="btn btn-ghost btn-sm !border-err !text-err" onClick={() => del("/api/campaigns/" + g.id, `Apagar a campanha "${g.name}"?`, "Mapa, chat, pistas e NPCs dela somem para todos. Não dá para desfazer.")}>Apagar</button>
                  </div>
                )}
                </div>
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
                <div key={s.id} className="flex flex-col rounded-2xl border border-line bg-card shadow-gold hover:border-accent">
                <Link href={"/fichas/" + s.id} className="flex flex-1 flex-col gap-3.5 p-[18px]">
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
                  <div className="flex gap-2 border-t border-line px-[18px] py-3">
                    <Link href={"/fichas/" + s.id} className="btn btn-ghost btn-sm flex-1">Editar</Link>
                    <button type="button" className="btn btn-ghost btn-sm !border-err !text-err" onClick={() => del("/api/sheets/" + s.id, `Apagar a ficha "${s.name}"?`, (s.camp ? "Ela sai da campanha " + s.camp + ". " : "") + "Não dá para desfazer.")}>Apagar</button>
                  </div>
                </div>
              ))}
            </div>
          )
        )}
        <p className="mt-10 text-xs text-off">Ordem Paranormal é um produto da Jambô Editora e seus criadores. Conteúdo usado aqui só como protótipo acadêmico.</p>
      </main>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-4" onClick={() => setEditing(null)}>
          <form onSubmit={saveGame} onClick={(e) => e.stopPropagation()} className="card my-auto flex w-full max-w-lg flex-col gap-4" role="dialog" aria-label="Editar campanha">
            <h2 className="h2 !mb-0">Editar campanha</h2>
            <label className="lb">Nome<input className="f" value={editing.name} maxLength={80} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></label>
            <label className="lb">Sinopse<textarea className="f min-h-24 py-2" value={editing.synopsis} maxLength={2000} onChange={(e) => setEditing({ ...editing, synopsis: e.target.value })} /></label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="lb"><span>Próxima sessão</span><DatePicker label="Próxima sessão" value={editing.firstDate} onChange={(v) => setEditing({ ...editing, firstDate: v })} /></div>
              <div className="lb"><span>Horário</span><TimePicker label="Horário" value={editing.firstTime || "20:00"} onChange={(v) => setEditing({ ...editing, firstTime: v })} /></div>
              <div className="lb"><span>Frequência</span><GlideSelect label="Frequência" options={["Semanal", "Quinzenal", "Mensal", "Sem data fixa"]} value={editing.freq} onChange={(v) => setEditing({ ...editing, freq: v })} /></div>
              <div className="lb"><span>Visibilidade</span><GlideSelect label="Visibilidade" options={[{ value: "privada", label: "Privada" }, { value: "publica", label: "Pública" }]} value={editing.vis} onChange={(v) => setEditing({ ...editing, vis: v as Game["vis"] })} /></div>
            </div>
            {editing.firstDate && <button type="button" className="btn btn-ghost btn-sm self-start" onClick={() => setEditing({ ...editing, firstDate: "" })}>Tirar a data marcada</button>}
            {error && <p role="alert" className="m-0 text-sm text-err">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>Cancelar</button>
              <button className="btn btn-gold" disabled={busy || !editing.name.trim()}>Salvar</button>
            </div>
          </form>
        </div>
      )}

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
