"use client";
import { useEffect, useRef, useState } from "react";
import { THEMES, THEME_COOKIE, themeOf, type ThemeId } from "@/lib/theme";

/** Escolha de tema no menu do usuário. Vale para o navegador todo (cookie de 1 ano). */
export function ThemePicker({ bare = false }: { bare?: boolean }) {
  const [cur, setCur] = useState<ThemeId>("conhecimento");
  useEffect(() => { setCur(themeOf(document.documentElement.dataset.theme)); }, []);
  const pick = (id: ThemeId) => {
    setCur(id);
    document.documentElement.dataset.theme = id;
    document.cookie = `${THEME_COOKIE}=${id}; path=/; max-age=31536000; samesite=lax`;
  };
  return (
    <div role="radiogroup" aria-label="Tema" style={{ display: "flex", flexDirection: "column", ...(bare ? {} : { padding: "6px 0", margin: "6px 0", borderTop: "1px solid var(--color-line)", borderBottom: "1px solid var(--color-line)" }) }}>
      <span style={{ padding: "4px 12px 6px", fontSize: 12, letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--color-off)" }}>Tema</span>
      {THEMES.map((t) => {
        const on = t.id === cur;
        return (
          <button key={t.id} type="button" role="radio" aria-checked={on} onClick={() => pick(t.id)}
            style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 38, padding: "0 12px", borderRadius: 8, border: 0, background: on ? "rgb(var(--gold-rgb) / 0.14)" : "transparent", color: on ? "var(--color-title)" : "var(--color-text)", font: "inherit", textAlign: "left", cursor: "pointer" }}>
            <span aria-hidden="true" style={{ width: 16, height: 16, borderRadius: "50%", flex: "none", background: t.c, boxShadow: "0 0 0 2px #0D0D0B, 0 0 0 3px " + t.c + "99" }} />
            <span style={{ flex: 1 }}>{t.name}</span>
            {on && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5" /></svg>}
          </button>
        );
      })}
    </div>
  );
}

/** Botão compacto de tema para as telas sem o cabeçalho principal (mesa e ficha). */
export function ThemeButton() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", out); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", out); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div ref={ref} className="no-print" style={{ position: "relative", flex: "none" }}>
      <button type="button" aria-label="Tema" title="Tema" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}
        style={{ width: 44, height: 44, borderRadius: 10, border: "1px solid " + (open ? "var(--color-gold)" : "var(--color-line)"), background: "transparent", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <span aria-hidden="true" style={{ width: 18, height: 18, borderRadius: "50%", background: "var(--color-gold)", boxShadow: "0 0 0 2px #0D0D0B, 0 0 0 3px var(--color-accent)" }} />
      </button>
      {open && (
        <div role="dialog" aria-label="Tema" style={{ position: "absolute", right: 0, top: "calc(100% + 8px)", zIndex: 60, minWidth: 200, padding: 6, background: "var(--color-card)", border: "1px solid var(--color-line)", borderRadius: 12, boxShadow: "0 12px 32px rgba(0,0,0,.5), 4px 5px 7px -4px var(--shadow-c)", fontSize: 15, textTransform: "none" }}>
          <ThemePicker bare />
        </div>
      )}
    </div>
  );
}
