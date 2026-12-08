"use client";
import { useEffect, useRef, useState } from "react";

type Ask = { title: string; text?: string; ok?: string; danger?: boolean };
type Open = Ask & { done: (v: boolean) => void };
let show: ((o: Open) => void) | null = null;

/** Abre o modal de confirmação e resolve com a escolha. Substitui o window.confirm do navegador. */
export function ask(o: Ask): Promise<boolean> {
  return new Promise((done) => (show ? show({ ...o, done }) : done(window.confirm([o.title, o.text].filter(Boolean).join("\n\n")))));
}

/** Montado uma vez no layout; desenha o modal pedido por ask(). */
export function ConfirmHost() {
  const [cur, setCur] = useState<Open | null>(null);
  const okRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { show = (o) => setCur((prev) => { prev?.done(false); return o; }); return () => { show = null; }; }, []);
  const close = (v: boolean) => { cur?.done(v); setCur(null); };
  useEffect(() => {
    if (!cur) return;
    okRef.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); cur.done(false); setCur(null); } };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [cur]);
  if (!cur) return null;
  return (
    <div onClick={() => close(false)} style={{ position: "fixed", inset: 0, zIndex: 200, display: "flex", alignItems: "center", justifyContent: "center", padding: 16, background: "rgba(0,0,0,.65)", animation: "fadeIn 150ms ease" }}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby={cur.text ? "confirm-text" : undefined} onClick={(e) => e.stopPropagation()}
        style={{ width: "100%", maxWidth: 420, boxSizing: "border-box", padding: 22, borderRadius: 16, background: "var(--color-card)", border: "1px solid var(--color-line)", boxShadow: "0 16px 48px rgba(0,0,0,.6), 4px 5px 7px -4px var(--shadow-c)", display: "flex", flexDirection: "column", gap: 12, color: "var(--color-text)" }}>
        <h2 id="confirm-title" style={{ margin: 0, fontSize: 20, fontWeight: 700, color: "var(--color-title)" }}>{cur.title}</h2>
        {cur.text && <p id="confirm-text" style={{ margin: 0, fontSize: 15, lineHeight: 1.5, color: "var(--color-muted)" }}>{cur.text}</p>}
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", gap: 8, marginTop: 6 }}>
          <button type="button" className="btn btn-ghost" onClick={() => close(false)}>Cancelar</button>
          <button ref={okRef} type="button" className="btn btn-gold" onClick={() => close(true)} style={cur.danger ? { background: "#E06A4E", color: "#0D0D0B" } : undefined}>{cur.ok || "Confirmar"}</button>
        </div>
      </div>
    </div>
  );
}
