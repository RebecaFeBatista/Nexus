"use client";
import { useState } from "react";

const EASE = "cubic-bezier(0.23,1,0.32,1)";
const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const WD = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
type D = { y: number; m: number; d: number };
const parse = (v: string): D | null => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v); return m ? { y: +m[1], m: +m[2] - 1, d: +m[3] } : null; };
const iso = (o: D) => `${o.y}-${String(o.m + 1).padStart(2, "0")}-${String(o.d).padStart(2, "0")}`;
const same = (a: D | null, b: D | null) => !!a && !!b && a.y === b.y && a.m === b.m && a.d === b.d;
const of = (dt: Date): D => ({ y: dt.getFullYear(), m: dt.getMonth(), d: dt.getDate() });
export const pop = (open: boolean, extra: React.CSSProperties): React.CSSProperties => ({
  position: "absolute", zIndex: 40, left: 0, top: "calc(100% + 6px)", boxSizing: "border-box", borderRadius: 12, background: "var(--color-card)", border: "1px solid var(--color-line)", boxShadow: "0 12px 32px rgba(0,0,0,.5), 4px 5px 7px -4px var(--shadow-c)", transformOrigin: "top left", ...extra,
  ...(open ? { opacity: 1, transform: "none", visibility: "visible", transition: `opacity 180ms ${EASE}, transform 180ms ${EASE}` } : { opacity: 0, transform: "scale(0.95)", visibility: "hidden", pointerEvents: "none", transition: `opacity 120ms ${EASE}, transform 120ms ${EASE}, visibility 0s linear 120ms` }),
});
export const trigger = (open: boolean, bg: string): React.CSSProperties => ({ display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 44, boxSizing: "border-box", padding: "0 12px", borderRadius: 8, border: "1px solid " + (open ? "var(--color-gold)" : "var(--color-line)"), background: open ? "var(--color-card)" : bg, color: "var(--color-text)", font: '15px "Girassol", serif', textAlign: "left", cursor: "pointer", transition: "background-color 100ms ease, border-color 150ms ease" });
export const Chevron = ({ open }: { open: boolean }) => (
  <span aria-hidden="true" style={{ display: "inline-flex", color: "var(--color-muted)", transition: `transform 200ms ${EASE}`, transform: open ? "rotate(180deg)" : "none" }}>
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
  </span>
);

