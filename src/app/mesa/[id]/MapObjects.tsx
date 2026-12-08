"use client";
import { useEffect, useRef, useState } from "react";
import { COLORS, imgBox as box, IMG_MAX, IMG_MIN, OBJ_MAX, objsInRect, type MapObj } from "@/lib/objects";
import { upload } from "@/lib/client";
import { FONT } from "./ui";

export type ObjOp = Record<string, unknown>;
type Pt = (e: { clientX: number; clientY: number }) => { x: number; y: number };
const GOLD = "#E9C25A";
const B: React.CSSProperties = { minHeight: 34, padding: "0 12px", borderRadius: 8, border: "1px solid var(--color-line)", background: "var(--color-bg)", color: "var(--color-text)", cursor: "pointer", font: `500 13px ${FONT}`, whiteSpace: "nowrap" };
const r1 = (n: number) => Math.round(n * 10) / 10;

/** Estado da edição de objetos (só na tela do mestre): seleção e modo de criação. */
export function useObjTools() {
  /** Objetos selecionados: um (clique) ou vários (modo Selecionar). */
  const [sel, setSel] = useState<string[]>([]);
  const [mode, setMode] = useState<null | "note" | "draw" | "pick">(null);
  const [color, setColor] = useState(COLORS[0]);
  const [width, setWidth] = useState(0.6);
  return { sel, setSel, mode, setMode, color, setColor, width, setWidth };
}
export type ObjTools = ReturnType<typeof useObjTools>;

