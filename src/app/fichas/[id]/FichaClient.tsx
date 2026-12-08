"use client";
import { ask } from "@/components/Confirm";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { call, upload } from "@/lib/client";
import { ElementIcon } from "@/components/ElementIcon";
import { RollOverlay } from "@/components/RollOverlay";
import { GlideSelect } from "@/components/GlideSelect";
import { D20 } from "@/components/Icons";
import { ThemeButton } from "@/components/ThemePicker";
import {
  ALCANCE, ATTRS, ATTR_FULL, CATEGORIAS, CLASSES, compute, EL_COLOR, ELEMENTS, EXECUCAO, NEX_OPTS, ORIGENS, PATENTES, RITUAL_COST,
  generateCharacter, portraitUrl, rollDice, signed, type Attr, type Classe, type RollResult, type Sheet,
  skillAllowance,
} from "@/lib/rules";
import { PresetImagePicker } from "@/components/PresetImagePicker";
import { HAB_TIPOS, toEntry } from "@/lib/homebrew";
import { HomebrewPicker, SaveHomebrew } from "./HomebrewPicker";

const POS: Record<Attr, [number, number]> = { AGI: [124, 2], FOR: [10, 84], INT: [238, 84], PRE: [54, 216], VIG: [194, 216] };
const TABS = [["agente", "Agente"], ["inv", "Habilidades e inventário"], ["rituais", "Rituais"], ["desc", "Descrição"]] as const;
const RES = [["pv", "PV", "Pontos de vida", "var(--color-accent)"], ["pe", "PE", "Pontos de esforço", "var(--color-gold)"], ["san", "SAN", "Sanidade", "var(--color-text)"]] as const;
const num = (v: string) => (v === "" || v === "-" ? 0 : Math.round(Number(v)) || 0);

