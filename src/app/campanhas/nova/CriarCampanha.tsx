"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { call, upload } from "@/lib/client";
import { ElementIcon } from "@/components/ElementIcon";
import { GlideSelect } from "@/components/GlideSelect";
import { DatePicker } from "@/components/DatePicker";
import { TimePicker } from "@/components/TimePicker";
import { Logo } from "@/components/Icons";
import { EL_COLOR, ELEMENTS, NEX_OPTS } from "@/lib/rules";

const SHADOW = "4px 5px 7px -4px var(--shadow-c)";
const STEPS = [["Informações", "Nome, capa, sinopse"], ["Sistema e estrutura", "Formato, NEX, jogadores"], ["Regras da mesa", "Fichas, rolagens, voz"], ["Jogadores e agenda", "Convite e horários"]];
const TAGS = ["Investigação", "Terror", "Combate", "Mistério", "Iniciantes", "Campanha longa", "One-shot", "Sangue"];
const FORMATS = [["serie", "Série", "Várias missões ligadas por um tema"], ["missao", "Missão", "Uma missão em um ou mais episódios"], ["avulso", "Episódio avulso", "Uma sessão só, começo, meio e fim"]] as const;
const VIS = [["privada", "Privada", "Só entra quem tem o link ou o código"], ["publica", "Pública", "Aparece em Comunidade para quem procura mesa"]] as const;
const RULES = [
  ["approval", "Fichas precisam da aprovação do mestre", "Antes de entrar na primeira sessão"],
  ["autoRoll", "Rolagem automática de ataques e perícias", "Calcula bônus e compara com a DT"],
  ["publicRolls", "Jogadores veem as rolagens uns dos outros", "O mestre sempre pode rolar escondido"],
  ["showBars", "Mostrar PV, PE e SAN do grupo para todos", "Senão, só o mestre e o dono da ficha veem"],
  ["voice", "Chat de voz na mesa", "Dispensa ferramentas externas"],
  ["optional", "Regras opcionais do livro", "Combinadas com o grupo antes da primeira sessão"],
] as const;
const DRAFT = "nexus.rascunho";
const blank = () => ({
  synopsis: "", cover: null as number | null, tags: ["Investigação", "Terror"], format: "serie", nex: 5, maxPlayers: 4, rating: "16+", firstMission: "",
  rules: { approval: true, autoRoll: true, publicRolls: true, showBars: false, voice: true, optional: false }, optional: "", els: [] as string[], firstDate: "", firstTime: "20:00", freq: "Semanal", vis: "privada",
});
const opt = (on: boolean): React.CSSProperties => ({ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 4, minHeight: 84, padding: 14, borderRadius: 12, cursor: "pointer", textAlign: "left", fontFamily: '"Girassol", serif', background: on ? "var(--color-high)" : "var(--color-bg)", border: "1px solid " + (on ? "var(--color-gold)" : "var(--color-line)"), boxShadow: on ? SHADOW : undefined });
const chip: React.CSSProperties = { minHeight: 40, padding: "0 14px", borderRadius: 99, cursor: "pointer", font: '500 14px "Girassol", serif', textTransform: "none", letterSpacing: 0 };
const outline: React.CSSProperties = { minHeight: 44, padding: "0 16px", borderRadius: 10, border: "1px solid var(--color-accent)", background: "transparent", color: "var(--color-text)", font: '500 15px "Girassol", serif', cursor: "pointer" };
const gold: React.CSSProperties = { minHeight: 44, padding: "0 22px", borderRadius: 10, border: 0, background: "var(--color-gold)", color: "#0D0D0B", font: '600 15px "Girassol", serif', cursor: "pointer", boxShadow: SHADOW };
const H2: React.CSSProperties = { margin: 0, font: '700 20px "Girassol", serif', color: "var(--color-title)" };
const g3: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 170px), 1fr))", gap: 16 };

export type MissionPreset = { slug: string; title: string; synopsis: string; nex: number; cover: string; counts: string };