/** Objetos sobre o mapa. Com `t` (mestre, fora de outros modos) dá para selecionar, arrastar e redimensionar. */
export function ObjectArt({ objs, ratio, t, onObj, pt }: { objs: MapObj[]; ratio: number; t: ObjTools | null; onObj?: (op: ObjOp) => void; pt: Pt }) {
  // posição/tamanho provisórios enquanto arrasta (o servidor só recebe ao soltar)
  const [live, setLive] = useState<{ id: string; x?: number; y?: number; w?: number } | null>(null);
  const edit = !!t && !t.mode && !!onObj;
  const at = (o: MapObj): MapObj => (live && live.id === o.id && o.t !== "d" ? ({ ...o, ...(live.x != null ? { x: live.x, y: live.y } : {}), ...(live.w != null && o.t === "i" ? { w: live.w } : {}) } as MapObj) : o);
  const drag = (e: React.PointerEvent, o: Exclude<MapObj, { t: "d" }>, kind: "move" | "size") => {
    if (!edit) return;
    e.stopPropagation(); e.preventDefault();
    t!.setSel([o.id]);
    const q0 = pt(e), dx = o.x - q0.x, dy = o.y - q0.y;
    let last: { id: string; x?: number; y?: number; w?: number } | null = null;
    const move = (ev: PointerEvent) => {
      const q = pt(ev);
      if (kind === "move") last = { id: o.id, x: r1(Math.max(0, Math.min(100, q.x + dx))), y: r1(Math.max(0, Math.min(100, q.y + dy))) };
      else if (o.t === "i") { const vw = Math.max(1, Math.abs(q.x - o.x) * 2), w = o.rot % 180 !== 0 ? vw * o.ar : vw; last = { id: o.id, w: r1(Math.max(IMG_MIN, Math.min(IMG_MAX, w))) }; }
      setLive(last);
    };
    const up = () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
      if (last && kind === "move" && (Math.abs(last.x! - o.x) > 0.2 || Math.abs(last.y! - o.y) > 0.2)) onObj!({ op: "move", id: o.id, x: last.x, y: last.y });
      if (last && kind === "size" && o.t === "i" && last.w !== o.w) onObj!({ op: "size", id: o.id, w: last.w });
      setTimeout(() => setLive(null), 300);
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  };
  const picked = (id: string) => !!t && t.sel.includes(id);
  const selObj = edit && t!.sel.length === 1 ? objs.map(at).find((o) => o.id === t!.sel[0]) : undefined;
  // menu do objeto: logo abaixo dele; se ele estiver na parte de baixo do mapa, logo acima (para não ficar sob a barra)
  const anchor = (() => {
    if (!selObj) return null;
    const half = selObj.t === "i" ? box(selObj, ratio).vh / 2 : 0, x = selObj.t === "d" ? selObj.pts[0] : selObj.x, y = selObj.t === "d" ? selObj.pts[1] : selObj.y, gap = selObj.t === "i" ? 12 : 20;
    return y + half > 70 ? { x, y: y - half, dy: -gap, up: true } : { x, y: y + half, dy: gap, up: false };
  })();
  const hidden = (o: MapObj) => !!t && !o.show;
  return (
    <>
      {/* ordem: imagens por baixo, traços por cima delas, notas no topo */}
      {objs.map(at).map((o) => (o.t !== "i" ? null : (
          <div key={o.id} role={edit ? "button" : "img"} aria-label={edit ? "Imagem" + (o.show ? "" : " (oculta)") : undefined} onPointerDown={(e) => drag(e, o, "move")}
            style={{ position: "absolute", left: o.x + "%", top: o.y + "%", width: o.w + "%", aspectRatio: String(o.ar), transform: `translate(-50%, -50%) rotate(${o.rot}deg)`, background: `url(${o.src}) center / 100% 100% no-repeat`, opacity: hidden(o) ? 0.6 : 1, pointerEvents: edit ? "auto" : "none", cursor: edit ? "move" : undefined, touchAction: "none", boxSizing: "border-box",
              outline: picked(o.id) ? "2px solid " + GOLD : hidden(o) ? "2px dashed rgb(255 255 255 / 0.7)" : undefined, outlineOffset: 2 }} />
        )))}
      <svg aria-hidden="true" viewBox={`0 0 100 ${100 / ratio}`} preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
        {objs.map((o) => {
          if (o.t !== "d") return null;
          const k = o.k || ratio, p = o.pts, pts = p.map((n, i) => (i % 2 ? n / k : n)).join(" "), dot = p.length < 4, on = picked(o.id);
          const shape = (stroke: string, w: number, extra: React.SVGProps<SVGElement> = {}) => {
            const pr = extra as Record<string, unknown>;
            return dot ? <circle cx={p[0]} cy={p[1] / k} r={w / 2} fill={stroke} {...pr} /> : <polyline points={pts} fill="none" stroke={stroke} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" {...pr} />;
          };
          return (
            <g key={o.id} opacity={hidden(o) ? 0.5 : 1}>
              {on && shape(GOLD, o.w + 1.2, { opacity: 0.55 })}
              {shape(o.c, o.w, hidden(o) && !dot ? { strokeDasharray: `${o.w * 3} ${o.w * 2}` } : {})}
              {edit && shape("transparent", Math.max(o.w, 2.4), { style: { pointerEvents: dot ? "all" : "stroke", cursor: "pointer" }, onPointerDown: (e: React.PointerEvent) => { e.stopPropagation(); t!.setSel([o.id]); } })}
            </g>
          );
        })}
      </svg>
      {objs.map(at).map((o) => {
        if (o.t === "n") return (
          <span key={o.id} role={edit ? "button" : undefined} onPointerDown={(e) => drag(e, o, "move")} style={{ position: "absolute", left: o.x + "%", top: o.y + "%", transform: "translate(-6px, -6px)", display: "flex", alignItems: "center", gap: 5, opacity: hidden(o) ? 0.65 : 1, pointerEvents: edit ? "auto" : "none", cursor: edit ? "move" : undefined, touchAction: "none" }}>
            <span aria-hidden="true" style={{ width: 12, height: 12, flex: "none", borderRadius: "50%", background: o.c, boxShadow: "0 0 0 2px rgb(0 0 0 / 0.75)" }} />
            <span style={{ padding: "1px 7px", borderRadius: 6, background: "rgb(var(--bg-rgb) / 0.88)", border: (hidden(o) ? "1px dashed " : "1px solid ") + (picked(o.id) ? GOLD : o.c), boxShadow: picked(o.id) ? "0 0 0 2px " + GOLD : undefined, color: "var(--color-title)", font: `600 12px ${FONT}`, whiteSpace: "nowrap" }}>{o.text}</span>
          </span>
        );
        return null;
      })}
      {/* selo "oculto" nas imagens (fora do elemento girado, para ficar sempre legível) */}
      {t && objs.map(at).map((o) => (o.t === "i" && !o.show ? <span key={"h" + o.id} aria-hidden="true" style={{ position: "absolute", left: o.x - box(o, ratio).vw / 2 + "%", top: o.y - box(o, ratio).vh / 2 + "%", transform: "translate(4px, 4px)", padding: "1px 6px", borderRadius: 5, background: "rgb(0 0 0 / 0.75)", color: "#fff", font: `600 11px ${FONT}`, pointerEvents: "none" }}>oculto</span> : null))}
      {selObj && selObj.t === "i" && (
        <span role="slider" aria-label="Redimensionar a imagem" aria-valuenow={selObj.w} tabIndex={-1} onPointerDown={(e) => drag(e, selObj, "size")}
          style={{ position: "absolute", zIndex: 13, left: selObj.x + box(selObj, ratio).vw / 2 + "%", top: selObj.y + box(selObj, ratio).vh / 2 + "%", width: 16, height: 16, transform: "translate(-50%, -50%)", borderRadius: 4, background: GOLD, border: "2px solid #0D0D0B", cursor: "nwse-resize", touchAction: "none" }} />
      )}
      {selObj && anchor && !live && (
        <div role="toolbar" aria-label="Objeto selecionado" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}
          style={{ position: "absolute", zIndex: 13, left: anchor.x + "%", top: `calc(${anchor.y}% + ${anchor.dy}px)`, transform: anchor.up ? "translate(-50%, -100%)" : "translateX(-50%)", display: "flex", gap: 4, padding: 4, borderRadius: 10, background: "rgb(var(--card-rgb) / 0.97)", border: "1px solid var(--color-accent)", fontFamily: FONT }}>
          <button type="button" onClick={() => onObj!({ op: "show", id: selObj.id, show: !selObj.show })} style={{ ...B, ...(selObj.show ? {} : { background: "var(--color-gold)", color: "#0D0D0B", border: "1px solid var(--color-gold)" }) }}>{selObj.show ? "Ocultar dos jogadores" : "Mostrar aos jogadores"}</button>
          <button type="button" onClick={() => { onObj!({ op: "del", id: selObj.id }); t!.setSel([]); }} style={{ ...B, color: "#E06A4E" }}>Apagar</button>
        </div>
      )}
    </>
  );
}

