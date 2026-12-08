"use client";
import { ask } from "@/components/Confirm";
import { useEffect, useMemo, useState } from "react";
import { call, upload } from "@/lib/client";
import { ALCANCE, ATTRS, CATEGORIAS, EL_COLOR, ELEMENTS, EXECUCAO, RITUAL_COST } from "@/lib/rules";
import { emptyHb, HAB_TIPOS, isHbKind, summary, type HbFields } from "@/lib/homebrew";
import { THREAT_SKILLS } from "@/lib/threats";
import { HB_LISTS, emptyData, emptyStats, isAudioKind, THREAT_KINDS, THREAT_SIZES, toThreat, type ThreatStats, type VaultData, type VaultItem, type VaultKind } from "@/lib/acervo";
import { ElementIcon } from "@/components/ElementIcon";
import { GlideSelect } from "@/components/GlideSelect";
import { Icon, I } from "@/components/Icons";
import { ThreatSheet } from "@/components/ThreatSheet";
import { PresetImagePicker } from "@/components/PresetImagePicker";

const TABS: { kind: VaultKind; label: string; one: string; icon: string; hint: string }[] = [
  { kind: "npc", label: "NPCs", one: "NPC", icon: I.person, hint: "Na mesa: aba NPCs → “Do meu acervo”. Dá para mostrar aos jogadores e pôr o token no mapa." },
  { kind: "ameaca", label: "Ameaças", one: "ameaça", icon: I.eye, hint: "Na mesa: “+ Token de criatura”. Suas ameaças aparecem no topo da lista, com ficha e rolagens." },
  { kind: "item", label: "Itens", one: "item", icon: I.bag, hint: "Na mesa: aba Itens → “Do meu acervo”. Entregue para todos ou para um jogador." },
  { kind: "pista", label: "Pistas", one: "pista", icon: I.search, hint: "Na mesa: aba Pistas → “Do meu acervo”. Entra oculta até você revelar." },
  { kind: "mapa", label: "Mapas", one: "mapa", icon: I.map, hint: "Na mesa: “Mapa e som” → Mapa. Seus mapas aparecem marcados como “Do acervo”." },
  { kind: "musica", label: "Músicas", one: "música", icon: I.music, hint: "Na mesa: “Mapa e som” → Música de fundo → “Do meu acervo”." },
  { kind: "efeito", label: "Efeitos", one: "efeito", icon: I.sfx, hint: "Na mesa: “Mapa e som” → Efeitos sonoros → “Do meu acervo”. Toca uma vez, por cima de tudo." },
  { kind: "atmosfera", label: "Atmosferas", one: "atmosfera", icon: I.wind, hint: "Na mesa: “Mapa e som” → Atmosfera → “Do meu acervo”. Toca em loop, misturada com as outras." },
  { kind: "habilidade", label: "Habilidades", one: "habilidade", icon: I.star, hint: "Na ficha: Habilidades → “Do acervo”. Seus jogadores também podem copiar nas fichas deles." },
  { kind: "ritual", label: "Rituais", one: "ritual", icon: I.sigil, hint: "Na ficha: Rituais → “Do acervo”. Seus jogadores também podem copiar nas fichas deles." },
  { kind: "equip", label: "Equipamentos", one: "equipamento", icon: I.pack, hint: "Na ficha: Inventário → “Do acervo”. Seus jogadores também podem copiar nas fichas deles." },
];
const norm = (x: string) => x.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
type Draft = { id: number | null; kind: VaultKind; name: string; data: VaultData };