export function CriarCampanha({ username, preset }: { username: string; preset?: MissionPreset | null }) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [name, setName] = useState(preset?.title ?? "");
  // vindo de uma missão pronta, o formulário já abre preenchido com os dados dela
  const [d, setD] = useState(() => (preset ? { ...blank(), synopsis: preset.synopsis, nex: NEX_OPTS.includes(preset.nex) ? preset.nex : 5, format: "missao", firstMission: preset.title } : blank()));
  const [code, setCode] = useState("");
  const [invited, setInvited] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [host, setHost] = useState("nexus.app");
  const fileRef = useRef<HTMLInputElement>(null);
  // amigos e seguidores para convidar com um clique
  const [friends, setFriends] = useState<{ username: string; following: boolean; follower: boolean }[]>([]);
  useEffect(() => { call<typeof friends>("/api/amigos").then(setFriends).catch(() => {}); }, []);
  const set = (patch: Partial<ReturnType<typeof blank>>) => setD((cur) => ({ ...cur, ...patch }));
  const toggle = (key: "tags" | "els", v: string) => set({ [key]: d[key].includes(v) ? d[key].filter((x) => x !== v) : [...d[key], v] });

  // Retoma o rascunho (com o mesmo código de convite) ou reserva um código novo.
  useEffect(() => {
    setHost(window.location.host);
    let saved: { name?: string; d?: object; code?: string; invited?: string[]; step?: number } | null = null;
    try { saved = JSON.parse(localStorage.getItem(DRAFT) || "null"); } catch { /* rascunho corrompido: ignora */ }
    if (saved && !preset) {
      setName(saved.name || ""); setD({ ...blank(), ...(saved.d || {}) }); setInvited(Array.isArray(saved.invited) ? saved.invited : []); setStep(Math.min(4, Math.max(1, saved.step || 1)));
      setNote("Rascunho retomado.");
    }
    if (saved?.code && !preset) setCode(saved.code);
    else call<{ code: string }>("/api/campaigns?codigo=1").then((r) => setCode(r.code)).catch(() => {});
  }, []);
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setFound([]); return; }
    const t = setTimeout(() => call<string[]>("/api/users?q=" + encodeURIComponent(term)).then(setFound).catch(() => setFound([])), 200);
    return () => clearTimeout(t);
  }, [q]);

  const saveDraft = () => { localStorage.setItem(DRAFT, JSON.stringify({ name, d, code, invited, step })); setNote("Rascunho salvo neste navegador."); };
  const link = host + "/convite/" + (code || "…");
  const copy = async () => { try { await navigator.clipboard.writeText(window.location.protocol + "//" + link); setNote("Link copiado."); } catch { setNote("Copie o link: " + link); } };
  const invite = (n: string) => { if (!invited.includes(n) && invited.length < 8) setInvited([...invited, n]); setQ(""); setFound([]); setError(""); };
  const tryInvite = () => {
    const hit = found.find((f) => f.toLowerCase() === q.trim().toLowerCase()) || (found.length === 1 ? found[0] : null);
    if (hit) invite(hit); else if (q.trim()) setError(found.length ? "Escolha um dos jogadores da lista." : "Nenhum jogador com esse nome de usuário.");
  };
  const create = async () => {
    if (!name.trim()) { setStep(1); setError("Dê um nome para a campanha."); return; }
    setBusy(true); setError("");
    try {
      const { id } = await call<{ id: number }>("/api/campaigns", "POST", { name, data: d, code, invite: invited, mission: preset?.slug });
      if (!preset) localStorage.removeItem(DRAFT);
      router.push("/mesa/" + id);
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  const cover = async (file?: File) => {
    if (!file) return;
    try { set({ cover: (await upload(file)).id }); setError(""); } catch (e) { setError((e as Error).message); }
  };
  const fmt = FORMATS.find((f) => f[0] === d.format)![1];
  const dot = (ok: boolean): React.CSSProperties => ({ width: 10, height: 10, borderRadius: "50%", flex: "none", ...(ok ? { background: "#7FB069" } : { border: "1px solid var(--color-off)", boxSizing: "border-box" }) });
  const coverBg = d.cover ? { background: `url(/api/files/${d.cover}) center/cover` } : preset ? { background: `url(${preset.cover}) center/cover` } : { background: "repeating-linear-gradient(135deg, var(--color-card) 0 12px, var(--color-deep) 12px 24px)" };

  return (
    <div style={{ minHeight: "100vh", background: "var(--color-bg)", backgroundImage: "linear-gradient(180deg, var(--color-card) 0%, var(--color-bg) 100%)", color: "var(--color-text)" }}>
      <header style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 16, padding: "14px clamp(16px, 3vw, 40px)", background: "var(--color-card)", borderBottom: "1px solid var(--color-line)" }}>
        <Link href="/" style={{ display: "flex", alignItems: "center", gap: 10, color: "var(--color-text)" }}><Logo /></Link>
        <span style={{ color: "var(--color-line)" }}>/</span>
        <span style={{ fontSize: 16, color: "var(--color-muted)" }}>Nova campanha</span>
        <span style={{ flex: 1 }} />
        {note && <span role="status" style={{ fontSize: 13, color: "#7FB069" }}>{note}</span>}
        <Link href="/" style={{ minHeight: 44, display: "flex", alignItems: "center", padding: "0 16px", borderRadius: 10, border: "1px solid var(--color-line)", color: "var(--color-text)" }}>Cancelar</Link>
        <button type="button" onClick={saveDraft} style={outline}>Salvar rascunho</button>
      </header>

      <main style={{ maxWidth: 1360, margin: "0 auto", padding: "32px clamp(16px, 3vw, 40px) 64px", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 24 }}>
        <div>
          <p className="sig" aria-hidden="true" style={{ margin: "0 0 6px", fontSize: 22, color: "var(--color-accent)" }}>nova campanha</p>
          <h1 style={{ margin: "0 0 6px", fontSize: 40, color: "var(--color-title)" }}>Criar campanha</h1>
          <p className="hint" style={{ fontSize: 16 }}>Configure a mesa uma vez. Depois disso, tudo é gerenciado na tela da sessão.</p>
          {preset && <p role="status" style={{ margin: "12px 0 0", padding: "10px 14px", borderRadius: 10, border: "1px solid var(--color-gold)", background: "rgb(var(--gold-rgb) / 0.12)", fontSize: 14 }}>Missão pronta: <b>{preset.title}</b>. Nome, sinopse, NEX, formato e capa já vêm preenchidos (mude o que quiser). Ao criar, a mesa abre com {preset.counts} da missão.</p>}
        </div>

        <ol aria-label="Etapas" style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 200px), 1fr))", gap: 12 }}>
          {STEPS.map(([label, sub], i) => {
            const n = i + 1, on = step === n, done = step > n;
            return (
              <li key={label}>
                <button type="button" onClick={() => setStep(n)} aria-current={on ? "step" : undefined} style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, minHeight: 60, padding: "8px 14px", borderRadius: 12, cursor: "pointer", fontFamily: '"Girassol", serif', color: "var(--color-text)", background: on ? "var(--color-card)" : "transparent", border: "1px solid " + (on ? "var(--color-gold)" : "var(--color-line)"), boxShadow: on ? SHADOW : undefined }}>
                  <span style={{ width: 32, height: 32, flex: "none", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, boxSizing: "border-box", ...(on || done ? { background: "var(--color-gold)", color: "#0D0D0B" } : { background: "var(--color-bg)", color: "var(--color-muted)", border: "1px solid var(--color-line)" }) }}>{done ? "✓" : n}</span>
                  <span style={{ display: "flex", flexDirection: "column", textAlign: "left" }}><span style={{ fontSize: 15 }}>{label}</span><span style={{ fontSize: 12, color: "var(--color-muted)" }}>{sub}</span></span>
                </button>
              </li>
            );
          })}
        </ol>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "flex-start" }}>
          <section className="card" style={{ flex: "999 1 620px", minWidth: 0, padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>
            {step === 1 && (
              <>
                <h2 style={H2}>1 · Informações básicas</h2>
                <label className="lb">Nome da campanha<input className="f" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Ex.: O Segredo na Floresta" /></label>
                <div className="lb">Imagem de capa
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center" }}>
                    <div style={{ width: 240, height: 120, borderRadius: 12, border: "1px dashed var(--color-accent)", ...coverBg, display: "flex", alignItems: "center", justifyContent: "center", textTransform: "none", letterSpacing: 0, color: "var(--color-muted)", fontSize: 13 }}>{d.cover || preset ? "" : "capa 16:9"}</div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} onChange={(e) => cover(e.target.files?.[0])} />
                      <button type="button" onClick={() => fileRef.current?.click()} style={{ ...gold, padding: "0 16px", alignSelf: "flex-start" }}>Enviar imagem</button>
                      <p className="hint">JPG ou PNG, até 4 MB. Aparece no card em &quot;Meus Jogos&quot;.</p>
                    </div>
                  </div>
                </div>
                <label className="lb">Sinopse<textarea className="f" value={d.synopsis} onChange={(e) => set({ synopsis: e.target.value })} placeholder="O que os agentes vão enfrentar — sem spoilers" maxLength={2000} style={{ minHeight: 120, padding: 12, resize: "vertical" }} /></label>
                <div className="lb">Etiquetas
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {TAGS.map((t) => { const on = d.tags.includes(t); return <button type="button" key={t} aria-pressed={on} onClick={() => toggle("tags", t)} style={{ ...chip, ...(on ? { background: "var(--color-gold)", color: "#0D0D0B", border: 0 } : { background: "var(--color-bg)", color: "var(--color-text)", border: "1px solid var(--color-line)" }) }}>{t}</button>; })}
                  </div>
                </div>
              </>
            )}
            {step === 2 && (
              <>
                <h2 style={H2}>2 · Sistema e estrutura</h2>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 14, padding: 14, borderRadius: 12, border: "1px solid var(--color-line)", background: "var(--color-bg)" }}>
                  <span style={{ flex: "none", width: 150, height: 64, borderRadius: 10, background: "#000", border: "1px solid var(--color-line)", display: "flex", alignItems: "center", justifyContent: "center", padding: 8, boxSizing: "border-box" }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/img/ordem-paranormal.png" alt="Ordem Paranormal" style={{ maxWidth: "100%", maxHeight: "100%", display: "block" }} />
                  </span>
                  <div style={{ flex: "1 1 200px", display: "flex", flexDirection: "column" }}><span style={{ fontSize: 16, color: "var(--color-title)" }}>Ordem Paranormal RPG</span><span style={{ fontSize: 13, color: "var(--color-muted)" }}>Fichas, rolagens e regras validadas por este sistema</span></div>
                  <span style={{ fontSize: 12, color: "var(--color-muted)" }}>Outros sistemas: em breve</span>
                </div>
                <div className="lb">Formato
                  <div role="radiogroup" aria-label="Formato" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 170px), 1fr))", gap: 12 }}>
                    {FORMATS.map(([id, label, desc]) => <button type="button" key={id} role="radio" aria-checked={d.format === id} onClick={() => set({ format: id })} style={opt(d.format === id)}><span style={{ fontSize: 16, color: "var(--color-title)" }}>{label}</span><span style={{ fontSize: 13, color: "var(--color-muted)", textTransform: "none", letterSpacing: 0 }}>{desc}</span></button>)}
                  </div>
                </div>
                <div style={g3}>
                  <div className="lb"><span>NEX inicial</span><GlideSelect label="NEX inicial" options={NEX_OPTS.map((n) => ({ value: String(n), label: n + "%" }))} value={String(d.nex)} onChange={(v) => set({ nex: Number(v) })} /></div>
                  <div className="lb"><span>Jogadores</span><GlideSelect label="Número de jogadores" options={["1", "2", "3", "4", "5", "6", "7", "8"]} value={String(d.maxPlayers)} onChange={(v) => set({ maxPlayers: Number(v) })} /></div>
                  <div className="lb"><span>Classificação</span><GlideSelect label="Classificação indicativa" options={["Livre", "12+", "14+", "16+", "18+"]} value={d.rating} onChange={(v) => set({ rating: v })} /></div>
                </div>
                <div className="lb">Primeira missão
                  <input className="f" aria-label="Primeira missão" value={d.firstMission} onChange={(e) => set({ firstMission: e.target.value })} placeholder="Nome da missão de abertura" maxLength={80} />
                  <p className="hint">Você pode criar mais missões e episódios depois, na tela da sessão.</p>
                </div>
              </>
            )}
            {step === 3 && (
              <>
                <h2 style={H2}>3 · Regras da mesa</h2>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: "4px 24px" }}>
                  {RULES.map(([k, label, sub]) => (
                    <label key={k} className="chk"><input type="checkbox" checked={d.rules[k]} onChange={(e) => set({ rules: { ...d.rules, [k]: e.target.checked } })} /><span>{label}<span className="hint" style={{ display: "block" }}>{sub}</span></span></label>
                  ))}
                </div>
                <div className="lb">Elementos em destaque
                  <p className="hint">Opcional. Ajuda os jogadores a montarem fichas que façam sentido na campanha.</p>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {ELEMENTS.map((e) => { const on = d.els.includes(e), c = EL_COLOR[e].c; return <button type="button" key={e} aria-pressed={on} onClick={() => toggle("els", e)} style={{ ...chip, display: "flex", alignItems: "center", gap: 6, ...(on ? { background: c + "26", color: "var(--color-title)", border: "1px solid " + c, boxShadow: `0 0 12px ${c}40` } : { background: "var(--color-bg)", color: "var(--color-text)", border: "1px solid var(--color-line)" }) }}><ElementIcon el={e} style={{ color: c }} />{e}</button>; })}
                  </div>
                </div>
              </>
            )}
            {step === 4 && (
              <>
                <h2 style={H2}>4 · Jogadores e agenda</h2>
                <div className="lb">Convite
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                    <span className="f" style={{ flex: "1 1 280px", display: "flex", alignItems: "center", textTransform: "none", letterSpacing: 0, color: "var(--color-muted)", overflow: "hidden", whiteSpace: "nowrap" }}>{link}</span>
                    <button type="button" onClick={copy} style={outline}>Copiar link</button>
                    <span className="f" style={{ width: "auto", display: "flex", alignItems: "center", gap: 8, textTransform: "none", letterSpacing: 0 }}>Código <b style={{ color: "var(--color-accent)", letterSpacing: 2 }}>{code || "…"}</b></span>
                  </div>
                </div>
                <div className="lb" style={{ position: "relative" }}>Convidar por nome de usuário
                  <input className="f" aria-label="Convidar por nome de usuário" value={q} onChange={(e) => { setQ(e.target.value); setError(""); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); tryInvite(); } }} placeholder="Buscar jogadores…" autoComplete="off" />
                  {found.filter((f) => !invited.includes(f)).length > 0 && (
                    <div role="listbox" aria-label="Jogadores encontrados" style={{ position: "absolute", zIndex: 30, left: 0, right: 0, top: "calc(100% + 6px)", padding: 4, borderRadius: 10, background: "var(--color-card)", border: "1px solid var(--color-line)", boxShadow: "0 8px 24px rgba(0,0,0,.45), " + SHADOW, display: "grid", gap: 1, textTransform: "none", letterSpacing: 0 }}>
                      {found.filter((f) => !invited.includes(f)).map((f) => <button type="button" role="option" aria-selected={false} key={f} onClick={() => invite(f)} className="rollbtn" style={{ height: 40, padding: "0 12px", borderRadius: 6, border: "1px solid transparent", background: "transparent", color: "var(--color-text)", font: '15px "Girassol", serif', textAlign: "left", cursor: "pointer" }}>{f}</button>)}
                    </div>
                  )}
                </div>
                {friends.some((f) => !invited.includes(f.username)) && (
                  <div className="lb">Seus amigos
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, textTransform: "none", letterSpacing: 0 }}>{friends.filter((f) => !invited.includes(f.username)).slice(0, 24).map((f) => <button key={f.username} type="button" onClick={() => invite(f.username)} title={f.following && f.follower ? "Amigo(a)" : f.following ? "Você segue" : "Segue você"} style={{ minHeight: 36, padding: "0 12px", borderRadius: 99, border: "1px dashed var(--color-accent)", background: "transparent", color: "var(--color-text)", font: '14px "Girassol", serif', cursor: "pointer" }}>+ {f.username}</button>)}</div>
                  </div>
                )}
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                  {invited.length === 0 && <p className="hint">Ninguém convidado ainda. Você também pode mandar o link ou o código.</p>}
                  {invited.map((n) => (
                    <span key={n} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 8px 6px 6px", borderRadius: 99, background: "var(--color-bg)", border: "1px solid var(--color-line)", fontSize: 14 }}>
                      <span style={{ width: 28, height: 28, borderRadius: "50%", background: "repeating-linear-gradient(135deg, var(--color-high) 0 6px, var(--color-card) 6px 12px)" }} />{n}<span style={{ color: "var(--color-muted)", fontSize: 12 }}>pendente</span>
                      <button type="button" aria-label={"Remover " + n} onClick={() => setInvited(invited.filter((x) => x !== n))} style={{ width: 24, height: 24, borderRadius: "50%", border: 0, background: "transparent", color: "var(--color-muted)", cursor: "pointer", fontSize: 16, lineHeight: 1 }}>×</button>
                    </span>
                  ))}
                </div>
                <div style={g3}>
                  <div className="lb"><span>Primeira sessão</span><DatePicker label="Primeira sessão" value={d.firstDate} onChange={(v) => set({ firstDate: v })} /></div>
                  <div className="lb"><span>Horário</span><TimePicker label="Horário" value={d.firstTime || "20:00"} onChange={(v) => set({ firstTime: v })} /></div>
                  <div className="lb"><span>Frequência</span><GlideSelect label="Frequência" options={["Semanal", "Quinzenal", "Mensal", "Sem data fixa"]} value={d.freq} onChange={(v) => set({ freq: v })} /></div>
                </div>
                <div className="lb">Visibilidade
                  <div role="radiogroup" aria-label="Visibilidade" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: 12 }}>
                    {VIS.map(([id, label, desc]) => <button type="button" key={id} role="radio" aria-checked={d.vis === id} onClick={() => set({ vis: id })} style={opt(d.vis === id)}><span style={{ fontSize: 16, color: "var(--color-title)" }}>{label}</span><span style={{ fontSize: 13, color: "var(--color-muted)", textTransform: "none", letterSpacing: 0 }}>{desc}</span></button>)}
                  </div>
                </div>
              </>
            )}
            {error && <p role="alert" style={{ margin: 0, color: "#E06A4E" }}>{error}</p>}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", paddingTop: 16, borderTop: "1px solid var(--color-line)" }}>
              <button type="button" onClick={() => setStep(Math.max(1, step - 1))} style={{ minHeight: 44, padding: "0 18px", borderRadius: 10, border: "1px solid var(--color-line)", background: "transparent", color: "var(--color-text)", font: '500 15px "Girassol", serif', cursor: "pointer", visibility: step === 1 ? "hidden" : "visible" }}>Voltar</button>
              <span style={{ flex: 1, textAlign: "center", fontSize: 13, color: "var(--color-muted)" }}>Etapa {step} de 4</span>
              {step < 4 ? <button type="button" onClick={() => setStep(step + 1)} style={gold}>Próximo</button> : <button type="button" onClick={create} disabled={busy} style={{ ...gold, opacity: busy ? 0.6 : 1 }}>{busy ? "Criando…" : "Criar campanha e abrir mesa"}</button>}
            </div>
          </section>

          <aside style={{ flex: "1 1 320px", display: "flex", flexDirection: "column", gap: 20, minWidth: 0 }}>
            <div className="card" style={{ padding: 0, overflow: "hidden" }}>
              <div style={{ height: 150, ...coverBg, display: "flex", alignItems: "flex-start", justifyContent: "flex-end", padding: 12, boxSizing: "border-box" }}>
                <span style={{ fontSize: 12, fontWeight: 600, padding: "4px 10px", borderRadius: 99, background: "var(--color-gold)", color: "#0D0D0B" }}>Mestre</span>
              </div>
              <div style={{ padding: 18, display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontSize: 12, color: "var(--color-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Prévia em &quot;Meus Jogos&quot;</span>
                <span style={{ fontSize: 19, fontWeight: 700, color: "var(--color-title)", overflowWrap: "anywhere" }}>{name || "Nome da campanha"}</span>
                <span style={{ fontSize: 14, color: "var(--color-muted)" }}>{fmt} · Ordem Paranormal · {d.vis === "publica" ? "Pública" : "Privada"}</span>
                <span className="sr-only">Mestre: {username}</span>
              </div>
            </div>
            <div className="card" style={{ padding: 24, display: "flex", flexDirection: "column", gap: 10 }}>
              <span style={{ ...H2, fontSize: 17 }}>Antes de abrir a mesa</span>
              {([["Nome da campanha", !!name.trim()], ["Formato escolhido", true], ["Pelo menos 1 jogador convidado", invited.length > 0], ["Data da primeira sessão", !!d.firstDate]] as const).map(([label, ok]) => (
                <span key={label} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, color: "var(--color-text)" }}><span style={dot(ok)} />{label}<span className="sr-only">{ok ? " (feito)" : " (pendente)"}</span></span>
              ))}
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
