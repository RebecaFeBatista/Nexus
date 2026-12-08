"use client";
import { useEffect, useState } from "react";
import type { RollResult } from "@/lib/rules";

/** Mostra o resultado de uma rolagem com o d20 girando antes de "pousar". */
export function RollOverlay({ roll, onClose }: { roll: RollResult | null; onClose: () => void }) {
  const [rolling, setRolling] = useState(false);
  const [face, setFace] = useState(1);
  useEffect(() => {
    if (!roll) return;
    setRolling(true);
    let t = 0;
    const iv = setInterval(() => {
      t++;
      if (t >= 10) { clearInterval(iv); setRolling(false); }
      else setFace(1 + Math.floor(Math.random() * roll.faces));
    }, 60);
    return () => clearInterval(iv);
  }, [roll]);
  useEffect(() => {
    if (!roll) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [roll, onClose]);
  if (!roll) return null;
  const test = roll.kind === "test";
  const shown = rolling ? face : test ? roll.kept : roll.total;
  const color = !rolling && roll.crit ? "var(--color-gold-glow)" : !rolling && roll.nat1 ? "#E0475A" : "var(--color-title)";
  const keptIdx = test ? roll.dice.indexOf(roll.kept!) : -1;
  return (
    <div role="dialog" aria-label={"Rolagem: " + roll.label} onClick={() => !rolling && onClose()} className="no-print fixed inset-0 z-[80] flex cursor-pointer items-center justify-center bg-black/70 p-4" style={{ animation: "fadeIn .15s ease-out" }}>
      <div className="flex w-full max-w-sm flex-col items-center gap-3.5 rounded-2xl border border-accent bg-card p-6 text-center shadow-[0_24px_60px_rgba(0,0,0,.7)]">
        <p className="m-0 text-sm text-muted">{roll.who ? roll.who + " · " : ""}{roll.label} · {roll.dice.length}d{roll.faces}{test ? (roll.worst ? " (menor)" : " (maior)") : ""}{roll.bonus ? (roll.bonus > 0 ? "+" : "") + roll.bonus : ""}</p>
        <div className="relative h-28 w-28">
          <svg viewBox="0 0 100 100" className="h-full w-full" style={{ animation: rolling ? "d20spin .5s linear infinite" : "d20land .25s ease-out" }} aria-hidden="true">
            <polygon points="50,4 92,27 92,73 50,96 8,73 8,27" fill="#0D0D0B" stroke="var(--color-gold)" strokeWidth="3" />
            <polygon points="50,22 76,66 24,66" fill="none" stroke="var(--color-gold-dim)" strokeWidth="2" />
            <path d="M50 4v18M92 27L76 66M8 27l16 39M50 96L24 66M50 96l26-30M8 73l16-7M92 73l-16-7M8 27l42-5 42 5" stroke="var(--color-gold-dim)" strokeWidth="1.5" fill="none" />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center pt-2 text-3xl font-bold" style={{ color }}>{shown}</span>
        </div>
        {!rolling && (
          <>
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {roll.dice.map((v, i) => (
                <span key={i} className="inline-flex h-9 min-w-9 items-center justify-center rounded-lg px-1.5 text-sm font-semibold" style={i === keptIdx || !test ? { background: "var(--color-thumb)", color: "var(--color-accent)", border: "1px solid var(--color-gold)" } : { background: "var(--color-bg)", color: "var(--color-off)", border: "1px solid var(--color-line)" }}>{v}</span>
              ))}
              {roll.bonus !== 0 && <span className="text-muted">{roll.bonus > 0 ? "+ " : "− "}{Math.abs(roll.bonus)}</span>}
            </div>
            <p className="m-0 text-5xl font-bold text-title">{roll.total}</p>
            <p className="m-0 text-sm uppercase tracking-wider" style={{ color: roll.crit ? "var(--color-gold-glow)" : roll.nat1 ? "#E0475A" : "var(--color-muted)" }}>{roll.crit ? "20 natural!" : roll.nat1 ? "1 natural…" : test ? "Teste" : "Resultado"}</p>
            <p className="m-0 text-xs text-off">Clique para fechar</p>
          </>
        )}
      </div>
    </div>
  );
}
