"use client";
import { useEffect, useState } from "react";
import type { RollResult } from "@/lib/rules";
import { DiceRow, ROLL_MS } from "./Die3D";

/** Mostra o resultado de uma rolagem: os dados 3D giram e param no que saiu. */
export function RollOverlay({ roll, onClose }: { roll: RollResult | null; onClose: () => void }) {
  const [rolling, setRolling] = useState(false);
  // "rolando" até os dados 3D pararem (com uma folga, caso a animação esteja desligada no navegador)
  useEffect(() => {
    if (!roll) return;
    setRolling(true);
    const t = setTimeout(() => setRolling(false), ROLL_MS + 400);
    return () => clearTimeout(t);
  }, [roll]);
  useEffect(() => {
    if (!roll) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [roll, onClose]);
  if (!roll) return null;
  const test = roll.kind === "test";
  const keptIdx = test ? roll.dice.indexOf(roll.kept!) : -1;
  return (
    <div role="dialog" aria-label={"Rolagem: " + roll.label} onClick={() => !rolling && onClose()} className="no-print fixed inset-0 z-[80] flex cursor-pointer items-center justify-center bg-black/70 p-4" style={{ animation: "fadeIn .15s ease-out" }}>
      <div className="flex w-full max-w-sm flex-col items-center gap-3.5 rounded-2xl border border-accent bg-card p-6 text-center shadow-[0_24px_60px_rgba(0,0,0,.7)]">
        <p className="m-0 text-sm text-muted">{roll.who ? roll.who + " · " : ""}{roll.label} · {roll.dice.length}d{roll.faces}{test ? (roll.worst ? " (menor)" : " (maior)") : ""}{roll.bonus ? (roll.bonus > 0 ? "+" : "") + roll.bonus : ""}</p>
        <DiceRow key={roll.label + roll.dice.join() + roll.total} roll={roll} onDone={() => setRolling(false)} />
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
