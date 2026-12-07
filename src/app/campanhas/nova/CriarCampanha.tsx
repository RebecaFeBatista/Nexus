"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { call, upload } from "@/lib/client";
import { ElementIcon } from "@/components/ElementIcon";
import { EL_COLOR, ELEMENTS, NEX_OPTS } from "@/lib/rules";

const STEPS = [["Informações", "Nome, capa, sinopse"], ["Sistema e estrutura", "Formato, NEX, jogadores"], ["Regras da mesa", "Fichas e rolagens"], ["Jogadores e agenda", "Convite e horários"]];
const TAGS = ["Investigação", "Terror", "Combate", "Mistério", "Iniciantes", "Campanha longa", "One-shot", "Sangue"];
const FORMATS = [["serie", "Série", "Várias missões ligadas por um tema"], ["missao", "Missão", "Uma missão em um ou mais episódios"], ["avulso", "Episódio avulso", "Uma sessão só, começo, meio e fim"]] as const;
const VIS = [["privada", "Privada", "Só entra quem tem o link ou o código"], ["publica", "Pública", "Aparecerá em Comunidade (em breve)"]] as const;
const RULES = [
  ["approval", "Fichas precisam da aprovação do mestre", "Registrado na campanha; a aprovação em si fica para depois do MVP"],
  ["autoRoll", "Rolagem automática de ataques e perícias", "Calcula dados e bônus a partir da ficha"],
  ["publicRolls", "Jogadores veem as rolagens uns dos outros", "O mestre sempre pode rolar escondido"],
  ["showBars", "Mostrar PV, PE e SAN do grupo para todos", "Senão, só o mestre e o dono da ficha veem"],
] as const;
const opt = (on: boolean) => "flex min-h-[84px] cursor-pointer flex-col items-start gap-1 rounded-xl p-3.5 text-left " + (on ? "border border-gold bg-high shadow-gold" : "border border-line bg-bg");

