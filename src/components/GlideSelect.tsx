"use client";
import { useState } from "react";

const EASE = "cubic-bezier(0.23,1,0.32,1)";
const ROW = 40, STEP = 41;
export type Opt = string | { value: string; label: string };
type Props = { options: readonly Opt[]; value: string; onChange: (v: string) => void; placeholder?: string; label: string; bg?: string; disabled?: boolean };

/** Lista suspensa do wireframe "Componente · Glide Select": destaque que desliza entre as opções. */
export function GlideSelect({ options, value, onChange, placeholder = "Escolha…", label, bg = "var(--color-bg)", disabled }: Props) {
  const opts = options.map((o) => (typeof o === "string" ? { value: o, label: o } : o));
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const [jump, setJump] = useState(true);
  const sel = opts.findIndex((o) => o.value === value);
  const n = opts.length;
  const close = () => { setOpen(false); setActive(null); };
  const show = () => { if (disabled) return; setOpen(true); setActive(sel >= 0 ? sel : null); setJump(true); };
  const pick = (i: number) => { onChange(opts[i].value); close(); };
  const onKey = (e: React.KeyboardEvent) => {
    const k = e.key;
    const cur = active == null ? Math.max(0, sel) : active;
    if (!open) { if (k === "Enter" || k === " " || k === "ArrowDown" || k === "ArrowUp") { e.preventDefault(); show(); setActive(Math.max(0, sel)); } return; }
    const go = (i: number) => { e.preventDefault(); const t = Math.min(n - 1, Math.max(0, i)); setActive(t); setJump(false); document.getElementById(id + t)?.scrollIntoView({ block: "nearest" }); };
    if (k === "ArrowDown") go(active == null ? cur : cur + 1);
    else if (k === "ArrowUp") go(active == null ? cur : cur - 1);
    else if (k === "Home") go(0);
    else if (k === "End") go(n - 1);
    else if (k === "Enter" || k === " ") { e.preventDefault(); if (n) pick(cur); }
    else if (k === "Escape") { e.preventDefault(); close(); }
    else if (k === "Tab") close();
    else if (k.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const c = k.toLowerCase();
      for (let s = 1; s <= n; s++) { const i = (cur + s) % n; if (opts[i].label.toLowerCase().startsWith(c)) { go(i); break; } }
    }
  };
  const id = "gs-" + label.replace(/\W+/g, "") + "-";
  const shown = active == null ? Math.max(0, sel) : active;
  return (
    <div style={{ position: "relative", display: "block", width: "100%", color: "var(--color-text)", textTransform: "none", letterSpacing: 0, fontFamily: '"Girassol", serif' }}>
      <button type="button" role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={id + "list"} aria-label={label} disabled={disabled} onClick={() => (open ? close() : show())} onBlur={close} onKeyDown={onKey}
        style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", minHeight: 44, boxSizing: "border-box", padding: "0 12px", borderRadius: 8, border: "1px solid " + (open ? "var(--color-gold)" : "var(--color-line)"), background: open ? "var(--color-card)" : bg, color: "var(--color-text)", font: '15px "Girassol", serif', textAlign: "left", cursor: disabled ? "not-allowed" : "pointer", transition: "background-color 100ms ease, border-color 150ms ease" }}>
        <span style={{ flex: 1, minWidth: 0, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis", color: sel >= 0 ? undefined : "var(--color-muted)" }}>{sel >= 0 ? opts[sel].label : placeholder}</span>
        <span aria-hidden="true" style={{ display: "inline-flex", color: "var(--color-muted)", transition: `transform 200ms ${EASE}`, transform: open ? "rotate(180deg)" : "none" }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
        </span>
      </button>
      <div onPointerDown={(e) => e.preventDefault()}
        style={{ position: "absolute", zIndex: 30, left: 0, top: "calc(100% + 6px)", minWidth: "100%", width: "max-content", maxWidth: 320, maxHeight: 300, overflowY: "auto", overscrollBehavior: "contain", scrollbarWidth: "thin", scrollbarColor: "var(--color-gold-dim) transparent", boxSizing: "border-box", padding: 4, borderRadius: 10, background: "var(--color-card)", border: "1px solid var(--color-line)", boxShadow: "0 8px 24px rgba(0,0,0,.45), 4px 5px 7px -4px var(--shadow-c)", transformOrigin: "top left",
          ...(open ? { opacity: 1, transform: "none", visibility: "visible", transition: `opacity 180ms ${EASE}, transform 180ms ${EASE}` } : { opacity: 0, transform: "scale(0.95)", visibility: "hidden", pointerEvents: "none", transition: `opacity 120ms ${EASE}, transform 120ms ${EASE}, visibility 0s linear 120ms` }) }}>
        <div role="listbox" id={id + "list"} aria-label={label} style={{ position: "relative", display: "grid", gap: 1 }} onPointerLeave={() => setActive(null)}>
          <span aria-hidden="true" style={{ position: "absolute", top: 0, left: 0, right: 0, height: ROW, borderRadius: 6, background: "rgb(var(--gold-rgb) / 0.18)", pointerEvents: "none", transform: `translateY(${shown * STEP}px)`, opacity: open && active != null ? 1 : 0, transition: jump ? "opacity 150ms ease" : `transform 220ms ${EASE}, opacity 150ms ease` }} />
          {opts.map((o, i) => (
            <div key={o.value} id={id + i} role="option" aria-selected={i === sel} onPointerEnter={() => { if (active !== i) { setJump(active == null && jump); setActive(i); } }} onClick={() => pick(i)}
              style={{ position: "relative", zIndex: 1, display: "flex", alignItems: "center", gap: 8, height: ROW, padding: "0 10px 0 12px", borderRadius: 6, fontSize: 15, cursor: "pointer", userSelect: "none", transition: "background-color 150ms ease", background: i === sel && active == null ? "rgb(var(--gold-rgb) / 0.10)" : undefined, color: i === sel ? "var(--color-title)" : "var(--color-text)" }}>
              <span style={{ flex: "1 1 auto", minWidth: 0, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{o.label}</span>
              <span aria-hidden="true" style={{ display: "inline-flex", flexShrink: 0, color: "var(--color-gold)", visibility: i === sel ? "visible" : "hidden" }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
