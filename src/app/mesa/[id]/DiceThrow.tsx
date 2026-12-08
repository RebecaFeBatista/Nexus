"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { RollResult } from "@/lib/rules";
import { Die } from "@/components/Die3D";

const MS = 1800, T = MS / 1000, STEP = 1 / 120;
const FRICTION = 2.4, WALL = 0.72, HIT = 0.85;

// sorteio com semente: a mesma rolagem faz a mesma trajetória em todas as telas
function seeded(text: string) {
  let a = 2166136261;
  for (let i = 0; i < text.length; i++) a = Math.imul(a ^ text.charCodeAt(i), 16777619);
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * Os dados arremessados por cima do mapa: entram por baixo, quicam nas bordas e uns nos outros, perdem velocidade e param
 * na face sorteada (o resultado já veio do servidor; aqui é só o movimento). Não bloqueia cliques no mapa.
 */
export function DiceThrow({ roll, onClose }: { roll: RollResult; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const els = useRef<(HTMLSpanElement | null)[]>([]);
  const [size, setSize] = useState(0);
  const [done, setDone] = useState(false);
  // cada corpo arremessado; o d100 vira dois d10 (dezenas e unidades)
  const pct = roll.faces === 100;
  const list = roll.dice.flatMap((v, src): { v: number; src: number; kind?: "tens" | "units" }[] => (pct ? [{ v, src, kind: "tens" }, { v, src, kind: "units" }] : [{ v, src }])).slice(0, 8), n = list.length;
  const test = roll.kind === "test", keptIdx = test ? roll.dice.indexOf(roll.kept!) : -1;
  const tone = roll.crit ? "var(--color-gold-glow)" : roll.nat1 ? "#E0475A" : undefined;

  useLayoutEffect(() => {
    const r = box.current!.getBoundingClientRect(), base = n === 1 ? 104 : n <= 3 ? 86 : n <= 6 ? 68 : 58;
    setSize(Math.max(40, Math.round(Math.min(base, r.width / (n <= 3 ? 4.5 : 6.5), r.height / 3.2))));
  }, [n]);

  useEffect(() => {
    if (!size || !box.current) return;
    const { width: W, height: H } = box.current.getBoundingClientRect();
    const rnd = seeded(roll.label + roll.dice.join() + roll.total), r = size * 0.47, top = r + 64; // a faixa de cima fica livre para o cartão do resultado
    const d = list.map((_, i) => ({
      x: Math.min(W - r, Math.max(r, W / 2 + (i - (n - 1) / 2) * size * 1.15)), y: H + size * (1 + (i % 2) * 0.6),
      vx: (rnd() - 0.5) * W * 1.5, vy: -H * (2.1 + rnd() * 1.1), inside: false,
    }));
    let t = 0;
    const advance = (to: number) => {
      while (t < Math.min(to, T)) {
        t += STEP;
        const k = Math.exp(-FRICTION * STEP);
        for (const p of d) {
          p.vx *= k; p.vy *= k; p.x += p.vx * STEP; p.y += p.vy * STEP;
          if (p.x < r) { p.x = r; p.vx = Math.abs(p.vx) * WALL; } else if (p.x > W - r) { p.x = W - r; p.vx = -Math.abs(p.vx) * WALL; }
          if (p.y < top) { p.y = top; p.vy = Math.abs(p.vy) * WALL; }
          if (p.y < H - r) p.inside = true; else if (p.inside) { p.y = H - r; p.vy = -Math.abs(p.vy) * WALL; }
        }
        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
          const a = d[i], b = d[j], dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy) || 0.01;
          if (dist >= 2 * r) continue;
          const nx = dx / dist, ny = dy / dist, push = (2 * r - dist) / 2;
          a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
          const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (rel < 0) { const imp = rel * (1 + HIT) / 2; a.vx += nx * imp; a.vy += ny * imp; b.vx -= nx * imp; b.vy -= ny * imp; }
        }
      }
    };
    const paint = () => {
      // "altura" do arremesso: quiques que vão morrendo, mostrados como escala
      const h = Math.abs(Math.cos((Math.PI * t) / 0.42)) * Math.exp(-2.8 * t) * (t < T ? 1 : 0);
      d.forEach((p, i) => { const el = els.current[i]; if (el) el.style.transform = `translate(${(p.x - size / 2).toFixed(1)}px, ${(p.y - size / 2).toFixed(1)}px) scale(${(1 + 0.5 * h).toFixed(3)})`; });
    };
    paint();
    const t0 = performance.now();
    let raf = requestAnimationFrame(function loop(now) { advance((now - t0) / 1000); paint(); if (t < T) raf = requestAnimationFrame(loop); });
    // garante o fim mesmo com a aba em segundo plano (sem quadros de animação)
    const end = setTimeout(() => { advance(T); paint(); setDone(true); }, MS + 150);
    return () => { cancelAnimationFrame(raf); clearTimeout(end); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- uma simulação por rolagem (o componente é recriado a cada uma)
  }, [size]);

  useEffect(() => { if (!done) return; const t = setTimeout(onClose, 4200); return () => clearTimeout(t); }, [done, onClose]);

  return (
    <div ref={box} style={{ position: "absolute", inset: 0, zIndex: 18, overflow: "hidden", pointerEvents: "none" }}>
      {size > 0 && list.map((b, i) => (
        <span key={i} ref={(el) => { els.current[i] = el; }} style={{ position: "absolute", left: 0, top: 0, width: size, height: size, willChange: "transform", filter: "drop-shadow(0 10px 8px rgba(0,0,0,.6))" }}>
          <Die faces={pct ? 10 : roll.faces} kind={b.kind} value={b.v} size={size} ms={MS} dim={test && b.src !== keptIdx} tone={!test || b.src === keptIdx ? tone : undefined} />
        </span>
      ))}
      <button type="button" onClick={onClose} aria-label="Fechar rolagem" style={{ position: "absolute", left: "50%", top: 12, transform: "translateX(-50%)", pointerEvents: done ? "auto" : "none", cursor: "pointer", display: "flex", alignItems: "center", gap: 12, maxWidth: "calc(100% - 24px)", padding: "8px 16px", borderRadius: 14, border: "1px solid " + (roll.crit ? "var(--color-accent)" : "var(--color-line)"), background: "rgb(var(--bg-rgb) / .92)", boxShadow: "0 12px 32px rgba(0,0,0,.6)", color: "var(--color-text)", font: "inherit", textAlign: "left", opacity: done ? 1 : 0, transition: "opacity .25s ease" }}>
        <span role="status" aria-live="polite" style={{ display: "contents" }}>
          {done && <>
            <span style={{ fontSize: 34, lineHeight: 1, fontWeight: 700, color: roll.crit ? "var(--color-accent)" : roll.nat1 ? "#E06A4E" : "var(--color-title)" }}>{roll.total}</span>
            <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
              <span style={{ fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{roll.who ? roll.who + " · " : ""}{roll.label}</span>
              <span style={{ fontSize: 12, letterSpacing: ".06em", textTransform: "uppercase", color: "var(--color-muted)" }}>{roll.crit ? "20 natural!" : roll.nat1 ? "1 natural…" : roll.expr + (test && roll.dice.length > 1 ? " · valeu o " + roll.kept : "") + (roll.dice.length * (pct ? 2 : 1) > n ? " · e mais dados" : "")}</span>
            </span>
          </>}
        </span>
      </button>
    </div>
  );
}
