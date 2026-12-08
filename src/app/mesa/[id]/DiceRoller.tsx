"use client";
import { useState } from "react";

const TYPES = [4, 6, 8, 10, 12, 20, 100];
const box: React.CSSProperties = { minHeight: 40, borderRadius: 8, border: "1px solid var(--color-line)", background: "var(--color-bg)", color: "var(--color-text)", font: "inherit", fontWeight: 600, cursor: "pointer" };

function Stepper({ label, value, set, min, max, show }: { label: string; value: number; set: React.Dispatch<React.SetStateAction<number>>; min: number; max: number; show?: (n: number) => string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <span style={{ flex: 1, fontSize: 13, color: "var(--color-muted)" }}>{label}</span>
      <button type="button" aria-label={"Diminuir " + label.toLowerCase()} disabled={value <= min} onClick={() => set((v) => Math.max(min, v - 1))} style={{ ...box, width: 40 }}>−</button>
      <span aria-live="polite" style={{ minWidth: 34, textAlign: "center", fontWeight: 700, color: "var(--color-title)" }}>{show ? show(value) : value}</span>
      <button type="button" aria-label={"Aumentar " + label.toLowerCase()} disabled={value >= max} onClick={() => set((v) => Math.min(max, v + 1))} style={{ ...box, width: 40 }}>+</button>
    </div>
  );
}

/** Rolador livre do mestre: escolhe quantos dados, de que tipo e o bônus, sem precisar digitar no chat. */
export function DiceRoller({ onRoll, hidden, setHidden }: { onRoll: (expr: string) => void; hidden: boolean; setHidden: (v: boolean) => void }) {
  const [n, setN] = useState(1);
  const [f, setF] = useState(20);
  const [b, setB] = useState(0);
  const expr = `${n}d${f}${b ? (b > 0 ? "+" : "") + b : ""}`;
  return (
    <div role="group" aria-label="Rolar dados" style={{ width: 300, maxWidth: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 10, padding: 14, borderRadius: 14, background: "rgb(var(--card-rgb) / 0.97)", border: "1px solid var(--color-line)", boxShadow: "0 16px 40px rgba(0,0,0,.7)" }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
        {TYPES.map((t) => <button key={t} type="button" aria-pressed={f === t} onClick={() => setF(t)} style={{ ...box, ...(f === t ? { background: "var(--color-gold)", color: "#0D0D0B", border: 0 } : null) }}>d{t}</button>)}
      </div>
      <Stepper label="Quantidade" value={n} set={setN} min={1} max={20} />
      <Stepper label="Bônus" value={b} set={setB} min={-50} max={50} show={(v) => (v > 0 ? "+" + v : String(v))} />
      <label style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 32, fontSize: 13, color: "var(--color-muted)", cursor: "pointer" }}>
        <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} style={{ width: 18, height: 18, accentColor: "var(--color-gold)" }} />Rolagem oculta (só o mestre vê)
      </label>
      {f === 20 && n > 1 && <span style={{ fontSize: 12, color: "var(--color-off)" }}>Vários d20 contam como teste: vale o maior.</span>}
      <button type="button" onClick={() => onRoll(expr)} style={{ minHeight: 44, borderRadius: 10, border: 0, background: "var(--color-gold)", color: "#0D0D0B", font: "inherit", fontWeight: 700, cursor: "pointer" }}>Rolar {expr}</button>
    </div>
  );
}
