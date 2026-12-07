"use client";
import { useEffect, useRef, useState } from "react";
import type { TableState, Token } from "@/lib/mesa";
import { EL_COLOR } from "@/lib/rules";
import { ElementBadge, ElementIcon } from "@/components/ElementIcon";

const SIZES = { s: 3, m: 4.5, l: 6.5, xl: 9 }; // % da largura do mapa
const RING = { buff: "#7FB069", debuff: "#E06A4E" };
const initials = (n: string) => n.split(/\s+/).map((w) => w[0] || "").join("").slice(0, 2).toUpperCase();
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

type Props = {
  state: TableState; isMaster: boolean; meId: number; selected: string | null; turnToken: string | null;
  onSelect: (id: string | null) => void; onMove: (id: string, x: number, y: number) => void; onRemove: (id: string) => void;
  children?: React.ReactNode;
};

/** Mapa da cena com tokens arrastáveis, zoom e pan. As posições são % do mapa, iguais para todo mundo. */
export function MapBoard({ state, isMaster, meId, selected, turnToken, onSelect, onMove, onRemove, children }: Props) {
  const view = useRef<HTMLDivElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 800, h: 450 });
  const [ratio, setRatio] = useState(16 / 9);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const dragRef = useRef<{ id: string; moved: boolean; last: number } | null>(null);
  const panRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const map = state.scene.map;

  useEffect(() => {
    const el = view.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (!map) { setRatio(16 / 9); return; }
    const img = new Image();
    img.onload = () => img.naturalHeight && setRatio(img.naturalWidth / img.naturalHeight);
    img.src = map;
  }, [map]);

  // a cena ocupa o maior retângulo com a proporção do mapa que cabe na área
  const w = Math.min(box.w, box.h * ratio), h = w / ratio;
  const canMove = (t: Token) => isMaster || (t.kind === "pc" && t.userId === meId);
  const pos = (e: React.PointerEvent) => {
    const r = scene.current!.getBoundingClientRect();
    return { x: clamp(((e.clientX - r.left) / r.width) * 100, 2, 98), y: clamp(((e.clientY - r.top) / r.height) * 100, 2, 98) };
  };
  const setZ = (v: number) => setZoom(Math.round(clamp(v, 0.5, 3) * 20) / 20);

  const tokenKey = (e: React.KeyboardEvent, t: Token) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d && canMove(t)) { e.preventDefault(); onMove(t.id, clamp(t.x + d[0] * (e.shiftKey ? 5 : 1), 2, 98), clamp(t.y + d[1] * (e.shiftKey ? 5 : 1), 2, 98)); }
    if ((e.key === "Delete" || e.key === "Backspace") && isMaster) { e.preventDefault(); onRemove(t.id); }
  };
  const presence = state.scene.presence;
  const pc = presence ? EL_COLOR[presence]?.c : null;

  return (
    <div ref={view} onWheel={(e) => setZ(zoom + (e.deltaY < 0 ? 0.1 : -0.1))} className="relative min-h-[360px] flex-1 select-none overflow-hidden rounded-2xl bg-black" style={{ border: "1px solid " + (pc || "#3A3830"), boxShadow: pc ? `inset 0 0 40px ${pc}33` : undefined, touchAction: "none" }}>
      <div
        className="absolute inset-0 flex items-center justify-center"
        style={{ cursor: panRef.current ? "grabbing" : "grab" }}
        onPointerDown={(e) => { if (e.target !== e.currentTarget && !(e.target as HTMLElement).dataset.bg) return; onSelect(null); e.currentTarget.setPointerCapture(e.pointerId); panRef.current = { x: pan.x, y: pan.y, px: e.clientX, py: e.clientY }; }}
        onPointerMove={(e) => { const p = panRef.current; if (p) setPan({ x: p.x + e.clientX - p.px, y: p.y + e.clientY - p.py }); }}
        onPointerUp={() => { panRef.current = null; }}
        onPointerCancel={() => { panRef.current = null; }}
      >
        <div ref={scene} data-bg="1" className="relative flex-none" style={{ width: w, height: h, transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, background: map ? `#000 url(${map}) center/100% 100% no-repeat` : "repeating-linear-gradient(135deg,#1A1A16 0 12px,#14140F 12px 24px)" }}>
          {state.tokens.map((t) => {
            const p = drag?.id === t.id ? drag : t;
            const size = (SIZES[t.size] / 100) * w;
            const mine = t.kind === "pc" && t.userId === meId;
            const c = t.kind === "npc" ? EL_COLOR[t.el || "Realidade"].c : mine ? "#D9A714" : "#E9C25A";
            const sel = selected === t.id, turn = turnToken === t.id;
            return (
              <button
                key={t.id} type="button" aria-label={t.name + (canMove(t) ? " (arraste para mover)" : "")}
                onKeyDown={(e) => tokenKey(e, t)}
                onPointerDown={(e) => { e.stopPropagation(); onSelect(t.id); if (!canMove(t)) return; e.currentTarget.setPointerCapture(e.pointerId); dragRef.current = { id: t.id, moved: false, last: 0 }; }}
                onPointerMove={(e) => {
                  const d = dragRef.current; if (!d || d.id !== t.id) return;
                  const q = pos(e); d.moved = true; setDrag({ id: t.id, ...q });
                  const now = Date.now(); if (now - d.last > 90) { d.last = now; onMove(t.id, q.x, q.y); }
                }}
                onPointerUp={(e) => { const d = dragRef.current; dragRef.current = null; if (d?.moved) { const q = pos(e); onMove(t.id, q.x, q.y); } setTimeout(() => setDrag(null), 250); }}
                onPointerCancel={() => { dragRef.current = null; setDrag(null); }}
                className="absolute border-0 bg-transparent p-0"
                style={{ left: p.x + "%", top: p.y + "%", width: size, height: size, transform: "translate(-50%, -50%)", cursor: canMove(t) ? "grab" : "pointer", zIndex: sel ? 12 : mine ? 11 : 10, transition: drag?.id === t.id ? "none" : "left .12s linear, top .12s linear", touchAction: "none" }}
              >
                <span className="flex h-full w-full items-center justify-center overflow-hidden font-bold text-title" style={{ borderRadius: t.shape === "square" ? "18%" : "50%", border: `${Math.max(2, size * 0.06)}px solid ${c}`, background: t.img ? `#1A1A16 url(${t.img}) center 20%/cover no-repeat` : "#1A1A16", fontSize: size * 0.34, boxShadow: [sel ? "0 0 0 3px #FFFAEB" : "", turn ? "0 0 0 3px #D9A714, 0 0 18px #D9A714" : "", ...t.rings.map((r, i) => `0 0 0 ${(sel || turn ? 5 : 2) + i * 3}px ${RING[r.t]}`), "0 4px 10px rgba(0,0,0,.6)"].filter(Boolean).join(", ") }}>
                  {!t.img && (t.kind === "npc" && t.el ? <ElementIcon el={t.el} size={size * 0.5} style={{ color: c }} /> : initials(t.name))}
                </span>
                {mine && <span className="absolute left-1/2 top-[-22px] -translate-x-1/2 whitespace-nowrap rounded-md bg-gold px-2 py-0.5 text-[10px] font-bold tracking-wider text-bg">VOCÊ ▾</span>}
                <span className="pointer-events-none absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] text-title">{t.name}{isMaster && t.kind === "npc" && t.pvMax ? ` · ${t.pv}/${t.pvMax}` : ""}</span>
              </button>
            );
          })}
        </div>
      </div>
      {presence && (
        <span className="pointer-events-none absolute left-3.5 top-3.5 flex items-center gap-2 rounded-full bg-black/75 py-1.5 pl-1.5 pr-3 text-[13px]">
          <ElementBadge el={presence} size={26} />Presença paranormal: {presence}
        </span>
      )}
      <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1 rounded-[10px] border border-line bg-card/95 p-1">
        <button type="button" aria-label="Diminuir zoom" onClick={() => setZ(zoom - 0.25)} className="h-9 w-9 cursor-pointer rounded-lg border border-line bg-bg text-text">−</button>
        <span className="min-w-12 text-center text-[13px]">{Math.round(zoom * 100)}%</span>
        <button type="button" aria-label="Aumentar zoom" onClick={() => setZ(zoom + 0.25)} className="h-9 w-9 cursor-pointer rounded-lg border border-line bg-bg text-text">+</button>
        <button type="button" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }} className="h-9 cursor-pointer rounded-lg border border-line bg-bg px-2.5 text-[13px] text-text">Ajustar</button>
      </div>
      {children}
    </div>
  );
}