export function FichaClient({ id, initial, back }: { id: number; initial: Sheet; back: string }) {
  const router = useRouter();
  const [s, setS] = useState(initial);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("agente");
  const [editAttrs, setEditAttrs] = useState(!initial.classe);
  const [status, setStatus] = useState<"saved" | "dirty" | "saving" | "error">("saved");
  const [roll, setRoll] = useState<RollResult | null>(null);
  const [note, setNote] = useState("");
  const c = useMemo(() => compute(s), [s]);
  const allow = useMemo(() => skillAllowance(s), [s]);
  const latest = useRef(s);
  latest.current = s;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const save = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    setStatus("saving");
    try { await call("/api/sheets/" + id, "PUT", { data: latest.current }); setStatus("saved"); }
    catch { setStatus("error"); }
  }, [id]);
  /** Altera a ficha e agenda o salvamento automático. */
  const up = useCallback((patch: Partial<Sheet> | ((cur: Sheet) => Partial<Sheet>)) => {
    setS((cur) => ({ ...cur, ...(typeof patch === "function" ? patch(cur) : patch) }));
    setStatus("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(save, 1200);
  }, [save]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const doRoll = (label: string, expr: string, kind: "test" | "sum" = "test") => {
    const r = rollDice(label, expr, kind);
    if (r) { r.who = s.name || undefined; setRoll(r); } else setNote(`Não entendi os dados "${expr}". Use o formato 2d6+3.`);
  };
  const setClasse = (classe: Classe | "") => up((cur) => {
    const next = { ...cur, classe, trilha: "" };
    return { classe, trilha: "", cur: classe ? { ...compute(next).max } : cur.cur };
  });
  const applyOrigem = () => {
    const per = ORIGENS[s.origem] || [];
    if (!per.length) { setNote("Esta origem não tem perícias fixas: combine com o mestre e marque na lista."); return; }
    up((cur) => ({ treino: { ...cur.treino, ...Object.fromEntries(per.map((p) => [p, Math.max(5, cur.treino[p] || 0)])) } }));
    setNote("Perícias de " + s.origem + " marcadas como treinadas: " + per.join(" e ") + ".");
  };
  const portrait = async (file?: File) => {
    if (!file) return;
    try { const f = await upload(file); up({ portrait: f.id }); } catch (e) { setNote((e as Error).message); }
  };
  const importPdf = async (file?: File) => {
    if (!file) return;
    try {
      const { sheetFromPdf } = await import("@/lib/pdfImport");
      const data = await sheetFromPdf(await file.arrayBuffer());
      if (!await ask({ title: `Importar "${data.name || file.name}"?`, text: "Os campos preenchidos no PDF substituem os desta ficha.", ok: "Importar" })) return;
      up(data);
      setEditAttrs(false);
      setNote("Ficha importada do PDF. Confira os ataques e as habilidades: o PDF guarda esses campos como texto livre.");
    } catch (e) { setNote((e as Error).message || "Não consegui ler este PDF."); }
  };
  const generate = async () => {
    if (!await ask({
      title: "Gerar ficha aleatória?",
      text: "A geração substituirá classe, origem, trilha, atributos, perícias, proficiências, itens, habilidades e rituais. NEX, nome, jogador, retrato e descrição serão mantidos.",
      ok: "Gerar ficha",
    })) return;
    up((cur) => generateCharacter(cur));
    setEditAttrs(true);
    setNote("Ficha gerada. Confira os atributos e complete os detalhes do personagem.");
  };
  const remove = async () => {
    if (!await ask({ title: "Apagar esta ficha?", text: "Não dá para desfazer.", ok: "Apagar", danger: true })) return;
    await call("/api/sheets/" + id, "DELETE");
    router.push("/?aba=fichas"); router.refresh();
  };
  const listSet = <K extends "attacks" | "habs" | "itens" | "rituais">(key: K, i: number, patch: Partial<Sheet[K][number]>) =>
    up((cur) => ({ [key]: (cur[key] as object[]).map((x, j) => (j === i ? { ...x, ...patch } : x)) } as Partial<Sheet>));
  const listDel = (key: "attacks" | "habs" | "itens" | "rituais", i: number) => up((cur) => ({ [key]: (cur[key] as object[]).filter((_, j) => j !== i) } as Partial<Sheet>));

  const statusText = { saved: "Salvo", dirty: "Alterações não salvas", saving: "Salvando…", error: "Erro ao salvar" }[status];
  const cell = "min-h-9 w-full rounded-md border border-line bg-bg px-2 text-sm text-text";

  return (
    <div className="min-h-screen">
      <header className="flex flex-wrap items-center gap-4 border-b border-line bg-card px-5 py-3.5 md:px-10">
        <Link href={back} className="flex min-h-11 items-center gap-2">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
          {back.startsWith("/mesa") ? "Voltar para a mesa" : "Minhas Fichas"}
        </Link>
        <span className="flex-1" />
        <span className="flex items-center gap-2 text-sm" style={{ color: c.avisos.length ? "var(--color-gold)" : "var(--color-muted)" }} title={c.avisos.join("\n")}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={c.avisos.length ? "currentColor" : "var(--color-accent)"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={c.avisos.length ? "M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" : "M20 6L9 17l-5-5"} /></svg>
          {c.avisos.length ? c.avisos.length + (c.avisos.length === 1 ? " aviso das regras" : " avisos das regras") : "Regras do sistema validadas"}
        </span>
        <span className="text-sm text-muted" aria-live="polite">{statusText}</span>
        <ThemeButton />
        <label className="btn btn-line cursor-pointer" title="Preenche esta ficha a partir da ficha de agente oficial em PDF editável">Importar PDF
          <input type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => { void importPdf(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        <button onClick={() => { void generate(); }} className="btn btn-line">Gerar ficha aleatória</button>
        <button onClick={() => window.print()} className="btn btn-line">Exportar PDF</button>
        <button onClick={save} disabled={status === "saving"} className="btn btn-gold">Salvar ficha</button>
      </header>

      <main className="mx-auto flex max-w-[1360px] flex-col gap-5 px-5 pb-16 pt-7 md:px-10">
        <section className="card flex flex-wrap items-end gap-5">
          <div className="flex w-full max-w-[360px] flex-col gap-3">
            <div className="flex items-center gap-3">
              <span className="ph flex h-24 w-24 flex-none items-center justify-center overflow-hidden rounded-[14px] border-2 border-accent text-center text-xs text-muted">
                {portraitUrl(s.portrait) ? <img src={portraitUrl(s.portrait)!} alt="Retrato do agente" className="h-full w-full object-cover" /> : "Sem retrato"}
              </span>
              <label className="btn btn-dash btn-sm cursor-pointer">{s.portrait ? "Trocar imagem" : "Enviar imagem"}
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" onChange={(e) => { void portrait(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
              <Link href={"/tokens?ficha=" + id} className="btn btn-ghost btn-sm flex items-center">Criar token</Link>
            </div>
            <PresetImagePicker value={portraitUrl(s.portrait)} onChange={(portrait) => up({ portrait })} />
          </div>
          <div className="grid flex-[1_1_760px] grid-cols-2 gap-3 md:grid-cols-6">
            <label className="lb col-span-2 md:col-span-3">Personagem<input className="f" placeholder="Nome do agente" value={s.name} onChange={(e) => up({ name: e.target.value })} maxLength={60} /></label>
            <label className="lb col-span-2 md:col-span-3">Jogador<input className="f" value={s.player} onChange={(e) => up({ player: e.target.value })} maxLength={40} /></label>
            <div className="lb col-span-2"><span>Origem</span><GlideSelect label="Origem" placeholder="Escolha uma origem" options={Object.keys(ORIGENS)} value={s.origem} onChange={(v) => up({ origem: v })} /></div>
            <div className="lb col-span-2"><span>Classe</span><GlideSelect label="Classe" placeholder="Escolha uma classe" options={Object.keys(CLASSES)} value={s.classe} onChange={(v) => setClasse(v as Classe | "")} /></div>
            <div className="lb col-span-2"><span>Trilha</span><GlideSelect label="Trilha" disabled={!s.classe || s.nex < 10} placeholder={s.nex < 10 ? "Disponível em NEX 10%" : "Escolha uma trilha"} options={c.trilhas} value={s.trilha} onChange={(v) => up({ trilha: v })} /></div>
            <div className="lb"><span>NEX</span><GlideSelect label="NEX" options={NEX_OPTS.map((n) => ({ value: String(n), label: n + "%" }))} value={String(s.nex)} onChange={(v) => up({ nex: Number(v) })} /></div>
            <div className="lb">PE / rodada<span className="f calc">{c.peRodada}</span></div>
            <label className="lb">Deslocamento<input className="f" value={s.desloc} onChange={(e) => up({ desloc: e.target.value })} maxLength={20} /></label>
            <div className="lb col-span-2 justify-end md:col-span-3">
              {s.origem && <button onClick={applyOrigem} className="btn btn-ghost btn-sm self-start normal-case tracking-normal">Marcar perícias da origem</button>}
              <span className="text-[13px] normal-case tracking-normal">Valores em destaque são calculados pela plataforma a partir das regras.</span>
            </div>
          </div>
        </section>

        {(c.avisos.length > 0 || note) && (
          <div className="no-print flex flex-col gap-1 rounded-xl border border-gold-dim bg-gold-deep/40 px-4 py-3 text-sm">
            {note && <p className="m-0 flex justify-between gap-3 text-info">{note}<button onClick={() => setNote("")} aria-label="Fechar aviso" className="cursor-pointer border-0 bg-transparent text-text">×</button></p>}
            {c.avisos.map((a) => <p key={a} className="m-0 text-accent">• {a}</p>)}
          </div>
        )}

        <div role="tablist" className="no-print flex flex-wrap gap-2 self-start rounded-xl bg-card p-1.5">
          {TABS.map(([tid, label]) => <button key={tid} role="tab" aria-selected={tab === tid} onClick={() => setTab(tid)} className={"min-h-11 cursor-pointer rounded-lg border-0 px-[18px] text-[15px] font-medium " + (tab === tid ? "bg-gold text-bg" : "bg-transparent text-text")}>{label}</button>)}
        </div>

        {tab === "agente" && (
          <>
            <div className="flex flex-wrap items-start gap-5">
              <div className="flex min-w-0 flex-[1_1_400px] flex-col gap-5">
                <section className="card">
                  <div className="mb-3.5 flex items-center gap-3">
                    <h2 className="h2 !mb-0 flex-1">Atributos</h2>
                    <span className="text-xs text-muted">{c.gastos}/{c.pontos} pontos</span>
                    <button onClick={() => setEditAttrs(!editAttrs)} className="btn btn-ghost btn-sm no-print">{editAttrs ? "Concluir" : "Editar"}</button>
                  </div>
                  <div className="attr-wheel relative mx-auto h-80 w-[340px]">
                    <svg viewBox="0 0 340 320" className="absolute inset-0 h-full w-full" aria-hidden="true"><polygon points="170,48 56,130 100,262 240,262 284,130" fill="none" stroke="var(--color-line)" strokeWidth="1.5" strokeDasharray="4 5" /><circle cx="170" cy="160" r="62" fill="#0D0D0B" stroke="var(--color-gold-dim)" /></svg>
                    <span className="absolute left-[112px] top-[150px] w-[116px] text-center text-[15px] font-bold tracking-[0.1em] text-title">ATRIBUTOS</span>
                    {ATTRS.map((a) => (
                      <div key={a} className="absolute flex h-[92px] w-[92px] flex-col items-center justify-center rounded-full border-2 border-accent bg-card" style={{ left: POS[a][0], top: POS[a][1] }}>
                        {editAttrs ? (
                          <>
                            <span className="text-[10px] tracking-wider text-muted">{a}</span>
                            <div className="flex items-center gap-1">
                              <button aria-label={"Diminuir " + ATTR_FULL[a]} onClick={() => up((cur) => ({ attrs: { ...cur.attrs, [a]: Math.max(0, cur.attrs[a] - 1) } }))} className="h-7 w-7 cursor-pointer rounded-md border border-line bg-bg text-text">−</button>
                              <span className="w-5 text-center text-2xl font-bold text-title">{s.attrs[a]}</span>
                              <button aria-label={"Aumentar " + ATTR_FULL[a]} onClick={() => up((cur) => ({ attrs: { ...cur.attrs, [a]: Math.min(10, cur.attrs[a] + 1) } }))} className="h-7 w-7 cursor-pointer rounded-md border border-line bg-bg text-text">+</button>
                            </div>
                          </>
                        ) : (
                          <button aria-label={"Rolar teste de " + ATTR_FULL[a]} onClick={() => doRoll(ATTR_FULL[a], s.attrs[a] + "d20")} className="flex h-full w-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full border-0 bg-transparent text-text hover:bg-high">
                            <span className="text-[10px] uppercase tracking-wider text-muted">{ATTR_FULL[a]}</span>
                            <span className="text-[26px] font-bold leading-none text-title">{s.attrs[a]}</span>
                            <span className="text-[11px] font-semibold text-accent">{a}</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  <p className="mb-0 mt-2 text-center text-[13px] text-muted">{editAttrs ? "Todos começam em 1; distribua os pontos. Reduzir um atributo para 0 libera 1 ponto." : "Clique num atributo para rolar o teste (1 dado por ponto)."}</p>
                </section>

                <section className="card flex flex-col gap-4">
                  {RES.map(([k, short, label, color]) => {
                    const max = c.max[k], v = Math.min(s.cur[k], max);
                    const set = (n: number) => up((cur) => ({ cur: { ...cur.cur, [k]: Math.max(0, Math.min(max, n)) } }));
                    return (
                      <div key={k} className="flex flex-col gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="w-12 text-[22px] font-bold text-title">{short}</span>
                          <span className="flex-1 text-[13px] uppercase tracking-wider text-muted">{label}</span>
                          <button aria-label={"Diminuir " + label} onClick={() => set(v - 1)} className="h-11 w-11 cursor-pointer rounded-[10px] border border-line bg-bg text-xl text-text">−</button>
                          <span className="min-w-[84px] text-center text-[13px] text-muted">Atuais<span className="block text-lg font-bold text-title">{v} / {max}</span></span>
                          <button aria-label={"Aumentar " + label} onClick={() => set(v + 1)} className="h-11 w-11 cursor-pointer rounded-[10px] border border-line bg-bg text-xl text-text">+</button>
                        </div>
                        <div className="h-2.5 overflow-hidden rounded-[5px] bg-bg"><div className="h-full transition-[width]" style={{ width: (max ? Math.round((v / max) * 100) : 0) + "%", background: color }} /></div>
                      </div>
                    );
                  })}
                  <div className="flex flex-wrap items-end gap-2.5 border-t border-line pt-3">
                    <span className="flex-1 text-[13px] text-muted" style={{ minWidth: 150 }}>Ajuste no máximo<span className="block text-xs">Poderes, itens ou regra da casa. Soma ao cálculo do livro.</span></span>
                    {RES.map(([k, short]) => <label key={k} className="lb w-[72px]">{short}<input className="f" inputMode="numeric" aria-label={"Ajuste no máximo de " + short} value={s.extra[k]} onChange={(e) => up((cur) => ({ extra: { ...cur.extra, [k]: num(e.target.value) } }))} /></label>)}
                  </div>
                </section>

                <section className="card flex flex-col gap-3.5">
                  <div className="flex flex-wrap items-center gap-3.5">
                    <div className="flex h-[84px] w-[76px] flex-col items-center justify-center bg-gold text-bg" style={{ borderRadius: "14px 14px 38px 38px" }}>
                      <span className="text-[11px] tracking-[0.08em]">DEFESA</span><span className="text-3xl font-bold">{c.defesa}</span>
                    </div>
                    <div className="flex flex-wrap items-end gap-2 text-base font-semibold text-title">
                      <span className="pb-3">= 10 + AGI ({s.attrs.AGI}) +</span>
                      <label className="lb w-[72px]">Equip.<input className="f" inputMode="numeric" value={s.def.equip} onChange={(e) => up((cur) => ({ def: { ...cur.def, equip: num(e.target.value) } }))} /></label>
                      <span className="pb-3">+</span>
                      <label className="lb w-[72px]">Outros<input className="f" inputMode="numeric" value={s.def.outros} onChange={(e) => up((cur) => ({ def: { ...cur.def, outros: num(e.target.value) } }))} /></label>
                    </div>
                  </div>
                  <label className="lb">Proteção<input className="f" placeholder="Proteção equipada" value={s.protecao} onChange={(e) => up({ protecao: e.target.value })} /></label>
                  <label className="lb">Resistências<input className="f" placeholder="Resistências a dano / elementos" value={s.resist} onChange={(e) => up({ resist: e.target.value })} /></label>
                </section>
              </div>

              <section className="card min-w-0 flex-[999_1_600px]">
                <div className="mb-3 flex flex-wrap items-center gap-3">
                  <h2 className="h2 !mb-0 flex-1">Perícias</h2>
                  <button onClick={async () => { if (await ask({ title: "Limpar perícias?", text: "Zera o treino e os outros bônus de todas as perícias.", ok: "Limpar", danger: true })) up({ treino: {}, outros: {} }); }} className="btn btn-ghost btn-sm no-print">Limpar perícias</button>
                </div>
                {allow ? <p className="mb-3 mt-0 text-[13px] text-muted">Treinadas: <b style={{ color: allow.usadas > allow.total ? "var(--color-err)" : "var(--color-title)" }}>{allow.usadas} de {allow.total}</b> · {allow.texto}</p> : <p className="mb-3 mt-0 text-[13px] text-muted">Escolha uma classe para saber quantas perícias você pode treinar.</p>}
                <div className="skill-grid grid gap-2 border-b border-line px-2 pb-2 text-[11px] uppercase tracking-wider text-muted">
                  <span>Perícia</span><span>Dados</span><span>Treino</span><span>Outros</span><span>Bônus</span><span />
                </div>
                {c.skills.map((k) => {
                  const profI: number = k.name === "Profissão" ? 0 : k.name === "Profissão 2" ? 1 : -1;
                  return (
                    <div key={k.name} className="skill-grid grid items-center gap-2 border-b border-[#2A2925] px-2 py-1" style={{ background: k.treino ? "rgb(var(--gold-rgb) / .12)" : undefined }}>
                      <span className="flex items-center gap-1 text-sm text-title">
                        {profI >= 0 ? <>Profissão <input aria-label="Qual profissão" placeholder="qual?" value={s.prof[profI]} onChange={(e) => up((cur) => { const p: string[] = [...cur.prof]; p[profI] = e.target.value; return { prof: [p[0], p[1]] }; })} className="min-w-0 flex-1 rounded border border-line bg-bg px-1.5 py-0.5 text-sm text-text" /></> : k.name}
                        <span className="font-bold text-accent">{k.mark}</span>
                      </span>
                      <span className="text-[13px] text-muted">{k.attr}</span>
                      <button aria-label={"Mudar treino de " + k.label} onClick={() => up((cur) => ({ treino: { ...cur.treino, [k.name]: [0, 5, 10, 15][([0, 5, 10, 15].indexOf(k.treino) + 1) % 4] } }))} className={"min-h-9 cursor-pointer rounded-md text-sm font-semibold " + (k.treino ? "border-0 bg-gold text-bg" : "border border-line bg-bg text-text")}>+{k.treino}</button>
                      <input aria-label={"Outros bônus de " + k.label} inputMode="numeric" value={s.outros[k.name] ?? 0} onChange={(e) => up((cur) => ({ outros: { ...cur.outros, [k.name]: num(e.target.value) } }))} className="min-h-9 w-full rounded-md border border-line bg-bg text-center text-sm text-text" />
                      <span className="text-center text-base font-bold text-title">{signed(k.bonus)}</span>
                      <button aria-label={"Rolar " + k.label} disabled={k.blocked} title={k.blocked ? "Somente treinada" : "Rolar " + k.expr} onClick={() => doRoll(k.label, k.expr)} className="no-print flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border-0 bg-gold text-bg">
                        <D20 />
                      </button>
                    </div>
                  );
                })}
                <p className="mb-0 mt-3 text-[13px] text-muted"><b className="text-accent">+</b> Penalidade de carga · <b className="text-accent">*</b> Somente treinada · Treino: clique para alternar entre +0, +5, +10 e +15.</p>
              </section>
            </div>

            <section className="card">
              <div className="mb-3 flex items-center gap-3">
                <h2 className="h2 !mb-0 flex-1">Ataques</h2>
                <button onClick={() => up((cur) => ({ attacks: [...cur.attacks, { nome: "", pericia: "Luta", bonus: 0, dano: "1d6", crit: "", alcance: "" }] }))} className="btn btn-dash btn-sm no-print">+ Ataque</button>
              </div>
              <div className="overflow-x-auto"><div className="min-w-[820px]">
                <div className="grid gap-2.5 border-b border-line px-2 pb-2 text-[11px] uppercase tracking-wider text-muted" style={{ gridTemplateColumns: "2fr 1.1fr .6fr 1fr .9fr 1.4fr 96px 96px 40px" }}>
                  <span>Ataque</span><span>Perícia</span><span>Bônus</span><span>Teste</span><span>Dano</span><span>Crítico / Alcance</span><span /><span /><span />
                </div>
                {c.attacks.map((k, i) => (
                  <div key={i} className="grid items-center gap-2.5 border-b border-line px-2 py-2 text-sm" style={{ gridTemplateColumns: "2fr 1.1fr .6fr 1fr .9fr 1.4fr 96px 96px 40px" }}>
                    <input className={cell + " font-semibold !text-title"} placeholder="Nome da arma" value={k.nome} onChange={(e) => listSet("attacks", i, { nome: e.target.value })} />
                    <GlideSelect label="Perícia do ataque" options={["Luta", "Pontaria"]} value={k.pericia} onChange={(v) => listSet("attacks", i, { pericia: v as "Luta" | "Pontaria" })} />
                    <input className={cell + " text-center"} inputMode="numeric" aria-label="Bônus extra" value={k.bonus} onChange={(e) => listSet("attacks", i, { bonus: num(e.target.value) })} />
                    <span className="font-semibold text-title">{k.expr}</span>
                    <input className={cell} aria-label="Dano" placeholder="1d6+2" value={k.dano} onChange={(e) => listSet("attacks", i, { dano: e.target.value })} />
                    <span className="flex gap-1"><input className={cell} aria-label="Crítico" placeholder="Crítico" title="Margem e multiplicador de crítico da arma, ex.: 19/x2" value={k.crit} onChange={(e) => listSet("attacks", i, { crit: e.target.value })} /><input className={cell} aria-label="Alcance" placeholder="Alcance" value={k.alcance} onChange={(e) => listSet("attacks", i, { alcance: e.target.value })} /></span>
                    <button onClick={() => doRoll((k.nome || "Ataque") + " · teste", k.expr)} className="btn btn-gold btn-sm no-print">Atacar</button>
                    <button onClick={() => doRoll((k.nome || "Ataque") + " · dano", k.dano, "sum")} className="btn btn-line btn-sm no-print">Dano</button>
                    <button aria-label={"Remover " + (k.nome || "ataque")} onClick={() => listDel("attacks", i)} className="no-print h-9 w-9 cursor-pointer rounded-lg border border-line bg-bg text-text">×</button>
                  </div>
                ))}
              </div></div>
            </section>
          </>
        )}

        {tab === "inv" && (
          <div className="flex flex-wrap items-start gap-5">
            <section className="card min-w-0 flex-[1_1_420px]">
              <h2 className="h2">Habilidades</h2>
              <div className="mb-3.5 flex flex-wrap items-center gap-x-[18px] gap-y-2 border-b border-line pb-3.5 text-sm">
                <span className="w-full text-xs uppercase tracking-wider text-muted">Proficiências</span>
                <span className="text-muted">Armas:</span>
                {([["simples", "Simples"], ["taticas", "Táticas"], ["pesadas", "Pesadas"]] as const).map(([k, l]) => <label key={k} className="flex items-center gap-1.5"><input type="checkbox" checked={s.profic[k]} onChange={(e) => up((cur) => ({ profic: { ...cur.profic, [k]: e.target.checked } }))} />{l}</label>)}
                <span className="ml-2 text-muted">Proteções:</span>
                {([["protLeves", "Leves"], ["protPesadas", "Pesadas"]] as const).map(([k, l]) => <label key={k} className="flex items-center gap-1.5"><input type="checkbox" checked={s.profic[k]} onChange={(e) => up((cur) => ({ profic: { ...cur.profic, [k]: e.target.checked } }))} />{l}</label>)}
              </div>
              <div className="flex flex-col gap-2.5">
                {s.habs.map((h, i) => (
                  <div key={i} className="flex flex-col gap-2 rounded-[10px] border border-line bg-bg p-3.5">
                    <div className="flex gap-2">
                      <input className={cell + " flex-1 font-semibold !text-title"} placeholder="Nome da habilidade" value={h.nome} onChange={(e) => listSet("habs", i, { nome: e.target.value })} />
                      <span className="w-36 flex-none"><GlideSelect label="Tipo de habilidade" options={HAB_TIPOS} value={h.tipo} onChange={(v) => listSet("habs", i, { tipo: v })} /></span>
                      <button aria-label="Remover habilidade" onClick={() => listDel("habs", i)} className="h-9 w-9 flex-none cursor-pointer rounded-lg border border-line bg-card text-text">×</button>
                    </div>
                    <textarea className={cell + " min-h-16 py-2"} placeholder="Custo em PE e descrição curta" value={h.desc} onChange={(e) => listSet("habs", i, { desc: e.target.value })} />
                    <SaveHomebrew kind="habilidade" entry={h} />
                  </div>
                ))}
                {!s.habs.length && <p className="m-0 text-sm text-muted">Cadastre aqui o poder de origem, as habilidades de classe e de trilha.</p>}
                <div className="flex flex-wrap gap-2.5">
                  <button onClick={() => up((cur) => ({ habs: [...cur.habs, { nome: "", tipo: cur.habs.length ? "Classe" : "Origem", desc: "" }] }))} className="btn btn-dash flex-1">+ Habilidade</button>
                  <HomebrewPicker sheetId={id} kind="habilidade" onPick={(o) => up((cur) => ({ habs: [...cur.habs, toEntry("habilidade", o)] }))} />
                </div>
              </div>
            </section>

            <section className="card min-w-0 flex-[999_1_560px]">
              <h2 className="h2">Inventário</h2>
              <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-6">
                <label className="lb md:col-span-2">Pontos de prestígio<input className="f" inputMode="numeric" value={s.prestigio} onChange={(e) => up({ prestigio: Math.max(0, num(e.target.value)) })} /></label>
                <div className="lb md:col-span-4"><span>Patente</span><GlideSelect label="Patente" options={PATENTES.map((p) => ({ value: p.nome, label: `${p.nome} (${p.pp}+ PP)` }))} value={s.patente} onChange={(v) => up({ patente: v })} /></div>
                <div className="lb col-span-2 md:col-span-3">Limite de itens
                  <div className="grid grid-cols-4 gap-1.5">
                    {c.patente.itens.map((n, i) => <span key={i} className="f calc !flex-col !items-center justify-center !p-1 text-[11px]" style={c.porCat[i] > n ? { borderColor: "#E06A4E" } : undefined}>{CATEGORIAS[i + 1]}<b className="text-[15px]">{c.porCat[i]} / {n}</b></span>)}
                  </div>
                </div>
                <div className="lb md:col-span-2">Limite de crédito<span className="f calc">{c.patente.credito}</span></div>
                <div className="lb">Carga<span className="f calc" style={c.sobrecarga ? { borderColor: "#E06A4E", color: "#E06A4E" } : undefined}>{c.carga} / {c.cargaMax}</span></div>
              </div>
              <div className="inv-grid grid gap-2.5 border-b border-line px-2 pb-2 text-[11px] uppercase tracking-wider text-muted"><span>Item</span><span>Categoria</span><span>Espaços</span><span /></div>
              {s.itens.map((it, i) => (
                <div key={i} className="inv-grid grid items-center gap-2.5 border-b border-line px-2 py-2">
                  <input className={cell + " !text-title"} placeholder="Nome do item" value={it.nome} onChange={(e) => listSet("itens", i, { nome: e.target.value })} />
                  <GlideSelect label="Categoria" options={CATEGORIAS} value={it.cat} onChange={(v) => listSet("itens", i, { cat: v })} />
                  <input className={cell + " text-center"} aria-label="Espaços" inputMode="numeric" value={it.esp} onChange={(e) => listSet("itens", i, { esp: Math.max(0, num(e.target.value)) })} />
                  <span className="flex gap-1.5"><SaveHomebrew kind="equip" entry={it} compact /><button aria-label={"Remover " + (it.nome || "item")} onClick={() => listDel("itens", i)} className="h-10 w-10 cursor-pointer rounded-lg border border-line bg-bg text-text">×</button></span>
                </div>
              ))}
              <div className="mt-3 flex flex-wrap gap-2.5">
                <button onClick={() => up((cur) => ({ itens: [...cur.itens, { nome: "", cat: "0", esp: 1 }] }))} className="btn btn-dash flex-1">+ Item</button>
                <HomebrewPicker sheetId={id} kind="equip" onPick={(o) => up((cur) => ({ itens: [...cur.itens, toEntry("equip", o)] }))} />
              </div>
            </section>
          </div>
        )}

        {tab === "rituais" && (
          <section className="card">
            <div className="mb-4 flex flex-wrap items-center gap-4">
              <h2 className="h2 !mb-0 flex-1">Ficha de rituais</h2>
              <span className="flex items-center gap-2 text-[13px] text-muted">DT dos rituais<span className="rounded-lg bg-gold px-3.5 py-1.5 text-lg font-bold text-bg shadow-gold" title="10 + limite de PE por rodada + Presença">{c.dtRitual}</span></span>
              <span className="rounded-lg border border-line px-3 py-2 text-[13px] text-muted">Custo por círculo: 1º 1 PE · 2º 3 PE · 3º 6 PE · 4º 10 PE</span>
              <button onClick={() => up((cur) => ({ rituais: [...cur.rituais, { nome: "", el: "", circ: 1, exec: EXECUCAO[0], alcance: ALCANCE[0], alvo: "", dur: "", resist: "", efeito: "" }] }))} className="btn btn-dash btn-sm">+ Ritual</button>
              <HomebrewPicker sheetId={id} kind="ritual" className="btn btn-dash btn-sm" onPick={(o) => up((cur) => ({ rituais: [...cur.rituais, toEntry("ritual", o)] }))} />
            </div>
            {!s.rituais.length && <p className="m-0 text-sm text-muted">Nenhum ritual conhecido.</p>}
            <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(380px, 100%), 1fr))" }}>
              {s.rituais.map((r, i) => {
                const ec = r.el ? EL_COLOR[r.el] : null;
                return (
                  <div key={i} className="flex flex-col gap-3 rounded-xl bg-bg p-[18px]" style={ec ? { border: "1px solid " + ec.c, boxShadow: `0 0 24px ${ec.c}33` } : { border: "1px solid var(--color-line)" }}>
                    <div className="flex items-end gap-2">
                      <label className="lb flex-1">Nome do ritual<input className="f !bg-card" placeholder="Nome do ritual" value={r.nome} onChange={(e) => listSet("rituais", i, { nome: e.target.value })} /></label>
                      <button aria-label="Remover ritual" onClick={() => listDel("rituais", i)} className="h-11 w-11 cursor-pointer rounded-lg border border-line bg-card text-text">×</button>
                    </div>
                    <div className="flex items-center gap-3 rounded-lg bg-card px-3.5 py-2.5" style={{ border: "1px dashed " + (ec ? ec.c + "99" : "var(--color-line)") }}>
                      <span className="text-[11px] uppercase tracking-wider text-muted">Sigilo</span>
                      <span className="sig flex-1 break-words text-[22px] leading-tight" aria-hidden="true" style={{ color: ec ? ec.c : "var(--color-text)", textShadow: ec ? `0 0 12px ${ec.c}80` : undefined }}>{r.nome || "nome do ritual"}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Elemento">
                      {ELEMENTS.map((name) => {
                        const on = r.el === name, e = EL_COLOR[name];
                        return <button key={name} role="radio" aria-checked={on} onClick={() => listSet("rituais", i, { el: name })} className="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[13px]" style={on ? { background: e.c, color: e.t, border: 0, fontWeight: 600 } : { background: "var(--color-card)", color: "var(--color-text)", border: "1px solid " + e.c + "66" }}><ElementIcon el={name} size={14} style={{ color: on ? e.t : e.c }} />{name}</button>;
                      })}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[13px] text-muted">Círculo
                      {[1, 2, 3, 4].map((n) => <button key={n} role="radio" aria-checked={r.circ === n} onClick={() => listSet("rituais", i, { circ: n })} className={"h-9 w-11 cursor-pointer rounded-md text-[13px] font-semibold " + (r.circ === n ? "border-0 bg-gold text-bg" : "border border-line bg-card text-text")}>{n}º</button>)}
                      <span className="ml-auto font-semibold text-title">Custo: {RITUAL_COST[r.circ - 1]} PE</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="lb"><span>Execução</span><GlideSelect label="Execução" bg="var(--color-card)" options={EXECUCAO} value={r.exec} onChange={(v) => listSet("rituais", i, { exec: v })} /></div>
                      <div className="lb"><span>Alcance</span><GlideSelect label="Alcance" bg="var(--color-card)" options={ALCANCE} value={r.alcance} onChange={(v) => listSet("rituais", i, { alcance: v })} /></div>
                      <label className="lb">Alvo<input className="f !bg-card" value={r.alvo} onChange={(e) => listSet("rituais", i, { alvo: e.target.value })} /></label>
                      <label className="lb">Duração<input className="f !bg-card" value={r.dur} onChange={(e) => listSet("rituais", i, { dur: e.target.value })} /></label>
                      <label className="lb col-span-2">Resistência<input className="f !bg-card" placeholder="Teste de resistência" value={r.resist} onChange={(e) => listSet("rituais", i, { resist: e.target.value })} /></label>
                    </div>
                    <label className="lb">Efeito<textarea className="f !min-h-[90px] !bg-card" placeholder="Descrição do efeito" value={r.efeito} onChange={(e) => listSet("rituais", i, { efeito: e.target.value })} /></label>
                    <SaveHomebrew kind="ritual" entry={r} />
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {tab === "desc" && (
          <section className="card">
            <h2 className="h2">Descrição</h2>
            <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))" }}>
              {([["aparencia", "Aparência", "Como o agente se parece"], ["personalidade", "Personalidade", "Traços, manias, medos"], ["historico", "Histórico", "Vida antes da Ordem"], ["objetivo", "Objetivo", "O que o agente busca"]] as const).map(([k, l, ph]) => (
                <label key={k} className="lb">{l}<textarea className="f !min-h-[140px]" placeholder={ph} value={s.desc[k]} onChange={(e) => up((cur) => ({ desc: { ...cur.desc, [k]: e.target.value } }))} /></label>
              ))}
            </div>
            <button onClick={remove} className="btn btn-ghost mt-6 !border-err !text-err">Apagar ficha</button>
          </section>
        )}
      </main>
      <RollOverlay roll={roll} onClose={() => setRoll(null)} />
    </div>
  );
}