/** Calendário do wireframe "Componente · Date Picker". `value` em AAAA-MM-DD (ou vazio). */
export function DatePicker({ value, onChange, placeholder = "Escolha uma data", label, bg = "var(--color-bg)" }: { value: string; onChange: (v: string) => void; placeholder?: string; label: string; bg?: string }) {
  const sel = parse(value);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => { const b = sel || of(new Date()); return { y: b.y, m: b.m }; });
  const [hover, setHover] = useState<D | null>(null);
  const T = of(new Date());
  const close = () => { setOpen(false); setHover(null); };
  const pick = (o: D) => { onChange(iso(o)); setView({ y: o.y, m: o.m }); close(); };
  const shift = (dm: number) => { const dt = new Date(view.y, view.m + dm, 1); setView({ y: dt.getFullYear(), m: dt.getMonth() }); };
  const start = new Date(view.y, view.m, 1 - new Date(view.y, view.m, 1).getDay());
  const days = Array.from({ length: 42 }, (_, i) => of(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)));
  const onKey = (e: React.KeyboardEvent) => {
    const k = e.key;
    if (!open) { if (k === "Enter" || k === " " || k === "ArrowDown") { e.preventDefault(); setOpen(true); } return; }
    const base = hover || sel || T;
    const mv = (n: number) => { e.preventDefault(); const o = of(new Date(base.y, base.m, base.d + n)); setHover(o); setView({ y: o.y, m: o.m }); };
    if (k === "ArrowRight") mv(1); else if (k === "ArrowLeft") mv(-1); else if (k === "ArrowDown") mv(7); else if (k === "ArrowUp") mv(-7);
    else if (k === "Enter" || k === " ") { e.preventDefault(); pick(base); }
    else if (k === "Escape") { e.preventDefault(); close(); } else if (k === "Tab") close();
  };
  const nav: React.CSSProperties = { width: 36, height: 36, borderRadius: 8, border: "1px solid var(--color-line)", background: "var(--color-bg)", color: "var(--color-text)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" };
  return (
    <div style={{ position: "relative", display: "block", width: "100%", color: "var(--color-text)", textTransform: "none", letterSpacing: 0, fontFamily: '"Girassol", serif' }}>
      <button type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={label} onClick={() => (open ? close() : setOpen(true))} onBlur={close} onKeyDown={onKey} style={trigger(open, bg)}>
        <span aria-hidden="true" style={{ display: "inline-flex", color: "var(--color-accent)" }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></svg></span>
        <span style={{ flex: 1, minWidth: 0, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", color: sel ? undefined : "var(--color-muted)" }}>{sel ? `${WD[new Date(sel.y, sel.m, sel.d).getDay()]}, ${sel.d} de ${MONTHS[sel.m]} de ${sel.y}` : placeholder}</span>
        <Chevron open={open} />
      </button>
      <div role="dialog" aria-label={label} onPointerDown={(e) => e.preventDefault()} style={pop(open, { width: 300, padding: 12 })}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
          <button type="button" tabIndex={-1} aria-label="Mês anterior" onClick={() => shift(-1)} style={nav}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg></button>
          <span style={{ flex: 1, textAlign: "center", fontSize: 16, color: "var(--color-title)" }}>{MONTHS[view.m].charAt(0).toUpperCase() + MONTHS[view.m].slice(1)} de {view.y}</span>
          <button type="button" tabIndex={-1} aria-label="Próximo mês" onClick={() => shift(1)} style={nav}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg></button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 2, marginBottom: 4 }}>
          {["D", "S", "T", "Q", "Q", "S", "S"].map((w, i) => <span key={i} style={{ height: 28, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, color: "var(--color-off)" }}>{w}</span>)}
        </div>
        <div role="grid" style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 2 }}>
          {days.map((o) => {
            const isSel = same(o, sel), isToday = same(o, T), isHover = same(o, hover);
            return (
              <button key={iso(o)} type="button" tabIndex={-1} aria-label={`${o.d} de ${MONTHS[o.m]} de ${o.y}`} aria-pressed={isSel} onClick={() => pick(o)} onPointerEnter={() => setHover(o)}
                style={{ height: 36, borderRadius: 8, border: isToday && !isSel ? "1px solid var(--color-gold)" : "1px solid transparent", cursor: "pointer", font: '15px "Girassol", serif', transition: "background-color 120ms ease, color 120ms ease",
                  ...(isSel ? { background: "var(--color-gold)", color: "#0D0D0B", fontWeight: 700, boxShadow: "4px 5px 7px -4px var(--shadow-c)" } : { background: isHover ? "rgb(var(--gold-rgb) / 0.18)" : "transparent", color: o.m === view.m ? "var(--color-text)" : "#5E5A50" }) }}>{o.d}</button>
            );
          })}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10, paddingTop: 10, borderTop: "1px solid var(--color-line)" }}>
          <button type="button" tabIndex={-1} onClick={() => { onChange(""); close(); }} style={{ minHeight: 36, padding: "0 10px", borderRadius: 8, border: 0, background: "transparent", color: "var(--color-muted)", font: '14px "Girassol", serif', cursor: "pointer" }}>Limpar</button>
          <button type="button" tabIndex={-1} onClick={() => pick(T)} style={{ minHeight: 36, padding: "0 14px", borderRadius: 8, border: "1px solid var(--color-accent)", background: "transparent", color: "var(--color-text)", font: '14px "Girassol", serif', cursor: "pointer" }}>Hoje</button>
        </div>
      </div>
    </div>
  );
}
