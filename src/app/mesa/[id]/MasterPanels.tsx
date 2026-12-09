"use client";
import { useEffect, useRef, useState } from "react";
import type { TableView, Token } from "@/lib/mesa";
import { compute, EL_COLOR, ELEMENTS, portraitUrl } from "@/lib/rules";
import { applyInput, barState } from "@/lib/escudo";
import { call, upload } from "@/lib/client";
import { ambKey, type VaultItem } from "@/lib/acervo";
import { ElementIcon } from "@/components/ElementIcon";
import { Icon, I } from "@/components/Icons";
import { Avatar, DASHED, FONT, panel, railBtn, SHADOW, useSize, vertical } from "./ui";
import { AMBS, tracksOf } from "./useMedia";

type Act = <T = unknown>(type: string, payload?: Record<string, unknown>) => Promise<T | null>;
export const BASE_MAPS = [{ src: "/img/mapas/mapa-1.png", name: "Necrotério" }, { src: "/img/mapas/mapa-2.png", name: "Base da Ordem" }];
export const mapsOf = (v: TableView) => [...BASE_MAPS, ...v.state.scene.maps];
const mmss = (s: number) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");

/** Painel esquerdo do mestre: ordem de combate. */
export function CombatPanel({ v, act, open, setOpen, onSheet, onPicker, onNpc, onSelect, onMemberSheet }: { onMemberSheet: (userId: number) => void; onNpc: () => void; v: TableView; act: Act; open: boolean; setOpen: (o: boolean) => void; onSheet: (t: Token) => void; onPicker: () => void; onSelect: (id: string) => void }) {
  const sz = useSize(340, 220, 560);
  const [mode, setMode] = useState<"combate" | "escudo">("combate");
  const { combat, tokens } = v.state;
  const rows = (combat.active ? combat.order.map((o) => ({ t: tokens.find((x) => x.id === o.tokenId), init: o.init as number | null })) : tokens.map((t) => ({ t, init: null as number | null }))).filter((r): r is { t: Token; init: number | null } => !!r.t);
  const info = (t: Token) => {
    const m = t.kind === "pc" ? v.members.find((x) => x.userId === t.userId) : null;
    return {
      meta: t.kind === "pc" ? "Jogador · " + (m?.sheet?.classe || "sem classe") : t.threat ? "Ameaça · " + (t.el || "") : "NPC",
      pv: t.kind === "pc" ? (m?.sheet?.bars ? "PV " + m.sheet.bars.pv : "") : t.pvMax ? "PV " + t.pv : "",
      hasSheet: t.kind === "pc" ? !!m?.sheet?.full : !!t.threat,
      col: t.kind === "npc" ? EL_COLOR[t.el || ""]?.c || "var(--color-muted)" : "var(--color-gold)",
    };
  };
  const badge = (t: Token, size: number, col: string) => (
    <span title={t.name} style={{ width: size, height: size, flex: "none", borderRadius: "50%", boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", color: col, background: "var(--color-bg)", border: "1px solid " + col }}>
      {t.el && EL_COLOR[t.el] ? <ElementIcon el={t.el} size={Math.round(size * 0.45)} /> : <Icon d={I.person} size={Math.round(size * 0.45)} />}
    </span>
  );
  return (
    <section aria-label="Controle de combate" className="mesa-side" data-open={open} style={panel(open, "l", sz.size, sz.dragging)}>
      {!open ? (
        <>
          <button type="button" aria-label="Expandir combate" onClick={() => { setMode("combate"); setOpen(true); }} style={railBtn()}><Icon d={I.right} /></button>
          <button type="button" aria-label="Abrir escudo do mestre" title="Escudo do mestre: PV, PE e SAN de todos" onClick={() => { setMode("escudo"); setOpen(true); }} style={railBtn()}><Icon d={SHIELD} /></button>
          <span className="vert" style={vertical}>{combat.active ? "Combate · Rodada " + combat.round : "Combate"}</span>
          {rows.map(({ t }, i) => {
            const cur = combat.active && i === combat.turn, k = info(t);
            const ring: React.CSSProperties = cur ? { border: "2px solid var(--color-title)", boxShadow: "0 0 0 3px var(--color-gold)" } : { border: "2px solid " + k.col };
            return t.img
              ? <button key={t.id} type="button" title={t.name} aria-label={(k.hasSheet ? "Abrir ficha de " : "Selecionar ") + t.name} onClick={() => (k.hasSheet ? onSheet(t) : onSelect(t.id))} style={{ width: 34, height: 34, flex: "none", borderRadius: "50%", boxSizing: "border-box", padding: 0, cursor: "pointer", background: `var(--color-card) url(${t.img}) center 15%/cover no-repeat`, ...ring }} />
              : <button key={t.id} type="button" title={t.name} aria-label={"Selecionar " + t.name} onClick={() => onSelect(t.id)} style={{ padding: 0, border: 0, background: "none", cursor: "pointer", borderRadius: "50%", ...(cur ? { boxShadow: "0 0 0 3px var(--color-gold)" } : {}) }}>{badge(t, 34, k.col)}</button>;
          })}
          <button type="button" aria-label={combat.active ? "Próximo turno" : "Rolar iniciativa de todos"} title={combat.active ? "Próximo turno" : "Rolar iniciativa de todos"} onClick={() => act(combat.active ? "combat.next" : "combat.init")} style={{ ...railBtn(true) }}><Icon d={I.next} /></button>
        </>
      ) : (
        <>
          <div {...sz.handle("x", 1, "Redimensionar painel da esquerda")} />
          <div style={{ padding: 20, display: "flex", flexDirection: "column", gap: 12, overflowY: "auto" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div role="tablist" aria-label="Painel do mestre" style={{ flex: 1, display: "flex", gap: 4, padding: 4, borderRadius: 10, background: "var(--color-card)", border: "1px solid var(--color-line)" }}>
                {(["combate", "escudo"] as const).map((m) => <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)} style={{ flex: 1, minHeight: 36, borderRadius: 7, border: 0, cursor: "pointer", font: `600 14px ${FONT}`, background: mode === m ? "var(--color-gold)" : "transparent", color: mode === m ? "#0D0D0B" : "var(--color-text)" }}>{m === "combate" ? "Combate" : "Escudo"}</button>)}
              </div>
              {mode === "combate" && <span style={{ fontSize: 13, color: "var(--color-muted)" }}>{combat.active ? "Rodada " + combat.round : "Fora de combate"}</span>}
              <button type="button" aria-label="Minimizar combate" onClick={() => setOpen(false)} style={{ ...railBtn(), width: 40, height: 40 }}><Icon d={I.left} /></button>
            </div>
            {mode === "escudo" ? <ShieldList v={v} act={act} onMemberSheet={onMemberSheet} /> : <>
            {!rows.length && <p style={{ margin: 0, fontSize: 14, color: "var(--color-muted)" }}>Nenhum token no mapa. Os jogadores colocam os próprios tokens; use “+ Criatura” para as ameaças.</p>}
            {rows.map(({ t, init }, i) => {
              const cur = combat.active && i === combat.turn, k = info(t);
              return (
                <div key={t.id} draggable title="Arraste até o mapa para mover este token" onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", JSON.stringify({ type: "existing-token", id: t.id })); }} style={{ display: "flex", alignItems: "center", gap: 10, padding: 12, borderRadius: 12, background: cur ? "var(--color-gold-deep)" : "var(--color-card)", border: "1px solid " + (cur ? "var(--color-gold)" : "var(--color-line)"), boxShadow: SHADOW, cursor: "grab" }}>
                  <span title={init != null ? "Iniciativa " + init : undefined} style={{ width: 22, font: `700 15px ${FONT}`, color: cur ? "var(--color-accent)" : "var(--color-muted)", textAlign: "center" }}>{init ?? "–"}</span>
                  {t.img ? <Avatar img={t.img} name={t.name} size={36} ring={"2px solid " + k.col} /> : badge(t, 32, k.col)}
                  <button type="button" onClick={() => onSelect(t.id)} style={{ flex: 1, display: "flex", flexDirection: "column", gap: 4, minWidth: 0, padding: 0, border: 0, background: "none", textAlign: "left", cursor: "pointer", fontFamily: FONT }}>
                    <span style={{ fontWeight: 600, color: "var(--color-title)", fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "100%" }}>{t.name}</span>
                    <span style={{ fontSize: 12, color: "var(--color-muted)" }}>{k.meta}</span>
                  </button>
                  <span style={{ fontSize: 13, color: "var(--color-text)", whiteSpace: "nowrap" }}>{k.pv}</span>
                  {k.hasSheet && <button type="button" onClick={() => onSheet(t)} aria-label={"Abrir ficha de " + t.name} style={{ minHeight: 36, padding: "0 10px", borderRadius: 8, border: "1px solid var(--color-line)", background: "var(--color-bg)", color: "var(--color-text)", font: `13px ${FONT}`, cursor: "pointer" }}>Ficha</button>}
                </div>
              );
            })}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
              <button type="button" onClick={onPicker} style={{ ...DASHED, flex: 1 }}>+ Criatura</button>
              <button type="button" onClick={onNpc} title="Cria o NPC no mapa e abre o cadastro dele (imagem, descrição, observações)" style={{ ...DASHED, flex: 1 }}>+ NPC</button>
              <button type="button" disabled={!combat.active} onClick={() => act("combat.next")} style={{ flex: "1 1 100%", minHeight: 44, borderRadius: 10, border: 0, background: "var(--color-gold)", color: "#0D0D0B", font: `600 14px ${FONT}`, cursor: combat.active ? "pointer" : "not-allowed", opacity: combat.active ? 1 : 0.5, boxShadow: SHADOW }}>Próximo turno</button>
            </div>
            <button type="button" onClick={() => act("combat.init")} style={{ minHeight: 44, borderRadius: 10, border: "1px solid var(--color-line)", background: "var(--color-card)", color: "var(--color-text)", font: `500 14px ${FONT}`, cursor: "pointer", boxShadow: SHADOW }}>Rolar iniciativa de todos</button>
            {combat.active && <button type="button" onClick={() => act("combat.end")} style={{ minHeight: 36, border: 0, background: "none", color: "var(--color-muted)", font: `13px ${FONT}`, cursor: "pointer", textDecoration: "underline" }}>Encerrar combate</button>}
            </>}
          </div>
        </>
      )}
    </section>
  );
}

const SHIELD = "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z";
const RES = [["pv", "PV", "#c0483c"], ["pe", "PE", "#3f7fc4"], ["san", "SAN", "#8a5fc7"]] as const;
const LOW = "#e2543f";
const step: React.CSSProperties = { width: 32, height: 32, flex: "none", borderRadius: 8, border: "1px solid var(--color-line)", background: "var(--color-bg)", color: "var(--color-text)", font: `600 16px ${FONT}`, cursor: "pointer" };

/** Escudo do mestre: PV, PE e SAN de todos os jogadores, com ajuste rápido. */
function ShieldList({ v, act, onMemberSheet }: { v: TableView; act: Act; onMemberSheet: (userId: number) => void }) {
  const [editing, setEditing] = useState<{ key: string; text: string } | null>(null);
  if (!v.members.length) return <p style={{ margin: 0, fontSize: 14, color: "var(--color-muted)" }}>Nenhum jogador na mesa ainda.</p>;
  return (
    <>
      {v.members.map((m) => {
        const sh = m.sheet, bars = sh?.bars;
        if (!sh || !bars || m.sheetId == null) return (
          <div key={m.userId} style={{ padding: 12, borderRadius: 12, border: "1px dashed var(--color-line)", fontSize: 14, color: "var(--color-muted)", opacity: 0.8 }}>{m.username} · sem ficha</div>
        );
        const set = (k: "pv" | "pe" | "san", val: number) => { if (val !== bars[k]) void act("res", { sheetId: m.sheetId, k, v: val }); };
        const rings = v.state.tokens.find((t) => t.kind === "pc" && t.userId === m.userId)?.rings ?? [];
        const down = bars.max.pv > 0 && bars.pv <= 0;
        return (
          <div key={m.userId} style={{ display: "flex", flexDirection: "column", gap: 8, padding: 12, borderRadius: 12, background: "var(--color-card)", border: "1px solid " + (down ? LOW : "var(--color-line)"), boxShadow: SHADOW }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Avatar img={portraitUrl(sh.portrait)} name={sh.name} size={36} ring="2px solid var(--color-gold)" />
              <button type="button" onClick={() => onMemberSheet(m.userId)} aria-label={"Abrir ficha de " + sh.name} style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2, padding: 0, border: 0, background: "none", textAlign: "left", cursor: "pointer", fontFamily: FONT }}>
                <span style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 600, fontSize: 14, color: "var(--color-title)" }}>
                  <span title={m.online ? "Online" : "Offline"} style={{ width: 8, height: 8, flex: "none", borderRadius: "50%", background: m.online ? "#4caf6a" : "var(--color-line)" }} />
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sh.name}</span>
                </span>
                <span style={{ fontSize: 12, color: "var(--color-muted)" }}>{(sh.classe || "Sem classe") + " · NEX " + sh.nex + "%"}</span>
              </button>
              {down && <span style={{ padding: "2px 8px", borderRadius: 6, background: LOW, color: "#fff", font: `600 12px ${FONT}` }}>caído</span>}
              {sh.full && <span title="Defesa" style={{ fontSize: 13, color: "var(--color-text)", whiteSpace: "nowrap" }}>DEF {compute(sh.full).defesa}</span>}
            </div>
            {RES.map(([k, label, color]) => {
              const cur = bars[k], max = bars.max[k], st = barState(cur, max), key = m.userId + ":" + k, ed = editing?.key === key ? editing : null;
              const commit = () => { if (ed) { const n = applyInput(ed.text, cur, max); if (n != null) set(k, n); } setEditing(null); };
              return (
                <div key={k} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ width: 30, font: `600 12px ${FONT}`, color: "var(--color-muted)" }}>{label}</span>
                  <span role="img" aria-label={label + " " + cur + " de " + max} style={{ flex: 1, height: 10, borderRadius: 5, background: "var(--color-bg)", border: "1px solid var(--color-line)", overflow: "hidden" }}>
                    <span style={{ display: "block", height: "100%", width: st.pct + "%", background: st.low ? LOW : color, transition: "width 200ms" }} />
                  </span>
                  <button type="button" aria-label={"Tirar 1 de " + label + " de " + sh.name} disabled={cur <= 0} onClick={() => set(k, Math.max(0, cur - 1))} style={{ ...step, opacity: cur <= 0 ? 0.4 : 1 }}>−</button>
                  {ed
                    ? <input autoFocus className="f" aria-label={label + " de " + sh.name + ": valor ou ajuste (ex.: -7)"} value={ed.text} inputMode="text" onChange={(e) => setEditing({ key, text: e.target.value })} onBlur={() => setEditing(null)} onKeyDown={(e) => { if (e.key === "Enter") commit(); else if (e.key === "Escape") setEditing(null); }} style={{ width: 62, minHeight: 32, padding: "0 6px", textAlign: "center", fontSize: 13 }} />
                    : <button type="button" title="Clique para digitar um valor ou um ajuste (ex.: -7, +3)" aria-label={"Editar " + label + " de " + sh.name + ", " + cur + " de " + max} onClick={() => setEditing({ key, text: "" })} style={{ width: 62, minHeight: 32, padding: 0, borderRadius: 8, border: "1px solid transparent", background: "none", cursor: "text", font: `600 13px ${FONT}`, color: st.low ? LOW : "var(--color-text)", whiteSpace: "nowrap" }}>{cur}/{max}</button>}
                  <button type="button" aria-label={"Dar 1 de " + label + " para " + sh.name} disabled={cur >= max} onClick={() => set(k, Math.min(max, cur + 1))} style={{ ...step, opacity: cur >= max ? 0.4 : 1 }}>+</button>
                </div>
              );
            })}
            {!!rings.length && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {rings.map((r, i) => <span key={i} style={{ padding: "2px 8px", borderRadius: 6, fontSize: 12, border: "1px solid " + (r.t === "buff" ? "#4caf6a" : LOW), color: "var(--color-text)" }}>{r.l}</span>)}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

const MEDIA_TABS = [["mapa", "Mapa", I.map], ["musica", "Música de fundo", I.music], ["efeitos", "Efeitos sonoros", I.sfx], ["atmos", "Atmosfera", I.wind]] as const;

/** Bandeja inferior do mestre: mapa da cena, música, efeitos e atmosfera. */
export function MediaTray({ v, act, pos, dur, current, say }: { v: TableView; act: Act; pos: number; dur: number; current: () => number; say: (t: string) => void }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<(typeof MEDIA_TABS)[number][0]>("mapa");
  const sz = useSize(300, 140, 560);
  const file = useRef<HTMLInputElement>(null);
  const want = useRef<"map" | "track" | "sfx" | "amb">("map");
  const [busy, setBusy] = useState(false);
  const [vmaps, setVmaps] = useState<VaultItem[]>([]);
  useEffect(() => { if (open && tab === "mapa") call<VaultItem[]>("/api/vault?kind=mapa&camp=" + v.id).then(setVmaps).catch(() => {}); }, [open, tab]);
  const [vsounds, setVsounds] = useState<VaultItem[]>([]);
  useEffect(() => { if (open && tab !== "mapa") call<VaultItem[]>("/api/vault?kind=" + (tab === "musica" ? "musica" : tab === "efeitos" ? "efeito" : "atmosfera") + "&camp=" + v.id).then(setVsounds).catch(() => {}); else setVsounds([]); }, [open, tab]);
  const m = v.state.media, scene = v.state.scene;
  const maps = mapsOf(v), tracks = tracksOf(m);
  const ambOn = [...AMBS.filter(([id]) => m.amb[id]?.on).map(([, n]) => n), ...(m.ambs ?? []).filter((s) => m.amb[ambKey(s.url)]?.on).map((s) => s.name)];
  const pick = (kind: "map" | "track" | "sfx" | "amb") => { want.current = kind; if (file.current) { file.current.accept = kind === "map" ? "image/png,image/jpeg,image/webp" : "audio/*,video/mp4"; file.current.value = ""; file.current.click(); } };
  const onFile = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try {
      const up = await upload(f), name = f.name.replace(/\.[^.]+$/, "").slice(0, 40);
      if (want.current === "map") await act("scene", { addMap: { src: up.url, name } });
      else if (want.current === "amb") { await act("media", { addAmb: { url: up.url, name } }); await act("media", { amb: { id: ambKey(up.url), on: true, vol: 50 } }); }
      else await act("media", want.current === "track" ? { addTrack: { url: up.url, name } } : { addSfx: { url: up.url, name } });
    } catch (e) { say((e as Error).message); }
    setBusy(false);
  };
  const ambs = m.ambs ?? [];
  /** Sons do acervo (músicas ou atmosferas, conforme a aba) que ainda não estão nesta mesa. */
  const fromVault = (has: (url: string) => boolean, add: (it: VaultItem) => void) => {
    const rest = vsounds.filter((x) => x.data.audio && !has(x.data.audio));
    if (!rest.length) return null;
    return (
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
        <span style={{ fontSize: 12, color: "var(--color-muted)" }}>Do meu acervo:</span>
        {rest.map((x) => <button key={x.id} type="button" title="Adicionar a esta mesa" onClick={() => add(x)} style={chipBtn(false)}>+ {x.name}</button>)}
      </div>
    );
  };
  const chipBtn = (on: boolean): React.CSSProperties => ({ minHeight: 40, padding: "0 14px", borderRadius: 8, cursor: "pointer", font: `500 13px ${FONT}`, ...(on ? { background: "rgb(var(--gold-rgb) / 0.18)", color: "var(--color-title)", border: "1px solid var(--color-gold)" } : { background: "transparent", color: "var(--color-text)", border: "1px solid var(--color-line)" }) });

  return (
    <section aria-label="Mapa e som" style={{ position: "relative", padding: open ? 16 : "10px 12px", borderRadius: 16, background: "var(--color-card)", border: "1px solid var(--color-line)", boxShadow: SHADOW, display: "flex", flexDirection: "column", gap: 14 }}>
      <input ref={file} type="file" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => onFile(e.target.files?.[0])} />
      {open && <div {...sz.handle("y", -1, "Redimensionar mapa e som")} />}
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
        <button type="button" aria-label={open ? "Recolher mapa e som" : "Abrir mapa e som"} aria-expanded={open} onClick={() => setOpen(!open)} style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 40, padding: "0 12px", borderRadius: 10, border: "1px solid var(--color-line)", background: "var(--color-bg)", color: "var(--color-text)", font: `500 14px ${FONT}`, cursor: "pointer" }}><Icon d={open ? I.down : I.up} size={16} />Mapa e som</button>
        {!open && <span style={{ fontSize: 13, color: "var(--color-muted)" }}>Mapa: {maps.find((x) => x.src === scene.map)?.name || "nenhum"} · {m.on ? "Tocando: " + (tracks[m.track]?.name || "") : "Música pausada"} · Atmosfera: {ambOn.join(", ") || "nenhuma"}</span>}
        {open && (
          <>
            <div role="tablist" style={{ display: "flex", flexWrap: "wrap", gap: 4, padding: 4, borderRadius: 10, background: "var(--color-bg)", border: "1px solid var(--color-line)", flex: "1 1 auto" }}>
              {MEDIA_TABS.map(([id, label, d]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} style={{ flex: "1 1 auto", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 36, padding: "0 12px", borderRadius: 8, border: 0, cursor: "pointer", font: `500 14px ${FONT}`, ...(tab === id ? { background: "var(--color-gold)", color: "#0D0D0B" } : { background: "transparent", color: "var(--color-text)" }) }}><Icon d={d} size={16} />{label}</button>)}
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--color-muted)" }}>Volume geral<input type="range" min={0} max={100} defaultValue={m.vol} key={m.vol} onPointerUp={(e) => act("media", { vol: Number(e.currentTarget.value) })} onKeyUp={(e) => act("media", { vol: Number(e.currentTarget.value) })} aria-label="Volume geral" style={{ width: 110, accentColor: "var(--color-gold)" }} /></label>
          </>
        )}
      </div>
      {open && (
        <div style={{ height: sz.size, overflowY: "auto", display: "flex", flexDirection: "column", gap: 14, paddingRight: 4 }}>
          {tab === "mapa" && (
            <>
              <div role="radiogroup" aria-label="Mapa da cena" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))", gap: 10 }}>
                {maps.map((mp) => {
                  const on = scene.map === mp.src;
                  return (
                    <button key={mp.src} type="button" role="radio" aria-checked={on} onClick={() => act("scene", { map: mp.src })} style={{ display: "flex", flexDirection: "column", gap: 6, padding: 6, borderRadius: 10, cursor: "pointer", background: "var(--color-bg)", fontFamily: FONT, textAlign: "left", border: on ? "2px solid var(--color-gold)" : "1px solid var(--color-line)", boxShadow: on ? SHADOW : undefined }}>
                      <span style={{ display: "block", aspectRatio: "4/3", borderRadius: 6, background: `#050505 url(${mp.src}) center/cover no-repeat` }} />
                      <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, fontSize: 13, color: "var(--color-text)" }}><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{mp.name}</span>{on && <span style={{ fontSize: 11, padding: "1px 6px", borderRadius: 99, background: "var(--color-gold)", color: "#0D0D0B", whiteSpace: "nowrap" }}>Na mesa</span>}</span>
                    </button>
                  );
                })}
                {vmaps.filter((x) => x.data.img && !maps.some((mp) => mp.src === x.data.img)).map((x) => (
                  <button key={"v" + x.id} type="button" title="Trazer do acervo para esta campanha" onClick={() => act("scene", { addMap: { src: x.data.img, name: x.name } })} style={{ display: "flex", flexDirection: "column", gap: 6, padding: 6, borderRadius: 10, cursor: "pointer", background: "var(--color-bg)", fontFamily: FONT, textAlign: "left", border: "1px dashed var(--color-accent)" }}>
                    <span style={{ display: "block", aspectRatio: "4/3", borderRadius: 6, background: `#050505 url(${x.data.img}) center/cover no-repeat`, opacity: 0.75 }} />
                    <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, fontSize: 13, color: "var(--color-text)" }}><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.name}</span><span style={{ fontSize: 11, color: "var(--color-accent)", whiteSpace: "nowrap" }}>Do acervo</span></span>
                  </button>
                ))}
                <button type="button" aria-label="Enviar mapa" disabled={busy} onClick={() => pick("map")} style={{ ...DASHED, minHeight: 120 }}>{busy ? "Enviando…" : "+ Enviar mapa"}</button>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
                <span style={{ fontSize: 13, color: "var(--color-muted)", marginRight: 4 }}>Presença paranormal</span>
                <button type="button" aria-pressed={!scene.presence} onClick={() => act("scene", { presence: null })} style={chipBtn(!scene.presence)}>Nenhuma</button>
                {ELEMENTS.map((e) => { const on = scene.presence === e, c = EL_COLOR[e].c; return <button key={e} type="button" aria-pressed={on} onClick={() => act("scene", { presence: e })} style={{ ...chipBtn(false), display: "flex", alignItems: "center", gap: 6, ...(on ? { background: c + "26", border: "1px solid " + c, color: "var(--color-title)", boxShadow: `0 0 12px ${c}40` } : {}) }}><ElementIcon el={e} size={14} style={{ color: c }} />{e}</button>; })}
                {scene.map && /^\/api\/files\/\d+$/.test(scene.map) && !vmaps.some((x) => x.data.img === scene.map) && <button type="button" onClick={async () => { try { const it = await call<VaultItem>("/api/vault", "POST", { kind: "mapa", name: maps.find((x) => x.src === scene.map)?.name || "Mapa", data: { img: scene.map } }); setVmaps([...vmaps, it]); say("Mapa salvo no seu acervo."); } catch (e) { say((e as Error).message); } }} style={{ ...chipBtn(false), marginLeft: "auto" }}>Salvar mapa no acervo</button>}
                {scene.map && <button type="button" onClick={() => act("scene", { map: null })} style={{ ...chipBtn(false), marginLeft: "auto" }}>Tirar mapa da mesa</button>}
              </div>
            </>
          )}
          {tab === "musica" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {tracks.map((tr, i) => {
                const cur = m.track === i, playing = cur && m.on;
                const total = cur && dur ? dur : tr.dur, at = cur ? pos : 0;
                return (
                  <div key={tr.url} style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 10px", borderRadius: 10, ...(cur ? { background: "var(--color-high)", border: "1px solid var(--color-gold)" } : { background: "var(--color-bg)", border: "1px solid var(--color-line)" }) }}>
                    <button type="button" aria-label={(playing ? "Pausar " : "Tocar ") + tr.name} onClick={() => act("media", playing ? { pause: current() } : { play: i, pos: cur ? pos : 0 })} style={{ width: 40, height: 40, flex: "none", borderRadius: "50%", border: 0, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", ...(cur ? { background: "var(--color-gold)", color: "#0D0D0B" } : { background: "var(--color-card)", color: "var(--color-text)" }) }}><Icon d={playing ? I.pause : I.play} size={16} fill /></button>
                    <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 5 }}>
                      <span style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 14, color: "var(--color-text)" }}><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{tr.name}</span><span style={{ fontSize: 12, color: "var(--color-muted)", whiteSpace: "nowrap" }}>{mmss(at)} / {total ? mmss(total) : "–:––"}</span></span>
                      <span style={{ height: 4, borderRadius: 2, background: "var(--color-line)", overflow: "hidden" }}><span style={{ display: "block", height: "100%", background: "var(--color-gold)", width: (total ? Math.min(100, (at / total) * 100) : 0) + "%" }} /></span>
                    </div>
                  </div>
                );
              })}
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
                <button type="button" aria-pressed={m.loop} onClick={() => act("media", { loop: !m.loop })} style={chipBtn(m.loop)}>Repetir playlist</button>
                <button type="button" aria-pressed={m.fade} onClick={() => act("media", { fade: !m.fade })} style={chipBtn(m.fade)}>Transição suave</button>
                <span style={{ flex: 1 }} />
                <button type="button" disabled={busy} onClick={() => pick("track")} style={{ ...DASHED, minHeight: 40, fontSize: 13, borderRadius: 8 }}>{busy ? "Enviando…" : "+ Adicionar música"}</button>
              </div>
              {fromVault((url) => tracks.some((t) => t.url === url), (x) => void act("media", { addTrack: { url: x.data.audio, name: x.name } }))}
            </div>
          )}
          {tab === "efeitos" && (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 8 }}>
                {m.sfx.map((s, i) => (
                  <span key={s.url + i} style={{ display: "flex", gap: 4 }}>
                    <button type="button" onClick={() => act("media", { sfx: i })} style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 8, minHeight: 44, padding: "0 12px", borderRadius: 8, border: "1px solid var(--color-line)", background: "var(--color-bg)", color: "var(--color-text)", font: `500 14px ${FONT}`, cursor: "pointer", textAlign: "left" }}><Icon d={I.play} size={16} fill /><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</span></button>
                    <button type="button" aria-label={"Remover efeito " + s.name} onClick={() => act("media", { delSfx: i })} style={{ width: 32, borderRadius: 8, border: "1px solid var(--color-line)", background: "var(--color-bg)", color: "var(--color-muted)", cursor: "pointer" }}>×</button>
                  </span>
                ))}
                <button type="button" disabled={busy} onClick={() => pick("sfx")} style={{ ...DASHED, borderRadius: 8 }}>{busy ? "Enviando…" : "+ Efeito"}</button>
              </div>
              {fromVault((url) => m.sfx.some((t) => t.url === url), (x) => void act("media", { addSfx: { url: x.data.audio, name: x.name } }))}
              {!m.sfx.length && <p style={{ margin: 0, fontSize: 13, color: "var(--color-muted)" }}>Nenhum efeito ainda. Envie arquivos curtos de áudio (porta rangendo, passos, tiro…) e toque com um clique.</p>}
              <p style={{ margin: 0, fontSize: 12, color: "var(--color-muted)" }}>Efeitos tocam uma vez, por cima da música e da atmosfera.</p>
            </>
          )}
          {tab === "atmos" && (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 8 }}>
                {AMBS.map(([id, name, def]) => {
                  const st = m.amb[id] || { on: false, vol: def };
                  return (
                    <div key={id} style={{ display: "flex", flexDirection: "column", gap: 8, padding: 10, borderRadius: 10, background: "var(--color-bg)", border: "1px solid " + (st.on ? "var(--color-gold)" : "var(--color-line)") }}>
                      <button type="button" aria-pressed={st.on} onClick={() => act("media", { amb: { id, on: !st.on, vol: st.vol } })} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", minHeight: 36, padding: "0 10px", borderRadius: 8, border: 0, cursor: "pointer", font: `500 14px ${FONT}`, ...(st.on ? { background: "var(--color-gold)", color: "#0D0D0B" } : { background: "var(--color-card)", color: "var(--color-text)" }) }}>{name}<span style={{ fontSize: 11, opacity: 0.8 }}>{st.on ? "tocando" : "desligado"}</span></button>
                      <input type="range" min={0} max={100} defaultValue={st.vol} key={st.vol} aria-label={"Volume de " + name} onPointerUp={(e) => act("media", { amb: { id, vol: Number(e.currentTarget.value) } })} onKeyUp={(e) => act("media", { amb: { id, vol: Number(e.currentTarget.value) } })} style={{ width: "100%", accentColor: "var(--color-gold)" }} />
                    </div>
                  );
                })}
                {ambs.map((s, i) => {
                  const id = ambKey(s.url), st = m.amb[id] || { on: false, vol: 50 };
                  return (
                    <div key={id} style={{ display: "flex", flexDirection: "column", gap: 8, padding: 10, borderRadius: 10, background: "var(--color-bg)", border: "1px solid " + (st.on ? "var(--color-gold)" : "var(--color-line)") }}>
                      <span style={{ display: "flex", gap: 4 }}>
                        <button type="button" aria-pressed={st.on} onClick={() => act("media", { amb: { id, on: !st.on, vol: st.vol } })} style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, minHeight: 36, padding: "0 10px", borderRadius: 8, border: 0, cursor: "pointer", font: `500 14px ${FONT}`, ...(st.on ? { background: "var(--color-gold)", color: "#0D0D0B" } : { background: "var(--color-card)", color: "var(--color-text)" }) }}><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</span><span style={{ fontSize: 11, opacity: 0.8, flex: "none" }}>{st.on ? "tocando" : "desligado"}</span></button>
                        <button type="button" aria-label={"Remover atmosfera " + s.name} onClick={() => act("media", { delAmb: i })} style={{ width: 32, borderRadius: 8, border: "1px solid var(--color-line)", background: "var(--color-bg)", color: "var(--color-muted)", cursor: "pointer" }}>×</button>
                      </span>
                      <input type="range" min={0} max={100} defaultValue={st.vol} key={st.vol} aria-label={"Volume de " + s.name} onPointerUp={(e) => act("media", { amb: { id, vol: Number(e.currentTarget.value) } })} onKeyUp={(e) => act("media", { amb: { id, vol: Number(e.currentTarget.value) } })} style={{ width: "100%", accentColor: "var(--color-gold)" }} />
                    </div>
                  );
                })}
                <button type="button" disabled={busy} onClick={() => pick("amb")} style={{ ...DASHED, borderRadius: 10, minHeight: 84 }}>{busy ? "Enviando…" : "+ Enviar atmosfera"}</button>
              </div>
              {fromVault((url) => ambs.some((t) => t.url === url), (x) => void act("media", { addAmb: { url: x.data.audio, name: x.name } }))}
              <p style={{ margin: 0, fontSize: 12, color: "var(--color-muted)" }}>Camadas em loop que se misturam. Ligue várias para montar o clima da cena. Envie seus próprios áudios (até 4 MB) para tocar em loop.</p>
            </>
          )}
        </div>
      )}
    </section>
  );
}