export function AcervoClient({ initial, camps }: { initial: VaultItem[]; camps: { id: number; name: string }[] }) {
  /** Filtro por campanha: "" = tudo, "0" = sem campanha, ou o id da campanha. */
  const [camp, setCamp] = useState("");
  const [items, setItems] = useState(initial);
  const [kind, setKind] = useState<VaultKind>("npc");
  const [q, setQ] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [view, setView] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const meta = TABS.find((t) => t.kind === kind)!;

  useEffect(() => { const a = new URLSearchParams(window.location.search).get("aba"); const t = TABS.find((x) => x.kind === a || norm(x.label) === a); if (t) setKind(t.kind); }, []);
  const list = useMemo(() => items.filter((i) => i.kind === kind && (!camp || (camp === "0" ? !i.data.camps.length : i.data.camps.includes(Number(camp)))) && (!q.trim() || norm(i.name + " " + i.data.desc + " " + (i.data.el || "")).includes(norm(q.trim())))), [items, kind, q, camp]);
  const viewed = items.find((i) => i.id === view && i.kind === "ameaca");

  const set = (patch: Partial<VaultData>) => setDraft((d) => d && { ...d, data: { ...d.data, ...patch } });
  const setStat = (patch: Partial<ThreatStats>) => setDraft((d) => d && { ...d, data: { ...d.data, stats: { ...(d.data.stats ?? emptyStats()), ...patch } } });
  const onImg = async (f?: File) => {
    if (!f) return;
    setBusy(true); setError("");
    try { const up = await upload(f); setDraft((d) => d && { ...d, name: d.name || (d.kind === "mapa" ? f.name.replace(/\.[^.]+$/, "").slice(0, 60) : ""), data: { ...d.data, img: up.url } }); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  const onAudio = async (f?: File) => {
    if (!f) return;
    setBusy(true); setError("");
    try { const up = await upload(f); setDraft((d) => d && { ...d, name: d.name || f.name.replace(/\.[^.]+$/, "").slice(0, 60), data: { ...d.data, audio: up.url } }); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };
  const setHb = (patch: Partial<HbFields>) => setDraft((d) => d && { ...d, data: { ...d.data, hb: { ...(d.data.hb ?? emptyHb(HB_LISTS)), ...patch } } });
  const hbKind = isHbKind(kind) ? kind : null, hb = draft?.data.hb;
  const fem = kind === "ameaca" || kind === "musica" || kind === "atmosfera" || kind === "habilidade";
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setBusy(true); setError("");
    try {
      const it = await call<VaultItem>("/api/vault", "POST", draft);
      setItems((l) => (draft.id ? l.map((x) => (x.id === it.id ? it : x)) : [...l, it]).sort((a, b) => a.name.localeCompare(b.name, "pt")));
      setDraft(null);
    } catch (err) { setError((err as Error).message); }
    setBusy(false);
  };
  const remove = async (it: VaultItem) => {
    if (!await ask({ title: `Apagar “${it.name}” do seu acervo?`, text: "O que já foi levado para campanhas continua lá.", ok: "Apagar", danger: true })) return;
    try { await call("/api/vault?id=" + it.id, "DELETE"); setItems((l) => l.filter((x) => x.id !== it.id)); if (view === it.id) setView(null); } catch (e) { setError((e as Error).message); }
  };
  const num = (label: string, value: number, on: (n: number) => void, max = 9999) => (
    <label className="lb">{label}<input className="f" type="number" min={0} max={max} value={value} onChange={(e) => on(Math.max(0, Math.min(max, Math.round(+e.target.value) || 0)))} /></label>
  );
  const st = draft?.data.stats;

  return (
    <main className="mx-auto max-w-[1360px] px-5 pb-16 pt-9 md:px-10">
      <section aria-labelledby="acervo-h" className="flex flex-col gap-[18px]">
        <div><p className="sig mb-1.5 mt-0 text-xl text-accent" aria-hidden="true">acervo</p><h1 id="acervo-h" className="m-0 text-[40px] text-title">Meu acervo</h1></div>
        <p className="m-0 text-sm text-muted">Suas criações de mestre: NPCs, ameaças, itens, pistas, mapas, músicas, efeitos sonoros e atmosferas, além das suas habilidades, rituais e equipamentos próprios para as fichas. Ficam na sua conta e podem ser usadas em qualquer campanha que você mestrar.</p>
        <div role="tablist" aria-label="Tipo" className="flex flex-wrap gap-1.5 border-b border-line pb-2.5">
          {TABS.map((t) => { const n = items.filter((i) => i.kind === t.kind).length, on = kind === t.kind; return (
            <button key={t.kind} role="tab" aria-selected={on} onClick={() => { setKind(t.kind); setDraft(null); setView(null); setQ(""); }} className={"flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-3.5 text-sm " + (on ? "border border-gold bg-gold text-bg" : "border border-line bg-transparent text-text")}>
              <Icon d={t.icon} size={16} />{t.label}{n ? " · " + n : ""}
            </button>
          ); })}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <input className="f" style={{ maxWidth: 320 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder={"Buscar " + meta.label.toLowerCase()} aria-label="Buscar no acervo" />
          {camps.length > 0 && <span style={{ width: 240 }}><GlideSelect label="Filtrar por campanha" options={[{ value: "", label: "Todas as campanhas" }, ...camps.map((c) => ({ value: String(c.id), label: c.name })), { value: "0", label: "Sem campanha" }]} value={camp} onChange={setCamp} /></span>}
          <span className="hint flex-1">{meta.hint}</span>
          <button className="btn btn-gold" onClick={() => { setDraft({ id: null, kind, name: "", data: { ...emptyData(kind), camps: Number(camp) > 0 ? [Number(camp)] : [] } }); setView(null); setError(""); }}>+ {fem ? "Nova" : "Novo"} {meta.one}</button>
        </div>
        {error && <p role="alert" className="m-0 rounded-lg border border-err px-3 py-2 text-sm text-err">{error}</p>}

        {draft && (
          <form onSubmit={save} className="card flex flex-col gap-4">
            <h2 className="h2" style={{ margin: 0 }}>{draft.id ? "Editar" : fem ? "Nova" : "Novo"} {meta.one}</h2>
            <div className="flex flex-wrap gap-4">
              {isAudioKind(kind) ? (
              <div className="flex w-full max-w-[320px] flex-col gap-2">
                {draft.data.audio ? <audio controls loop={kind === "atmosfera"} src={draft.data.audio} className="w-full" /> : <span className="ph flex h-[54px] items-center justify-center rounded-xl border border-line text-accent"><Icon d={meta.icon} size={24} /></span>}
                <label className="btn btn-dash btn-sm flex items-center justify-center" style={{ opacity: busy ? 0.6 : 1 }}>{busy ? "Enviando…" : draft.data.audio ? "Trocar áudio" : "Enviar áudio"}<input type="file" accept="audio/*,video/mp4" className="sr-only" disabled={busy} onChange={(e) => { void onAudio(e.target.files?.[0]); e.target.value = ""; }} /></label>
                <span className="hint">MP3, M4A, OGG ou WAV · até 4 MB{kind === "atmosfera" ? " · toca em loop na mesa" : ""}</span>
              </div>
              ) : hbKind ? null : (
              <div className="flex flex-col items-center gap-2">
                <span className="ph flex items-center justify-center rounded-xl border border-line text-accent" style={{ width: kind === "mapa" ? 240 : 140, height: kind === "mapa" ? 180 : 140, ...(draft.data.img ? { background: `var(--color-bg) url(${draft.data.img}) center ${kind === "mapa" ? "" : "20%"}/${kind === "mapa" ? "contain" : "cover"} no-repeat` } : {}) }}>{!draft.data.img && <Icon d={meta.icon} size={32} />}</span>
                {kind === "npc" && <PresetImagePicker value={draft.data.img} onChange={(img) => set({ img })} />}
                {kind === "npc" && <a href="/tokens" className="btn btn-ghost btn-sm flex items-center">Montar no criador de tokens</a>}
                <label className="btn btn-dash btn-sm flex items-center" style={{ opacity: busy ? 0.6 : 1 }}>{busy ? "Enviando…" : draft.data.img ? "Trocar imagem" : "Enviar imagem"}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" disabled={busy} onChange={(e) => { void onImg(e.target.files?.[0]); e.target.value = ""; }} /></label>
                {draft.data.img && <button type="button" className="btn btn-ghost btn-sm" onClick={() => set({ img: null })}>Tirar imagem</button>}
                <span className="hint">JPG, PNG, WEBP ou GIF · até 4 MB</span>
              </div>
              )}
              <div className="flex min-w-[260px] flex-1 flex-col gap-3">
                <label className="lb">{kind === "pista" ? "Título (só para você achar depois)" : "Nome"}<input className="f" autoFocus required maxLength={80} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
                {kind !== "mapa" && kind !== "pista" && !isAudioKind(kind) && kind !== "habilidade" && kind !== "equip" && (
                  <div className="lb">Elemento
                    <GlideSelect label="Elemento" options={[{ value: "", label: kind === "ameaca" ? "Realidade (sem elemento)" : "Nenhum" }, ...ELEMENTS.map((e) => ({ value: e, label: e }))]} value={draft.data.el ?? ""} onChange={(e) => set({ el: e || null })} />
                  </div>
                )}
                {kind === "pista" && (
                  <div className="lb">Tipo de pista
                    <GlideSelect label="Tipo de pista" options={[{ value: "principal", label: "Pista principal" }, { value: "complementar", label: "Pista complementar" }]} value={draft.data.clue} onChange={(c) => set({ clue: c === "principal" ? "principal" : "complementar" })} />
                  </div>
                )}
                {hbKind === "habilidade" && hb && <div className="lb">Tipo<GlideSelect label="Tipo de habilidade" options={HAB_TIPOS} value={hb.tipo} onChange={(tipo) => setHb({ tipo })} /></div>}
                {hbKind === "ritual" && hb && (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="lb">Círculo<GlideSelect label="Círculo" options={[1, 2, 3, 4].map((n) => ({ value: String(n), label: n + "º círculo · " + RITUAL_COST[n - 1] + " PE" }))} value={String(hb.circ)} onChange={(v) => setHb({ circ: Number(v) })} /></div>
                    <div className="lb">Execução<GlideSelect label="Execução" options={EXECUCAO} value={hb.exec} onChange={(exec) => setHb({ exec })} /></div>
                    <div className="lb">Alcance<GlideSelect label="Alcance" options={ALCANCE} value={hb.alcance} onChange={(alcance) => setHb({ alcance })} /></div>
                    <label className="lb">Alvo<input className="f" maxLength={200} value={hb.alvo} onChange={(e) => setHb({ alvo: e.target.value })} /></label>
                    <label className="lb">Duração<input className="f" maxLength={200} value={hb.dur} onChange={(e) => setHb({ dur: e.target.value })} /></label>
                    <label className="lb">Resistência<input className="f" maxLength={200} placeholder="Teste de resistência" value={hb.resist} onChange={(e) => setHb({ resist: e.target.value })} /></label>
                  </div>
                )}
                {hbKind === "equip" && hb && (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="lb">Categoria<GlideSelect label="Categoria" options={CATEGORIAS} value={hb.cat} onChange={(cat) => setHb({ cat })} /></div>
                    {num("Espaços", hb.esp, (esp) => setHb({ esp }), 99)}
                  </div>
                )}
                {kind !== "mapa" && !isAudioKind(kind) && <label className="lb">{hbKind === "habilidade" ? "Custo em PE e descrição" : hbKind === "ritual" ? "Efeito" : hbKind === "equip" ? "Descrição (aparece na lista ao copiar para a ficha)" : kind === "pista" ? "Texto da pista (o que os jogadores leem)" : kind === "ameaca" ? "Descrição e habilidades" : "Descrição (os jogadores veem quando você mostrar)"}<textarea className="f" maxLength={2000} value={draft.data.desc} onChange={(e) => set({ desc: e.target.value })} /></label>}
                <label className="lb">Observações do mestre (só você vê)<textarea className="f" maxLength={4000} value={draft.data.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Segredos, motivações, como usar na história…" /></label>
              </div>
            </div>
            {kind === "ameaca" && st && (
              <>
                <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))" }}>
                  {num("VD", st.vd, (n) => setStat({ vd: n }), 999)}
                  {num("PV", st.pv, (n) => setStat({ pv: n }), 99999)}
                  {num("Defesa", st.def, (n) => setStat({ def: n }), 999)}
                  {num("Deslocamento (m)", st.mov, (n) => setStat({ mov: n }), 99)}
                  <div className="lb">Tipo<GlideSelect label="Tipo" options={THREAT_KINDS} value={st.kind} onChange={(k) => setStat({ kind: k })} /></div>
                  <div className="lb">Tamanho<GlideSelect label="Tamanho" options={THREAT_SIZES} value={st.size} onChange={(k) => setStat({ size: k })} /></div>
                </div>
                <div>
                  <p className="hint mb-2">Atributos (quantidade de d20 rolados)</p>
                  <div className="grid grid-cols-5 gap-2">{ATTRS.map((a, i) => <div key={a}>{num(a, st.attrs[i], (n) => setStat({ attrs: st.attrs.map((x, j) => (j === i ? n : x)) }), 20)}</div>)}</div>
                </div>
                <div>
                  <p className="hint mb-2">Perícias: dados (d20) e bônus. Deixe 0 dados para “não tem”.</p>
                  <div className="grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
                    {THREAT_SKILLS.map((k, i) => (
                      <div key={k} className="grid items-end gap-2" style={{ gridTemplateColumns: "1fr 1fr" }}>
                        {num(k + " · dados", st.skills[i][0], (n) => setStat({ skills: st.skills.map((x, j) => (j === i ? [n, x[1]] : x)) as [number, number][] }), 20)}
                        {num("bônus", st.skills[i][1], (n) => setStat({ skills: st.skills.map((x, j) => (j === i ? [x[0], n] : x)) as [number, number][] }), 99)}
                      </div>
                    ))}
                  </div>
                </div>
                <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
                  <label className="lb">Sentidos<input className="f" maxLength={120} value={st.sense} onChange={(e) => setStat({ sense: e.target.value })} placeholder="Percepção às cegas" /></label>
                  <label className="lb">Presença perturbadora<input className="f" maxLength={160} value={st.pp} onChange={(e) => setStat({ pp: e.target.value })} placeholder="DT 20 · 3d6 mental" /></label>
                  <label className="lb">Resistências (separe por vírgula)<input className="f" maxLength={200} value={st.res} onChange={(e) => setStat({ res: e.target.value })} placeholder="Balístico 10, Sangue 20" /></label>
                  <label className="lb">Vulnerabilidades<input className="f" maxLength={200} value={st.vul} onChange={(e) => setStat({ vul: e.target.value })} placeholder="Morte" /></label>
                  <label className="lb">Imunidades<input className="f" maxLength={200} value={st.imun} onChange={(e) => setStat({ imun: e.target.value })} /></label>
                </div>
                <label className="lb">Ações, ataques e dano<textarea className="f" maxLength={4000} value={st.combat} onChange={(e) => setStat({ combat: e.target.value })} placeholder={"Garras: 3d20+10, dano 2d8+6 corte\nGrito: todos em 9m fazem Vontade DT 20…"} /></label>
              </>
            )}
            {camps.length > 0 && (
              <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
                <legend className="lb p-0">Campanhas</legend>
                <p className="hint m-0">Marque para {fem ? "ela" : "ele"} aparecer só nessas mesas. Sem nenhuma marcada, aparece em todas.</p>
                <div className="flex flex-wrap gap-1.5">
                  {camps.map((c) => { const on = draft.data.camps.includes(c.id); return (
                    <button key={c.id} type="button" aria-pressed={on} onClick={() => set({ camps: on ? draft.data.camps.filter((x) => x !== c.id) : [...draft.data.camps, c.id] })} className={"min-h-9 cursor-pointer rounded-full px-3.5 text-sm " + (on ? "border border-gold bg-gold text-bg" : "border border-line bg-bg text-text")}>{c.name}</button>
                  ); })}
                </div>
              </fieldset>
            )}
            <div className="flex flex-wrap gap-3">
              <button type="submit" className="btn btn-gold" disabled={busy || (isAudioKind(kind) && !draft.data.audio)}>{draft.id ? "Salvar alterações" : "Salvar no acervo"}</button>
              <button type="button" className="btn btn-ghost" onClick={() => setDraft(null)}>Cancelar</button>
            </div>
          </form>
        )}

        <div className="grid items-start gap-5" style={{ gridTemplateColumns: viewed ? "minmax(0, 1fr) minmax(300px, 420px)" : "minmax(0, 1fr)" }}>
          <div className="grid gap-3.5" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${kind === "mapa" ? 240 : 280}px, 1fr))` }}>
            {list.map((it) => { const c = it.data.el ? EL_COLOR[it.data.el]?.c : null; return (
              <article key={it.id} className="flex flex-col gap-2.5 rounded-[14px] border border-line bg-card p-3.5 shadow-gold">
                {kind === "mapa" ? <span role="img" aria-label={it.name} className="block rounded-lg" style={{ aspectRatio: "4/3", background: `#050505 url(${it.data.img}) center/cover no-repeat` }} /> : null}
                <div className="flex items-center gap-3">
                  {kind !== "mapa" && <span className="flex h-[64px] w-[64px] flex-none items-center justify-center rounded-[10px] border border-line text-accent" style={{ background: it.data.img ? `var(--color-bg) url(${it.data.img}) center 20%/cover no-repeat` : "var(--color-bg)", borderColor: c ?? undefined }}>{!it.data.img && <Icon d={meta.icon} size={24} />}</span>}
                  <div className="min-w-0 flex-1">
                    <p className="m-0 overflow-hidden text-ellipsis whitespace-nowrap text-[17px] font-semibold text-title">{it.name}</p>
                    {it.data.camps.length > 0 && <p className="m-0 overflow-hidden text-ellipsis whitespace-nowrap text-xs text-accent">{it.data.camps.map((id) => camps.find((c) => c.id === id)?.name).filter(Boolean).join(" · ") || "Campanha apagada"}</p>}
                    {kind === "ameaca" && it.data.stats && <p className="m-0 text-[13px] text-muted">VD {it.data.stats.vd} · {it.data.stats.kind} · PV {it.data.stats.pv} · Def {it.data.stats.def}</p>}
                    {isHbKind(it.kind) && it.data.hb && <p className="m-0 text-[13px] text-muted">{summary(it.kind, { name: it.name, desc: it.data.desc, el: null, hb: it.data.hb })}</p>}
                    {kind === "pista" && <p className="m-0 text-[13px] text-muted">{it.data.clue === "principal" ? "Pista principal" : "Pista complementar"}</p>}
                    {it.data.el && <p className="m-0 flex items-center gap-1.5 text-[13px]" style={{ color: c ?? undefined }}><ElementIcon el={it.data.el} />{it.data.el}</p>}
                  </div>
                </div>
                {it.data.audio && <audio controls preload="none" loop={kind === "atmosfera"} src={it.data.audio} className="w-full" />}
                {it.data.desc && <p className="m-0 text-sm text-text" style={{ display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "anywhere" }}>{it.data.desc}</p>}
                {it.data.notes && <p className="m-0 rounded-lg border border-dashed border-off px-2.5 py-2 text-[13px] text-muted" style={{ display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "anywhere" }}>Obs.: {it.data.notes}</p>}
                <div className="mt-auto flex flex-wrap gap-2">
                  {kind === "ameaca" && <button className="btn btn-line btn-sm" aria-pressed={view === it.id} onClick={() => setView(view === it.id ? null : it.id)}>{view === it.id ? "Fechar ficha" : "Ver ficha"}</button>}
                  <button className="btn btn-ghost btn-sm" onClick={() => { setDraft({ id: it.id, kind: it.kind, name: it.name, data: { ...it.data, stats: it.data.stats ? { ...it.data.stats } : null, hb: it.data.hb ? { ...it.data.hb } : null } }); setError(""); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Editar</button>
                  <button className="btn btn-ghost btn-sm" style={{ color: "#E06A4E", borderColor: "#E06A4E" }} onClick={() => void remove(it)}>Apagar</button>
                </div>
              </article>
            ); })}
            {!list.length && <p className="ph m-0 rounded-xl p-8 text-center text-sm text-muted" style={{ gridColumn: "1 / -1" }}>{q.trim() ? "Nada encontrado." : `Você ainda não tem ${meta.label.toLowerCase()} no acervo. Crie aqui ou, ${hbKind ? "na ficha" : "dentro da mesa"}, use “Salvar no acervo”.`}</p>}
          </div>
          {viewed && <ThreatSheet key={viewed.id} t={toThreat(viewed)} onClose={() => setView(null)} />}
        </div>
      </section>
    </main>
  );
}