/** Recebe o ponteiro nos modos de criação: Nota (clica e escreve) e Desenho (traço livre). */
export function ObjectOverlay({ t, objs, ratio, pt, onObj }: { t: ObjTools; objs: MapObj[]; ratio: number; pt: Pt; onObj: (op: ObjOp) => void }) {
  const [draft, setDraft] = useState<number[] | null>(null);
  // retângulo de seleção (modo Selecionar)
  const [rect, setRect] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const pick = useRef<() => void>(() => {});
  pick.current = () => { if (rect) t.setSel(Math.abs(rect.x1 - rect.x0) < 0.6 && Math.abs(rect.y1 - rect.y0) < 0.6 ? [] : objsInRect(objs, rect.x0, rect.y0, rect.x1, rect.y1, ratio)); };
  const picking = !!rect;
  useEffect(() => {
    if (!picking) return;
    const up = () => { pick.current(); setRect(null); };
    window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
    return () => { window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
  }, [picking]);
  const [note, setNote] = useState<{ x: number; y: number; text: string } | null>(null);
  const end = useRef<() => void>(() => {});
  end.current = () => { if (draft) onObj({ op: "add", obj: { t: "d", pts: draft, c: t.color, w: t.width, k: ratio } }); };
  const painting = !!draft;
  useEffect(() => {
    if (!painting) return;
    const up = () => { end.current(); setDraft(null); };
    window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
    return () => { window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
  }, [painting]);
  if (!t.mode) return null;
  const save = () => { if (note && note.text.trim()) { onObj({ op: "add", obj: { t: "n", x: note.x, y: note.y, text: note.text, c: t.color } }); t.setMode(null); } setNote(null); };
  return (
    <div aria-label={t.mode === "note" ? "Clique no mapa para colocar a nota" : t.mode === "pick" ? "Arraste para selecionar objetos" : "Desenhe no mapa"} style={{ position: "absolute", inset: 0, zIndex: 12, touchAction: "none", cursor: "crosshair" }}
      onPointerDown={(e) => { e.stopPropagation(); const q = pt(e); if (t.mode === "pick") setRect({ x0: q.x, y0: q.y, x1: q.x, y1: q.y }); else if (t.mode === "draw") setDraft([r1(q.x), r1(q.y)]); }}
      onPointerMove={(e) => { if (rect) { const q = pt(e); setRect({ ...rect, x1: q.x, y1: q.y }); return; } if (!draft) return; const q = pt(e), p = draft; if (Math.hypot(q.x - p[p.length - 2], (q.y - p[p.length - 1]) / ratio) >= 0.4 && p.length < 240) setDraft([...p, r1(q.x), r1(q.y)]); }}
      // a nota entra no clique (ao soltar): no pointerdown o campo de texto perderia o foco na hora
      onClick={(e) => { if (t.mode !== "note" || e.target !== e.currentTarget) return; const q = pt(e); setNote({ x: r1(q.x), y: r1(q.y), text: "" }); }}>
      {draft && (
        <svg aria-hidden="true" viewBox={`0 0 100 ${100 / ratio}`} preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
          {draft.length < 4 ? <circle cx={draft[0]} cy={draft[1] / ratio} r={t.width / 2} fill={t.color} /> : <polyline points={draft.map((n, i) => (i % 2 ? n / ratio : n)).join(" ")} fill="none" stroke={t.color} strokeWidth={t.width} strokeLinecap="round" strokeLinejoin="round" />}
        </svg>
      )}
      {rect && <span aria-hidden="true" style={{ position: "absolute", left: Math.min(rect.x0, rect.x1) + "%", top: Math.min(rect.y0, rect.y1) + "%", width: Math.abs(rect.x1 - rect.x0) + "%", height: Math.abs(rect.y1 - rect.y0) + "%", border: "2px dashed " + GOLD, background: "rgb(233 194 90 / 0.14)", pointerEvents: "none", boxSizing: "border-box" }} />}
      {note && (
        <input autoFocus className="f" aria-label="Texto da nota" placeholder="Escreva a nota e aperte Enter" maxLength={80} value={note.text}
          onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()} onChange={(e) => setNote({ ...note, text: e.target.value })} onBlur={save}
          onKeyDown={(e) => { if (e.key === "Enter") save(); else if (e.key === "Escape") setNote(null); }}
          style={{ position: "absolute", left: note.x + "%", top: note.y + "%", transform: "translate(8px, -50%)", width: 220, minHeight: 34, padding: "0 8px", fontSize: 13 }} />
      )}
    </div>
  );
}

/** Botão "+ Objeto" da barra do mapa, com o menu Imagem / Nota / Desenho. */
export function ObjectButton({ t, count, ratio, onObj, style }: { t: ObjTools; count: number; ratio: number; onObj: (op: ObjOp) => void; style: React.CSSProperties }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const full = count >= OBJ_MAX;
  const send = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true); setError("");
    try {
      const up = await upload(f), im = new Image();
      im.src = up.url; await im.decode();
      onObj({ op: "add", obj: { t: "i", src: up.url, x: 50, y: 50, w: 24, ar: im.naturalWidth / Math.max(1, im.naturalHeight), k: ratio } });
      setOpen(false);
    } catch (e) { setError((e as Error).message || "Não deu para enviar a imagem."); } finally { setBusy(false); if (file.current) file.current.value = ""; }
  };
  const item: React.CSSProperties = { ...B, border: 0, textAlign: "left", display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 1, padding: "7px 10px", minHeight: 0 };
  const hint: React.CSSProperties = { fontSize: 11, color: "var(--color-muted)", fontWeight: 400 };
  return (
    <span style={{ position: "relative", display: "inline-flex" }}>
      <button type="button" aria-haspopup="menu" aria-expanded={open} disabled={full} title={full ? `Limite de ${OBJ_MAX} objetos neste mapa` : "Colocar imagem, nota ou desenho no mapa. Nasce oculto: só você vê até mostrar."} onClick={() => { setOpen(!open); t.setMode(null); }} style={{ ...style, ...(open ? { background: "var(--color-gold)", color: "#0D0D0B", border: 0 } : count ? { border: "1px solid var(--color-accent)" } : {}), opacity: full ? 0.5 : 1 }}>+ Objeto</button>
      <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => void send(e.target.files?.[0])} />
      {open && (
        <div role="menu" style={{ position: "absolute", bottom: "calc(100% + 8px)", right: 0, zIndex: 20, width: 230, display: "flex", flexDirection: "column", gap: 2, padding: 6, borderRadius: 10, background: "rgb(var(--card-rgb) / 0.98)", border: "1px solid var(--color-accent)", fontFamily: FONT }}>
          <button type="button" role="menuitem" disabled={busy} onClick={() => file.current?.click()} style={item}>{busy ? "Enviando…" : "Imagem"}<span style={hint}>Pista, gabarito, foto… (até 4 MB)</span></button>
          <button type="button" role="menuitem" onClick={() => { t.setMode("note"); t.setSel([]); setOpen(false); }} style={item}>Nota<span style={hint}>Clique num ponto e escreva</span></button>
          <button type="button" role="menuitem" onClick={() => { t.setMode("draw"); t.setSel([]); setOpen(false); }} style={item}>Desenho<span style={hint}>Traço livre por cima do mapa</span></button>
          {error && <span role="alert" style={{ ...hint, color: "#E06A4E", padding: "2px 10px" }}>{error}</span>}
          <span style={{ ...hint, padding: "4px 10px 2px", borderTop: "1px solid var(--color-line)" }}>Tudo nasce oculto. Clique no objeto para mostrar aos jogadores.</span>
        </div>
      )}
    </span>
  );
}

