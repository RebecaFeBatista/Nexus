"use client";
import { useEffect, useState } from "react";
import type { RollResult } from "@/lib/rules";
import { DiceRow, ROLL_MS } from "@/components/Die3D";

/** Rolagem aparecendo por cima da mesa: os dados 3D giram, o total surge e o cartão some sozinho. Não trava a tela. */
export function RollShow({ roll, onClose }: { roll: RollResult; onClose: () => void }) {
  const [done, setDone] = useState(false);
  // folga caso a animação não avise (aba em segundo plano, por exemplo)
  useEffect(() => { const t = setTimeout(() => setDone(true), ROLL_MS + 500); return () => clearTimeout(t); }, []);
  useEffect(() => { if (!done) return; const t = setTimeout(onClose, 3800); return () => clearTimeout(t); }, [done, onClose]);
  const test = roll.kind === "test";
  const tone = roll.crit ? "var(--color-accent)" : roll.nat1 ? "#E06A4E" : "var(--color-muted)";
  return (
    <div style={{ position: "fixed", left: 0, right: 0, top: "16vh", zIndex: 80, display: "flex", justifyContent: "center", padding: "0 12px", pointerEvents: "none" }}>
      <button type="button" onClick={onClose} aria-label="Fechar rolagem" style={{ pointerEvents: "auto", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 12, minWidth: 220, maxWidth: "min(560px, 100%)", padding: "16px 22px 18px", borderRadius: 18, border: "1px solid " + (roll.crit ? "var(--color-accent)" : "var(--color-line)"), background: "rgb(var(--bg-rgb) / .9)", backdropFilter: "blur(6px)", boxShadow: "0 18px 48px rgba(0,0,0,.65)", color: "var(--color-text)", font: "inherit", textAlign: "center", animation: "rollIn .25s ease-out" }}>
        <span style={{ fontSize: 12, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--color-muted)" }}>{roll.who ? roll.who + " · " : ""}{roll.label}</span>
        <DiceRow roll={roll} onDone={() => setDone(true)} />
        <span role="status" aria-live="polite" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, minHeight: 62, opacity: done ? 1 : 0, transition: "opacity .25s ease" }}>
          <span style={{ fontSize: 40, lineHeight: 1, fontWeight: 700, color: "var(--color-title)" }}>{roll.total}</span>
          <span style={{ fontSize: 12, letterSpacing: ".08em", textTransform: "uppercase", color: tone }}>{roll.crit ? "20 natural!" : roll.nat1 ? "1 natural…" : roll.expr + (test && roll.dice.length > 1 ? " · valeu o " + roll.kept : "")}</span>
        </span>
      </button>
    </div>
  );
}
