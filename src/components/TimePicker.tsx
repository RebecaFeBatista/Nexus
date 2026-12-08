"use client";
import { useState } from "react";
import { Chevron, pop, trigger } from "./DatePicker";

const pad = (n: number) => String(n).padStart(2, "0");
const cell = (on: boolean): React.CSSProperties => ({ height: 34, borderRadius: 8, cursor: "pointer", font: '14px "Girassol", serif', transition: "background-color 120ms ease",
  ...(on ? { background: "var(--color-gold)", color: "#0D0D0B", fontWeight: 700, border: 0, boxShadow: "4px 5px 7px -4px var(--shadow-c)" } : { background: "var(--color-bg)", color: "var(--color-text)", border: "1px solid #2A2925" }) });

/** Seletor de hora do wireframe "Componente · Time Picker". `value` em HH:MM. */
export function TimePicker({ value, onChange, label, bg = "var(--color-bg)" }: { value: string; onChange: (v: string) => void; label: string; bg?: string }) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value || "20:00");
  const h = m ? +m[1] : 20, mi = m ? +m[2] : 0;
  const [open, setOpen] = useState(false);
  const set = (hh: number, mm: number, close = false) => { onChange(pad(hh) + ":" + pad(mm)); if (close) setOpen(false); };
  const onKey = (e: React.KeyboardEvent) => {
    const k = e.key;
    if (!open) { if (k === "Enter" || k === " " || k === "ArrowDown") { e.preventDefault(); setOpen(true); } return; }
    if (k === "ArrowUp") { e.preventDefault(); set((h + 1) % 24, mi); }
    else if (k === "ArrowDown") { e.preventDefault(); set((h + 23) % 24, mi); }
    else if (k === "ArrowRight") { e.preventDefault(); set(h, (mi + 5) % 60); }
    else if (k === "ArrowLeft") { e.preventDefault(); set(h, (mi + 55) % 60); }
    else if (k === "Enter" || k === "Escape") { e.preventDefault(); setOpen(false); } else if (k === "Tab") setOpen(false);
  };
  const big: React.CSSProperties = { padding: "0 8px", borderRadius: 8, background: "rgb(var(--gold-rgb) / 0.12)" };
  const cap: React.CSSProperties = { fontSize: 12, color: "var(--color-off)", textTransform: "uppercase", letterSpacing: "0.06em" };
  return (
    <div style={{ position: "relative", display: "block", width: "100%", color: "var(--color-text)", textTransform: "none", letterSpacing: 0, fontFamily: '"Girassol", serif' }}>
      <button type="button" aria-haspopup="dialog" aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)} onBlur={() => setOpen(false)} onKeyDown={onKey} style={trigger(open, bg)}>
        <span aria-hidden="true" style={{ display: "inline-flex", color: "var(--color-accent)" }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg></span>
        <span style={{ flex: 1, fontSize: 16, letterSpacing: "0.04em" }}>{pad(h)}:{pad(mi)}</span>
        <Chevron open={open} />
      </button>
      <div role="dialog" aria-label={label} onPointerDown={(e) => e.preventDefault()} style={pop(open, { width: 360, maxWidth: "90vw", padding: 14 })}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "center", gap: 4, marginBottom: 12, fontSize: 32, color: "var(--color-title)" }}>
          <span style={big}>{pad(h)}</span><span style={{ color: "var(--color-off)" }}>:</span><span style={big}>{pad(mi)}</span>
        </div>
        <div style={{ display: "flex", gap: 14 }}>
          <div style={{ flex: 6, display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={cap}>Hora</span>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(6, minmax(0, 1fr))", gap: 3 }}>
              {Array.from({ length: 24 }, (_, i) => <button key={i} type="button" tabIndex={-1} aria-pressed={i === h} onClick={() => set(i, mi)} style={cell(i === h)}>{pad(i)}</button>)}
            </div>
          </div>
          <div style={{ width: 1, background: "var(--color-line)" }} />
          <div style={{ flex: 3, display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={cap}>Minuto</span>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 3 }}>
              {Array.from({ length: 12 }, (_, i) => i * 5).map((v) => <button key={v} type="button" tabIndex={-1} aria-pressed={v === mi} onClick={() => set(h, v, true)} style={cell(v === mi)}>{pad(v)}</button>)}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--color-line)" }}>
          {[[19, 0], [19, 30], [20, 0], [21, 0]].map(([ph, pm]) => (
            <button key={ph + ":" + pm} type="button" tabIndex={-1} onClick={() => set(ph, pm, true)} style={{ minHeight: 32, padding: "0 12px", borderRadius: 99, cursor: "pointer", font: '13px "Girassol", serif', ...(ph === h && pm === mi ? { background: "rgb(var(--gold-rgb) / 0.18)", color: "var(--color-title)", border: "1px solid var(--color-gold)" } : { background: "transparent", color: "var(--color-muted)", border: "1px solid var(--color-line)" }) }}>{pad(ph)}:{pad(pm)}</button>
          ))}
        </div>
      </div>
    </div>
  );
}