export function CriarCampanha({ username }: { username: string }) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [d, setD] = useState({
    synopsis: "", cover: null as number | null, tags: ["Investigação", "Terror"], format: "serie", nex: 5, maxPlayers: 4, rating: "14+", firstMission: "",
    rules: { approval: false, autoRoll: true, publicRolls: true, showBars: true }, optional: "", els: [] as string[], firstDate: "", firstTime: "", freq: "Semanal", vis: "privada",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof d>) => setD((cur) => ({ ...cur, ...patch }));
  const toggle = (key: "tags" | "els", v: string) => set({ [key]: d[key].includes(v) ? d[key].filter((x) => x !== v) : [...d[key], v] });

  const create = async () => {
    if (!name.trim()) { setStep(1); setError("Dê um nome para a campanha."); return; }
    setBusy(true); setError("");
    try { const { id } = await call<{ id: number }>("/api/campaigns", "POST", { name, data: d }); router.push("/mesa/" + id); }
    catch (e) { setError((e as Error).message); setBusy(false); }
  };
  const cover = async (file?: File) => {
    if (!file) return;
    try { set({ cover: (await upload(file)).id }); } catch (e) { setError((e as Error).message); }
  };
  const fmt = FORMATS.find((f) => f[0] === d.format)![1];
  const dot = (ok: boolean) => <span className="h-2.5 w-2.5 flex-none rounded-full" style={ok ? { background: "#7FB069" } : { border: "1px solid #8A8577" }} />;

  return (
    <div className="min-h-screen">
      <header className="flex flex-wrap items-center gap-3 border-b border-line bg-card px-5 py-3.5 md:px-10">
        <Link href="/" className="text-xl font-bold tracking-[0.08em]">NEXUS</Link>
        <span className="text-muted">/</span><span className="flex-1">Nova campanha</span>
        <Link href="/" className="btn btn-ghost">Cancelar</Link>
      </header>
      <main className="mx-auto max-w-[1360px] px-5 pb-16 pt-8 md:px-10">
        <p className="sig mb-1.5 mt-0 text-xl text-accent" aria-hidden="true">nova campanha</p>
        <h1 className="m-0 text-[40px] text-title">Criar campanha</h1>
        <p className="mb-7 mt-1.5 text-muted">Configure a mesa uma vez. Depois disso, tudo é gerenciado na tela da sessão.</p>

        <div className="flex flex-wrap items-start gap-6">
          <nav aria-label="Etapas" className="flex flex-[1_1_220px] flex-col gap-2 lg:max-w-[260px]">
            {STEPS.map(([label, sub], i) => {
              const n = i + 1, on = step === n, done = step > n;
              return (
                <button key={label} onClick={() => setStep(n)} aria-current={on ? "step" : undefined} className={"flex min-h-[60px] w-full cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2 text-left text-text " + (on ? "border border-gold bg-card shadow-gold" : "border border-line bg-transparent")}>
                  <span className={"flex h-8 w-8 flex-none items-center justify-center rounded-full font-bold " + (on || done ? "bg-gold text-bg" : "border border-line bg-bg text-muted")}>{done ? "✓" : n}</span>
                  <span className="flex flex-col"><span className="font-semibold text-title">{label}</span><span className="text-xs text-muted">{sub}</span></span>
                </button>
              );
            })}
          </nav>

          <section className="card flex min-w-0 flex-[999_1_480px] flex-col gap-5">
            {step === 1 && (
              <>
                <h2 className="h2 !mb-0">1 · Informações básicas</h2>
                <label className="lb">Nome da campanha<input className="f" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Ex.: O Segredo na Floresta" autoFocus /></label>
                <div className="lb">Imagem de capa
                  <div className="flex flex-wrap items-center gap-4">
                    <div className="ph flex aspect-video w-56 items-center justify-center rounded-xl border border-line text-xs normal-case" style={d.cover ? { background: `url(/api/files/${d.cover}) center/cover` } : undefined}>{d.cover ? "" : "capa 16:9"}</div>
                    <div className="flex flex-col gap-2 normal-case tracking-normal">
                      <label className="btn btn-line cursor-pointer">Enviar imagem<input type="file" accept="image/*" className="sr-only" onChange={(e) => cover(e.target.files?.[0])} /></label>
                      <span className="text-[13px]">JPG ou PNG, até 4 MB. Aparece no card em “Meus Jogos”.</span>
                    </div>
                  </div>
                </div>
                <label className="lb">Sinopse<textarea className="f" value={d.synopsis} onChange={(e) => set({ synopsis: e.target.value })} placeholder="O que os agentes sabem antes da primeira sessão" maxLength={2000} /></label>
                <div className="lb">Etiquetas
                  <div className="flex flex-wrap gap-2">{TAGS.map((t) => { const on = d.tags.includes(t); return <button key={t} aria-pressed={on} onClick={() => toggle("tags", t)} className={"min-h-10 cursor-pointer rounded-full px-3.5 text-sm font-medium normal-case tracking-normal " + (on ? "border-0 bg-gold text-bg" : "border border-line bg-bg text-text")}>{t}</button>; })}</div>
                </div>
              </>
            )}
            {step === 2 && (
              <>
                <h2 className="h2 !mb-0">2 · Sistema e estrutura</h2>
                <div className="flex flex-wrap items-center gap-3 rounded-xl border border-gold bg-high p-3.5">
                  <div className="flex-1"><p className="m-0 font-semibold text-title">Ordem Paranormal RPG</p><p className="m-0 text-[13px] text-muted">Fichas, rolagens e regras validadas por este sistema</p></div>
                  <span className="text-[13px] text-off">Outros sistemas: em breve</span>
                </div>
                <div className="lb">Formato
                  <div className="grid gap-2.5 normal-case tracking-normal" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }} role="radiogroup">
                    {FORMATS.map(([id, label, desc]) => <button key={id} role="radio" aria-checked={d.format === id} onClick={() => set({ format: id })} className={opt(d.format === id)}><span className="text-base font-semibold text-title">{label}</span><span className="text-[13px] text-muted">{desc}</span></button>)}
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label className="lb">NEX inicial<select className="f" value={d.nex} onChange={(e) => set({ nex: Number(e.target.value) })}>{NEX_OPTS.map((n) => <option key={n} value={n}>{n}%</option>)}</select></label>
                  <label className="lb">Jogadores<select className="f" value={d.maxPlayers} onChange={(e) => set({ maxPlayers: Number(e.target.value) })}>{[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n}>{n}</option>)}</select></label>
                  <label className="lb">Classificação<select className="f" value={d.rating} onChange={(e) => set({ rating: e.target.value })}>{["Livre", "12+", "14+", "16+", "18+"].map((n) => <option key={n}>{n}</option>)}</select></label>
                </div>
                <label className="lb">Primeira missão<input className="f" value={d.firstMission} onChange={(e) => set({ firstMission: e.target.value })} placeholder="Nome da primeira missão" maxLength={80} />
                  <span className="text-[13px] normal-case tracking-normal">Série, missão e episódio são numerados na tela da sessão.</span>
                </label>
              </>
            )}
            {step === 3 && (
              <>
                <h2 className="h2 !mb-0">3 · Regras da mesa</h2>
                <div className="flex flex-col">
                  {RULES.map(([k, label, sub]) => (
                    <label key={k} className="flex cursor-pointer items-center gap-3 border-b border-line py-3">
                      <span className="flex-1"><span className="block text-title">{label}</span><span className="text-[13px] text-muted">{sub}</span></span>
                      <input type="checkbox" checked={d.rules[k]} disabled={k === "autoRoll"} onChange={(e) => set({ rules: { ...d.rules, [k]: e.target.checked } })} />
                    </label>
                  ))}
                  <div className="flex items-center gap-3 border-b border-line py-3 text-off"><span className="flex-1"><span className="block">Chat de voz na mesa</span><span className="text-[13px]">Fora do MVP — por enquanto use o chat de texto</span></span><span className="text-xs">em breve</span></div>
                </div>
                <label className="lb">Regras opcionais do livro<textarea className="f !min-h-20" value={d.optional} onChange={(e) => set({ optional: e.target.value })} placeholder="Liste as regras opcionais que valem nesta mesa" /></label>
                <div className="lb">Elementos em destaque
                  <span className="text-[13px] normal-case tracking-normal">Opcional. Ajuda os jogadores a montarem fichas que façam sentido na campanha.</span>
                  <div className="flex flex-wrap gap-2 normal-case tracking-normal">
                    {ELEMENTS.map((e) => { const on = d.els.includes(e), c = EL_COLOR[e].c; return <button key={e} aria-pressed={on} onClick={() => toggle("els", e)} className="flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-sm" style={on ? { background: c + "26", color: "#FFFAEB", border: "1px solid " + c, boxShadow: `0 0 12px ${c}40` } : { background: "#0D0D0B", color: "#F5F0E1", border: "1px solid #3A3830" }}><ElementIcon el={e} style={{ color: c }} />{e}</button>; })}
                  </div>
                </div>
              </>
            )}
            {step === 4 && (
              <>
                <h2 className="h2 !mb-0">4 · Jogadores e agenda</h2>
                <div className="rounded-xl border border-dashed border-accent p-4 text-sm text-muted">
                  <p className="m-0 font-semibold text-title">Convite</p>
                  <p className="m-0 mt-1">O link e o código da mesa são gerados quando você cria a campanha e ficam no topo da tela do mestre, com o botão “Convidar jogadores”.</p>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label className="lb">Primeira sessão<input type="date" className="f" value={d.firstDate} onChange={(e) => set({ firstDate: e.target.value })} /></label>
                  <label className="lb">Horário<input type="time" className="f" value={d.firstTime} onChange={(e) => set({ firstTime: e.target.value })} /></label>
                  <label className="lb">Frequência<select className="f" value={d.freq} onChange={(e) => set({ freq: e.target.value })}>{["Semanal", "Quinzenal", "Mensal", "Sem data fixa"].map((n) => <option key={n}>{n}</option>)}</select></label>
                </div>
                <div className="lb">Visibilidade
                  <div className="grid gap-2.5 normal-case tracking-normal" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }} role="radiogroup">
                    {VIS.map(([id, label, desc]) => <button key={id} role="radio" aria-checked={d.vis === id} onClick={() => set({ vis: id })} className={opt(d.vis === id)}><span className="text-base font-semibold text-title">{label}</span><span className="text-[13px] text-muted">{desc}</span></button>)}
                  </div>
                </div>
              </>
            )}
            {error && <p role="alert" className="m-0 text-err">{error}</p>}
            <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
              <button onClick={() => setStep(step - 1)} className="btn btn-ghost" style={{ visibility: step === 1 ? "hidden" : "visible" }}>Voltar</button>
              <span className="text-sm text-muted">Etapa {step} de 4</span>
              {step < 4 ? <button onClick={() => setStep(step + 1)} className="btn btn-gold">Próximo</button> : <button onClick={create} disabled={busy} className="btn btn-gold">{busy ? "Criando…" : "Criar campanha e abrir mesa"}</button>}
            </div>
          </section>

          <aside className="flex flex-[1_1_260px] flex-col gap-4 lg:max-w-[300px]">
            <div className="overflow-hidden rounded-2xl border border-line bg-card shadow-gold">
              <div className="ph flex h-36 items-start justify-end p-3" style={d.cover ? { background: `url(/api/files/${d.cover}) center/cover` } : undefined}><span className="rounded-full bg-gold px-2.5 py-1 text-xs font-semibold text-bg">Mestre</span></div>
              <div className="flex flex-col gap-1.5 p-4">
                <span className="text-xs text-muted">Prévia em “Meus Jogos”</span>
                <span className="text-lg font-bold text-title">{name || "Nome da campanha"}</span>
                <span className="text-sm text-muted">{fmt} · Ordem Paranormal · {d.vis === "publica" ? "Pública" : "Privada"}</span>
                <span className="text-sm text-muted">Mestre: {username}</span>
              </div>
            </div>
            <div className="card !p-4">
              <p className="mb-2.5 mt-0 text-sm font-semibold text-title">Antes de abrir a mesa</p>
              {([["Nome da campanha", !!name.trim()], ["Formato escolhido", true], ["Data da primeira sessão", !!d.firstDate]] as const).map(([label, ok]) => <p key={label} className="m-0 flex items-center gap-2.5 py-1 text-sm">{dot(ok)}{label}</p>)}
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
