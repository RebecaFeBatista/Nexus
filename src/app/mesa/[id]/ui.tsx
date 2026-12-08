"use client";
// Peças compartilhadas da tela de sessão (wireframes "Sessão" e "Mestre").
import { useRef, useState } from "react";

export const SHADOW = "4px 5px 7px -4px var(--shadow-c)";
export const FONT = '"Girassol", serif';
export const railBtn = (on = false): React.CSSProperties => ({ width: 44, height: 44, flex: "none", borderRadius: 10, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", ...(on ? { background: "var(--color-gold)", color: "#0D0D0B", border: 0 } : { background: "var(--color-card)", color: "var(--color-text)", border: "1px solid var(--color-line)" }) });
export const BTN: React.CSSProperties = { minHeight: 36, padding: "0 12px", borderRadius: 8, cursor: "pointer", font: `500 13px ${FONT}`, border: "1px solid var(--color-line)", background: "var(--color-bg)", color: "var(--color-text)" };
export const GOLD: React.CSSProperties = { minHeight: 44, padding: "0 16px", borderRadius: 10, border: 0, background: "var(--color-gold)", color: "#0D0D0B", font: `600 15px ${FONT}`, cursor: "pointer", boxShadow: SHADOW };
export const OUTLINE: React.CSSProperties = { minHeight: 44, padding: "0 16px", borderRadius: 10, border: "1px solid var(--color-accent)", background: "transparent", color: "var(--color-text)", font: `500 15px ${FONT}`, cursor: "pointer" };
export const DASHED: React.CSSProperties = { minHeight: 44, padding: "0 14px", borderRadius: 10, border: "1px dashed var(--color-accent)", background: "transparent", color: "var(--color-text)", font: `500 14px ${FONT}`, cursor: "pointer" };
export const vertical: React.CSSProperties = { writingMode: "vertical-rl", transform: "rotate(180deg)", fontSize: 13, textTransform: "uppercase", letterSpacing: "0.12em", color: "var(--color-muted)", whiteSpace: "nowrap" };
export const stripes = "repeating-linear-gradient(135deg, var(--color-high) 0 6px, var(--color-card) 6px 12px)";
export const initials = (n: string) => n.split(/\s+/).map((w) => w[0] || "").join("").slice(0, 2).toUpperCase();
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Retrato redondo (imagem ou iniciais sobre listras). */
export function Avatar({ img, name, size, ring, style }: { img?: string | null; name: string; size: number; ring?: string; style?: React.CSSProperties }) {
  return (
    <span aria-hidden="true" style={{ width: size, height: size, flex: "none", borderRadius: "50%", boxSizing: "border-box", border: ring, display: "flex", alignItems: "center", justifyContent: "center", fontSize: Math.max(10, size * 0.36), color: "var(--color-muted)", background: img ? `var(--color-card) url(${img}) center 20%/cover no-repeat` : stripes, ...style }}>{img ? "" : initials(name)}</span>
  );
}

/** Tamanho de painel que o usuário arrasta (ou ajusta com as setas). */
export function useSize(initial: number, min: number, max: number) {
  const [size, setSize] = useState(initial);
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ p: number; s: number } | null>(null);
  /** `dir` = +1 quando arrastar para a direita/baixo aumenta o painel. */
  const handle = (axis: "x" | "y", dir: 1 | -1, label: string) => ({
    role: "separator" as const, tabIndex: 0, "aria-label": label, "aria-orientation": (axis === "x" ? "vertical" : "horizontal") as "vertical" | "horizontal", "aria-valuenow": size, "aria-valuemin": min, "aria-valuemax": max,
    className: "rz",
    children: <span className="rzl" style={axis === "x" ? { position: "absolute", top: 0, bottom: 0, left: 3, width: 2, background: "transparent", transition: "background-color .15s" } : { position: "absolute", left: 0, right: 0, top: 3, height: 2, background: "transparent", transition: "background-color .15s" }} />,
    onPointerDown: (e: React.PointerEvent) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); start.current = { p: axis === "x" ? e.clientX : e.clientY, s: size }; setDragging(true); },
    onPointerMove: (e: React.PointerEvent) => { const s = start.current; if (s) setSize(clamp(s.s + ((axis === "x" ? e.clientX : e.clientY) - s.p) * dir, min, max)); },
    onPointerUp: () => { start.current = null; setDragging(false); },
    onPointerCancel: () => { start.current = null; setDragging(false); },
    onKeyDown: (e: React.KeyboardEvent) => {
      const step = e.shiftKey ? 48 : 16;
      const plus = axis === "x" ? (dir === 1 ? "ArrowRight" : "ArrowLeft") : dir === 1 ? "ArrowDown" : "ArrowUp";
      const minus = axis === "x" ? (dir === 1 ? "ArrowLeft" : "ArrowRight") : dir === 1 ? "ArrowUp" : "ArrowDown";
      if (e.key === plus) { e.preventDefault(); setSize((s) => clamp(s + step, min, max)); }
      if (e.key === minus) { e.preventDefault(); setSize((s) => clamp(s - step, min, max)); }
    },
    style: (axis === "x"
      ? { position: "absolute", top: 0, bottom: 0, [dir === 1 ? "right" : "left"]: -4, width: 8, cursor: "col-resize", zIndex: 15, touchAction: "none" }
      : { position: "absolute", left: 0, right: 0, top: -4, height: 8, cursor: "row-resize", zIndex: 15, touchAction: "none" }) as React.CSSProperties,
  });
  return { size, dragging, handle };
}

/** Painel lateral: trilho de 60px recolhido, largura fixa aberto. */
export const panel = (open: boolean, side: "l" | "r", w: number, dragging: boolean): React.CSSProperties => ({
  position: "relative", display: "flex", flexDirection: "column", boxSizing: "border-box", minHeight: 0,
  transition: dragging ? "none" : "flex-basis 220ms cubic-bezier(0.23,1,0.32,1), max-width 220ms cubic-bezier(0.23,1,0.32,1)",
  [side === "l" ? "borderRight" : "borderLeft"]: "1px solid var(--color-line)",
  ...(open ? { flex: `0 0 ${w}px`, maxWidth: w } : { flex: "0 0 60px", maxWidth: 60, alignItems: "center", padding: "12px 0", gap: 10, background: "rgb(var(--bg-rgb) / 0.5)" }),
});