/** Barrinha do modo ativo: Nota e Desenho (cor, espessura) ou Selecionar (ações em vários objetos). */
export function ObjectModeBar({ t, objs, onObj }: { t: ObjTools; objs: MapObj[]; onObj: (op: ObjOp) => void }) {
  if (!t.mode) return null;
  const bar: React.CSSProperties = { position: "absolute", left: "50%", bottom: 58, transform: "translateX(-50%)", zIndex: 16, display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: 6, padding: "4px 8px", maxWidth: "calc(100% - 24px)", borderRadius: 10, background: "rgb(var(--card-rgb) / 0.96)", border: "1px solid var(--color-accent)", fontFamily: FONT };
  const done: React.CSSProperties = { ...B, background: "var(--color-gold)", color: "#0D0D0B", border: 0 };
  if (t.mode === "pick") {
    const ids = t.sel.filter((id) => objs.some((o) => o.id === id)), n = ids.length, off = !n;
    const act: React.CSSProperties = { ...B, opacity: off ? 0.5 : 1, cursor: off ? "not-allowed" : "pointer" };
    return (
      <div role="toolbar" aria-label="Seleção de objetos" style={bar}>
        <span role="status" style={{ fontSize: 12, color: n ? "var(--color-title)" : "var(--color-muted)", padding: "0 4px" }}>{n ? (n === 1 ? "1 selecionado" : n + " selecionados") : "Arraste no mapa para selecionar"}</span>
        <button type="button" disabled={off} onClick={() => onObj({ op: "show", ids, show: true })} style={act}>Mostrar</button>
        <button type="button" disabled={off} onClick={() => onObj({ op: "show", ids, show: false })} style={act}>Ocultar</button>
        <button type="button" disabled={off} onClick={() => { onObj({ op: "del", ids }); t.setSel([]); }} style={{ ...act, color: "#E06A4E" }}>Apagar</button>
        <button type="button" disabled={objs.length === n} onClick={() => t.setSel(objs.map((o) => o.id))} style={{ ...B, opacity: objs.length === n ? 0.5 : 1 }}>Todos</button>
        <button type="button" onClick={() => { t.setMode(null); t.setSel([]); }} style={done}>Concluir</button>
      </div>
    );
  }
  return (
    <div role="toolbar" aria-label={t.mode === "note" ? "Nova nota" : "Desenho"} style={bar}>
      <span style={{ fontSize: 12, color: "var(--color-muted)" }}>{t.mode === "note" ? "Clique no mapa para colocar a nota" : "Desenhe no mapa"}</span>
      {COLORS.map((c) => <button key={c} type="button" aria-label={"Cor " + c} aria-pressed={t.color === c} onClick={() => t.setColor(c)} style={{ width: 22, height: 22, borderRadius: "50%", cursor: "pointer", background: c, border: t.color === c ? "2px solid var(--color-title)" : "1px solid var(--color-line)", boxShadow: t.color === c ? "0 0 0 2px var(--color-gold)" : undefined }} />)}
      {t.mode === "draw" && (
        <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--color-muted)" }}>Espessura
          <input type="range" min={0.2} max={3} step={0.1} value={t.width} onChange={(e) => t.setWidth(Number(e.target.value))} style={{ width: 90, accentColor: "var(--color-gold)" }} />
        </label>
      )}
      <button type="button" onClick={() => t.setMode(null)} style={done}>{t.mode === "draw" ? "Concluir" : "Cancelar"}</button>
    </div>
  );
}
