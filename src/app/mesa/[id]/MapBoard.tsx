"use client";
import { useEffect, useLayoutEffect, useRef, useState, Fragment } from "react";
import type { Crop, FogOp, TableState, Token } from "@/lib/mesa";
import type { MoveSignal } from "@/lib/realtime";
import { socketStats } from "./useSync";
import { cleanOp, levelOf } from "@/lib/fog";
import { GRID_DEFAULT, GRID_MAX, GRID_MIN, measure, type Grid } from "@/lib/grid";
import { EL_COLOR } from "@/lib/rules";
import { ElementIcon } from "@/components/ElementIcon";
import { Icon, I } from "@/components/Icons";
import type { MapObj } from "@/lib/objects";
import { ObjectArt, ObjectButton, ObjectModeBar, ObjectOverlay, useObjTools, type ObjOp } from "./MapObjects";
import { clamp, FONT, initials } from "./ui";

const SIZES = { s: 3, m: 4.5, l: 6.5, xl: 9 }; // largura do token em % da largura do mapa
const RINGC = { buff: "#7FB069", debuff: "#E06A4E" };
const ZB: React.CSSProperties = { width: 34, height: 34, borderRadius: 8, border: "1px solid var(--color-line)", background: "var(--color-bg)", color: "var(--color-text)", cursor: "pointer", font: `600 16px ${FONT}` };
/** Intervalo entre posições enviadas durante o arrasto de um token. */
const DRAG_SEND = 45;
/** Amostras por envio, no máximo (o servidor recusa mais que 32). */
const DRAG_SAMPLES = 24;
/** Atraso fixo (ms) com que o arrasto de outra pessoa é reproduzido: cobre o intervalo de envio e a variação da rede. */
const TRACK_BUFFER = 110;
/** Sem amostra nova por este tempo, o arrasto alheio é abandonado e o token volta à posição salva. */
const TRACK_TTL = 3000;
/** Com o token parado na mão, a posição é reenviada neste intervalo (ms). */
const DRAG_HOLD = 500;
/** Tempo máximo (ms) que o token solto espera a mesa confirmar a posição antes de voltar a seguir o estado. */
const DROP_WAIT = 1500;
/** Tempo (ms) que a posição confirmada precisa se manter para o token solto voltar a seguir o estado. */
const DROP_SETTLE = 400;
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Pixels que o ponteiro precisa andar para o clique virar arrasto. */
const DRAG_START = 3;
/** Deslize dos tokens (ms): curto ao seguir um arrasto ao vivo, mais longo num salto isolado de um ponto a outro. */
const GLIDE_FOLLOW = 70, GLIDE_JUMP = 150;
/** Arrasto de outra pessoa em reprodução: amostras `[quando tocar, x, y]` no meu relógio. */
type Track = {
  pts: [number, number, number][]; off: number; ox: number; oy: number; ended: boolean;
  /** Medidas deste arrasto, escritas no console quando ele termina. */
  stat: { batches: number; samples: number; lost: number; late: number; lateMax: number; lastN: number; off0: number; gapMax: number; lastAt: number; starved: number; maxStep: number; began: number };
};
type Glide = { x: number; y: number; tx: number; ty: number; tau: number; at: number; track?: Track };
const NOCROP: Crop = { l: 0, t: 0, r: 0, b: 0 };
const NOOBJ: MapObj[] = [];

type Props = {
  state: TableState; isMaster: boolean; meId: number; selected: string | null; turnToken: string | null;
  onSelect: (id: string | null) => void; /** Abre o painel do token selecionado (lápis ao lado do token). Sem isto, o lápis não aparece. */ onEdit?: (id: string) => void; onMove: (id: string, x: number, y: number) => void;
  /** Trechos do meu arrasto (amostras `[ms desde t, x, y]`), para os outros reproduzirem o movimento. */ onDragPath?: (id: string, t: number, samples: [number, number, number][], end: boolean) => void;
  /** O mapa registra aqui quem recebe os trechos de arrasto de outras pessoas. */ remoteMoves?: React.RefObject<((m: MoveSignal) => void) | null>;
  onRemove: (id: string) => void;
  onDrop?: (data: MapDropData, x: number, y: number, ratio: number) => void;
  onCrop?: (c: Crop | null) => void; onRotate?: () => void; onBackground?: () => void;
  /** Névoa (mestre): liga/desliga, revela ou cobre um retângulo, desfaz, cobre tudo. */
  onFog?: (f: { on?: boolean; add?: FogOp; undo?: boolean; clear?: boolean; all?: boolean }) => void;
  /** Grade (mestre): liga com um tamanho ou desliga com null. */
  onGrid?: (g: Grid | null) => void;
  /** Objetos do mapa (mestre): pôr, mover, redimensionar, mostrar/ocultar, apagar. */
  onObj?: (op: ObjOp) => void;
  /** Marca um ponto do mapa para todos (duplo clique). */
  onPing?: (x: number, y: number) => void;
  border: string; glow?: string; children?: React.ReactNode;
};

export type MapDropData =
  | { type: "existing-token"; id: string }
  | { type: "token"; source: "library"; lib: number }
  | { type: "token"; source: "threat"; threat: string }
  | { type: "token"; source: "custom"; custom: number }
  | { type: "item"; lib: number };

function readMapDrop(raw: string): MapDropData | null {
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return null;
    const data = value as Record<string, unknown>;
    if (data.type === "existing-token" && typeof data.id === "string" && data.id) return { type: "existing-token", id: data.id };
    if (data.type === "token" && data.source === "library" && Number.isInteger(data.lib) && Number(data.lib) > 0) return { type: "token", source: "library", lib: Number(data.lib) };
    if (data.type === "token" && data.source === "threat" && typeof data.threat === "string" && data.threat) return { type: "token", source: "threat", threat: data.threat };
    if (data.type === "token" && data.source === "custom" && Number.isInteger(data.custom) && Number(data.custom) > 0) return { type: "token", source: "custom", custom: Number(data.custom) };
    if (data.type === "item" && Number.isInteger(data.lib) && Number(data.lib) > 0) return { type: "item", lib: Number(data.lib) };
    return null;
  } catch {
    return null;
  }
}

/** Mapa da cena: tokens arrastáveis, zoom, pan e (para o mestre) recorte. Posições em % do mapa, iguais para todos. */
export function MapBoard({ state, isMaster, meId, selected, turnToken, onSelect, onEdit, onMove, onDragPath, remoteMoves, onRemove, onDrop, onCrop, onRotate, onBackground, onFog, onGrid, onObj, onPing, border, glow, children }: Props) {
  const layer = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const [ratio, setRatio] = useState(16 / 9);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [panning, setPanning] = useState(false);
  /** `dropped`: o token já foi solto e fica nesta posição até a mesa confirmar o movimento. */
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; dropped?: boolean } | null>(null);
  const [mapDrop, setMapDrop] = useState(false);
  const [cropping, setCropping] = useState(false);
  const [cropDraft, setCropDraft] = useState<Crop | null>(null);
  const dragRef = useRef<{ id: string; moved: boolean; sx: number; sy: number; dx: number; dy: number; buf: [number, number, number][]; timer?: ReturnType<typeof setTimeout>; hold?: ReturnType<typeof setInterval>; q?: { x: number; y: number } } | null>(null);
  const tokenEls = useRef(new Map<string, HTMLButtonElement>());
  /** Posição do token na minha mão. Vai direto para a tela, sem redesenhar o mapa a cada movimento do ponteiro. */
  const livePos = useRef<{ x: number; y: number } | null>(null);
  const glides = useRef(new Map<string, Glide>());
  const glideRaf = useRef(0);
  const panRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const cropRef = useRef<keyof Crop | null>(null);
  const [fogMode, setFogMode] = useState<null | "reveal" | "hide">(null);
  const [fogDraft, setFogDraft] = useState<number[] | null>(null);
  /** Pincel da névoa: raio em % da largura do mapa e força (0,25 a 1). */
  const [fogSize, setFogSize] = useState(4);
  const [fogForce, setFogForce] = useState(1);
  const [brushAt, setBrushAt] = useState<{ x: number; y: number } | null>(null);
  const map = state.scene.map;
  const rot = (map && state.scene.rots?.[map]) || 0, side = rot % 180 !== 0;
  const saved = (map && state.scene.crops[map]) || NOCROP;
  const CR = cropDraft || saved;
  const cropped = !!(saved.l || saved.t || saved.r || saved.b);
  const fog = map ? state.scene.fog?.[map] : undefined;
  const grid = map ? state.scene.grids?.[map] : undefined;
  const objs = (map && state.scene.objects?.[map]) || NOOBJ;
  const ot = useObjTools();
  const objPt = (e: { clientX: number; clientY: number }) => fogPt(e as React.PointerEvent);
  // régua: só na tela de quem mede; some ao soltar
  const [ruler, setRuler] = useState(false);
  const [rule, setRule] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const dist = rule ? measure(rule.x0, rule.y0, rule.x1, rule.y1, grid?.n ?? GRID_DEFAULT, ratio) : null;
  const num = (v: number) => String(v).replace(".", ",");
  // ping: aparece por 4 s quando chega um novo (o que já estava na cena ao abrir não reaparece)
  const ping = state.scene.ping, pingN = ping?.n ?? 0;
  const seenPing = useRef(pingN);
  const [pingOn, setPingOn] = useState<NonNullable<typeof ping> | null>(null);
  useEffect(() => {
    if (!ping || pingN === seenPing.current) return;
    seenPing.current = pingN; setPingOn(ping);
    const t = setTimeout(() => setPingOn(null), 4000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pingN]);
  const fogPt = (e: React.PointerEvent) => { const r = layer.current!.getBoundingClientRect(); return { x: clamp(((e.clientX - r.left) / r.width) * 100, 0, 100), y: clamp(((e.clientY - r.top) / r.height) * 100, 0, 100) }; };
  // rascunho da passada: revelar com força f deixa a área com revelação f; cobrir deixa com 1 − f
  const draftOp: FogOp | null = fogDraft ? cleanOp({ s: "b", pts: fogDraft, r: fogSize, k: ratio, a: fogMode === "hide" ? 1 - fogForce : fogForce }) : null;
  // a máscara usa tons de cinza: branco = névoa cheia, preto = revelado
  const fogEl = (o: FogOp, key: React.Key) => {
    const v = Math.round(255 * (1 - levelOf(o))), c = `rgb(${v},${v},${v})`, sy = 1 / ratio;
    if (o.s === "b" && o.pts) {
      const k = o.k || ratio, p = o.pts, r = o.r || 1;
      if (p.length < 4) return <circle key={key} cx={p[0]} cy={p[1] / k} r={r} fill={c} />;
      return <polyline key={key} points={p.map((n, i) => (i % 2 ? n / k : n)).join(" ")} fill="none" stroke={c} strokeWidth={r * 2} strokeLinecap="round" strokeLinejoin="round" />;
    }
    if (o.s === "p" && o.pts) return <polygon key={key} points={o.pts.map((n, i) => (i % 2 ? n * sy : n)).join(" ")} fill={c} />;
    if (o.s === "c") return <ellipse key={key} cx={o.x + o.w / 2} cy={(o.y + o.h / 2) * sy} rx={o.w / 2} ry={(o.h / 2) * sy} fill={c} />;
    return <rect key={key} x={o.x} y={o.y * sy} width={o.w} height={o.h * sy} fill={c} />;
  };
  useEffect(() => { setFogDraft(null); if (!map) setFogMode(null); }, [map]);
  // soltar em qualquer lugar da tela (até em cima da barra da névoa) conclui a passada
  const draftRef = useRef<FogOp | null>(null), fogRef = useRef(onFog);
  draftRef.current = draftOp; fogRef.current = onFog;
  const painting = !!fogDraft;
  useEffect(() => {
    if (!painting) return;
    const end = () => { const o = draftRef.current; if (o) fogRef.current?.({ add: o }); setTimeout(() => setFogDraft(null), 250); };
    window.addEventListener("pointerup", end); window.addEventListener("pointercancel", end);
    return () => { window.removeEventListener("pointerup", end); window.removeEventListener("pointercancel", end); };
  }, [painting]);

  useEffect(() => {
    if (!map) { setRatio(16 / 9); return; }
    const img = new Image();
    // de lado (90° ou 270°) a área do mapa troca largura por altura
    img.onload = () => img.naturalHeight && setRatio(side ? img.naturalHeight / img.naturalWidth : img.naturalWidth / img.naturalHeight);
    img.src = map;
  }, [map, side]);
  useEffect(() => { setCropDraft(null); }, [map, saved.l, saved.t, saved.r, saved.b]);
  // tamanho da área do mapa medido em JS: unidades cqh falham quando a altura vem só de min-height (layout de celular)
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = view.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // cadeado: trava arrastar e zoom do mapa nesta tela (os tokens continuam se movendo); fica lembrado no aparelho
  const [locked, setLocked] = useState(false);
  const lockRef = useRef(false);
  lockRef.current = locked;
  useEffect(() => { try { setLocked(localStorage.getItem("nexus_mapa_travado") === "1"); } catch {} }, []);
  const toggleLock = () => { const v = !locked; setLocked(v); try { localStorage.setItem("nexus_mapa_travado", v ? "1" : "0"); } catch {} };
  // roda do mouse = zoom (listener não passivo para poder impedir a rolagem da página)
  useEffect(() => {
    const el = view.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => { e.preventDefault(); if (lockRef.current) return; setZoom((z) => clamp(Math.round(z * (e.deltaY < 0 ? 1.1 : 1 / 1.1) * 100) / 100, 0.5, 2.5)); };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  const canMove = (t: Token) => !cropping && !fogMode && (isMaster || (t.kind === "pc" && t.userId === meId));
  const raw = (e: React.PointerEvent) => {
    const r = layer.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 };
  };
  /** Posição no mapa; `off` mantém o token preso ao ponto em que foi agarrado, sem pular para o centro do ponteiro. */
  const pos = (e: React.PointerEvent, off?: { dx: number; dy: number }) => {
    const q = raw(e);
    return { x: clamp(q.x + (off?.dx ?? 0), 2, 98), y: clamp(q.y + (off?.dy ?? 0), 2, 98) };
  };

  // Tokens deslizam até a posição nova em vez de saltar: o que eu arrasto segue o ponteiro na hora; o
  // arrasto de outra pessoa é reproduzido amostra a amostra, com os tempos em que foi feito; o resto
  // (movimento salvo, teclado) é interpolado quadro a quadro até o alvo.
  const runGlide = useRef(() => {});
  runGlide.current = () => {
    if (glideRaf.current) return;
    let last = performance.now();
    const step = (time: number) => {
      const dt = Math.min(Math.max(time - last, 0), 50); last = time;
      let again = false;
      for (const [tid, g] of glides.current) {
        const tr = g.track;
        if (tr) {
          const pts = tr.pts;
          while (pts.length > 1 && pts[1][0] <= time) pts.shift();
          const a = pts[0], b = pts[1];
          const px = g.x, py = g.y;
          if (b && a[0] <= time) { const k = (time - a[0]) / (b[0] - a[0] || 1); g.x = a[1] + (b[1] - a[1]) * k; g.y = a[2] + (b[2] - a[2]) * k; }
          else if (a[0] <= time) { g.x = a[1]; g.y = a[2]; }
          tr.stat.maxStep = Math.max(tr.stat.maxStep, Math.hypot(g.x - px, g.y - py));
          // Terminou de reproduzir: fica onde o token foi solto até a posição salva chegar. Se quem arrastava sumiu, volta.
          const played = !b && a[0] <= time, saved = g.tx !== tr.ox || g.ty !== tr.oy;
          const st = tr.stat;
          if (played && !tr.ended) st.starved++;
          if (played && ((tr.ended && saved) || time - a[0] > TRACK_TTL)) {
            g.track = undefined; g.tau = GLIDE_FOLLOW;
            console.info(`[realtime] arrasto recebido: ${st.batches} trechos, ${st.samples} amostras em ${Math.round(a[0] - st.began)}ms | perdidos ${st.lost} | atrasados ${st.late} (pior ${Math.round(st.lateMax)}ms) | maior intervalo entre trechos ${Math.round(st.gapMax)}ms | atraso de reprodução ${Math.round(TRACK_BUFFER + tr.off - st.off0)}ms | quadros esperando amostra ${st.starved} | maior passo ${st.maxStep.toFixed(2)}% | ping ${socketStats.rtt}ms | fim ${tr.ended ? "recebido" : "NÃO recebido"}`);
          }
          again = true;
        } else if (g.x !== g.tx || g.y !== g.ty) {
          const k = 1 - Math.exp(-dt / g.tau), dx = g.tx - g.x, dy = g.ty - g.y;
          if (Math.abs(dx) < 0.03 && Math.abs(dy) < 0.03) { g.x = g.tx; g.y = g.ty; }
          else { g.x += dx * k; g.y += dy * k; again = true; }
        } else continue;
        const el = tokenEls.current.get(tid);
        if (el) { el.style.left = g.x + "%"; el.style.top = g.y + "%"; }
      }
      glideRaf.current = again ? requestAnimationFrame(step) : 0;
    };
    glideRaf.current = requestAnimationFrame(step);
  };
  useLayoutEffect(() => {
    const now = performance.now(), map = glides.current;
    const still = reducedMotion();
    const ids = new Set<string>();
    let moving = false;
    for (const t of state.tokens) {
      ids.add(t.id);
      const mine = drag?.id === t.id, p = mine ? (!drag.dropped && livePos.current) || drag : t;
      const g = map.get(t.id);
      if (!g || mine || still) map.set(t.id, { x: p.x, y: p.y, tx: p.x, ty: p.y, tau: GLIDE_FOLLOW, at: now });
      else if (g.tx !== p.x || g.ty !== p.y) {
        // alvos em sequência rápida são um movimento contínuo; um alvo isolado é um salto de um ponto a outro
        g.tau = now - g.at < 250 ? GLIDE_FOLLOW : GLIDE_JUMP;
        g.tx = p.x; g.ty = p.y; g.at = now;
      }
      const cur = map.get(t.id)!, el = tokenEls.current.get(t.id);
      if (el) { el.style.left = cur.x + "%"; el.style.top = cur.y + "%"; } // o React acabou de escrever o alvo: volta para a posição exibida
      if (cur.track || cur.x !== cur.tx || cur.y !== cur.ty) moving = true;
    }
    for (const k of [...map.keys()]) if (!ids.has(k)) map.delete(k);
    if (moving) runGlide.current();
  });
  useEffect(() => () => cancelAnimationFrame(glideRaf.current), []);
  // Trechos do arrasto de outra pessoa: entram na fila do token e tocam com um pequeno atraso fixo, que
  // absorve a variação da rede. O relógio de quem arrasta é alinhado ao meu pelo primeiro trecho do arrasto.
  useEffect(() => {
    if (!remoteMoves) return;
    const receive = (m: MoveSignal) => {
      const g = glides.current.get(m.id);
      if (!g || !m.p.length || dragRef.current?.id === m.id || reducedMotion()) return;
      const now = performance.now(), off = now - (m.t + m.p[m.p.length - 1][0]);
      let tr = g.track;
      if (!tr || tr.ended) {
        // começa de onde o token está na tela agora, para não saltar até a primeira amostra
        tr = g.track = { pts: [[now, g.x, g.y]], off, ox: g.tx, oy: g.ty, ended: false, stat: { batches: 0, samples: 0, lost: 0, late: 0, lateMax: 0, lastN: m.n ?? -1, off0: off, gapMax: 0, lastAt: now, starved: 0, maxStep: 0, began: now } };
        if (m.n !== undefined) tr.stat.lastN = m.n - 1;
      } else {
        // Trecho que chegou depois da hora de tocar: atrasa a reprodução deste arrasto o quanto faltou,
        // em vez de pular amostras. O token anda um pouco mais atrás, mas não se teletransporta.
        const late = now - (m.t + m.p[0][0] + tr.off + TRACK_BUFFER);
        if (late > 0) { tr.off += late; tr.stat.late++; tr.stat.lateMax = Math.max(tr.stat.lateMax, late); }
      }
      const st = tr.stat;
      st.batches++; st.samples += m.p.length; st.gapMax = Math.max(st.gapMax, now - st.lastAt); st.lastAt = now;
      if (m.n !== undefined) { if (m.n > st.lastN + 1) st.lost += m.n - st.lastN - 1; st.lastN = m.n; }
      for (const [dt, x, y] of m.p) {
        const at = m.t + dt + tr.off + TRACK_BUFFER;
        if (at > tr.pts[tr.pts.length - 1][0]) tr.pts.push([at, x, y]);
      }
      if (m.end) tr.ended = true;
      runGlide.current();
    };
    remoteMoves.current = receive;
    return () => { if (remoteMoves.current === receive) remoteMoves.current = null; };
  }, [remoteMoves]);
  // Token solto: fica onde foi largado até a mesa trazer essa posição (ou desistir de esperar), para uma
  // resposta mais antiga que chegue nesse intervalo não o puxar de volta.
  const dropped = drag?.dropped ? drag : null;
  const droppedToken = dropped ? state.tokens.find((t) => t.id === dropped.id) : undefined;
  const confirmed = !!dropped && (!droppedToken || (Math.abs(droppedToken.x - dropped.x) < 0.01 && Math.abs(droppedToken.y - dropped.y) < 0.01));
  useEffect(() => {
    if (!dropped) return;
    // a posição otimista já bate na hora: espera ela se manter um pouco, ou o prazo máximo se algo a tirou do lugar
    const timer = setTimeout(() => setDrag((c) => (c === dropped ? null : c)), confirmed ? DROP_SETTLE : DROP_WAIT);
    return () => clearTimeout(timer);
  }, [dropped, confirmed]);
  /** Envia as amostras acumuladas do meu arrasto. */
  const flushDrag = (d: NonNullable<typeof dragRef.current>, end: boolean) => {
    clearTimeout(d.timer); d.timer = undefined;
    if (end) clearInterval(d.hold);
    if (!onDragPath || !d.buf.length) { d.buf = []; return; }
    const t0 = d.buf[0][0];
    onDragPath(d.id, t0, d.buf.map(([t, x, y]) => [t - t0, x, y]), end);
    d.buf = [];
  };
  const sample = (d: NonNullable<typeof dragRef.current>, q: { x: number; y: number }) => {
    if (!onDragPath) return;
    d.q = q;
    // Token parado na mão: repete a posição de tempos em tempos, para quem assiste saber que ele continua sendo segurado.
    d.hold ??= setInterval(() => { if (dragRef.current === d && !d.buf.length && d.q) sample(d, d.q); }, DRAG_HOLD);
    d.buf.push([performance.now(), q.x, q.y]);
    if (d.buf.length >= DRAG_SAMPLES) flushDrag(d, false);
    else if (d.timer === undefined) d.timer = setTimeout(() => flushDrag(d, false), DRAG_SEND);
  };
  const dropOnMap = (e: React.DragEvent<HTMLDivElement>) => {
    setMapDrop(false);
    if (!isMaster || !onDrop || fogMode || cropping) return;
    e.preventDefault(); e.stopPropagation();
    const data = readMapDrop(e.dataTransfer.getData("text/plain"));
    if (!data) return;
    const r = e.currentTarget.getBoundingClientRect();
    onDrop(data, clamp(((e.clientX - r.left) / r.width) * 100, 2, 98), clamp(((e.clientY - r.top) / r.height) * 100, 2, 98), ratio);
  };
  const tokenKey = (e: React.KeyboardEvent, t: Token) => {
    const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key];
    if (d && canMove(t)) { e.preventDefault(); onMove(t.id, clamp(t.x + d[0] * (e.shiftKey ? 5 : 1), 2, 98), clamp(t.y + d[1] * (e.shiftKey ? 5 : 1), 2, 98)); }
    if ((e.key === "Delete" || e.key === "Backspace") && isMaster) { e.preventDefault(); onRemove(t.id); }
  };
  const cropMove = (e: React.PointerEvent) => {
    const side = cropRef.current;
    if (!side) return;
    const r = layer.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * 100, py = ((e.clientY - r.top) / r.height) * 100;
    const c = { ...CR };
    if (side === "l") c.l = clamp(px, 0, 90 - c.r); if (side === "r") c.r = clamp(100 - px, 0, 90 - c.l);
    if (side === "t") c.t = clamp(py, 0, 90 - c.b); if (side === "b") c.b = clamp(100 - py, 0, 90 - c.t);
    setCropDraft({ l: Math.round(c.l * 10) / 10, t: Math.round(c.t * 10) / 10, r: Math.round(c.r * 10) / 10, b: Math.round(c.b * 10) / 10 });
  };
  const handle = (side: keyof Crop) => {
    const horiz = side === "l" || side === "r";
    const p: React.CSSProperties = side === "l" ? { left: CR.l + "%", top: (CR.t + (100 - CR.b)) / 2 + "%" } : side === "r" ? { left: 100 - CR.r + "%", top: (CR.t + (100 - CR.b)) / 2 + "%" } : side === "t" ? { top: CR.t + "%", left: (CR.l + (100 - CR.r)) / 2 + "%" } : { top: 100 - CR.b + "%", left: (CR.l + (100 - CR.r)) / 2 + "%" };
    return (
      <button key={side} type="button" aria-label={"Borda " + ({ l: "esquerda", r: "direita", t: "superior", b: "inferior" }[side]) + " do recorte"}
        onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); cropRef.current = side; }} onPointerMove={cropMove}
        onPointerUp={() => { cropRef.current = null; if (cropDraft) onCrop?.(cropDraft); }} onPointerCancel={() => { cropRef.current = null; }}
        onKeyDown={(e) => { const d = horiz ? (e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0) : e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0; if (!d) return; e.preventDefault(); const c = { ...CR }; const sign = side === "l" || side === "t" ? d : -d; c[side] = clamp(c[side] + sign, 0, 90 - c[side === "l" ? "r" : side === "r" ? "l" : side === "t" ? "b" : "t"]); setCropDraft(c); onCrop?.(c); }}
        style={{ position: "absolute", zIndex: 13, ...p, transform: "translate(-50%, -50%)", width: horiz ? 14 : 44, height: horiz ? 44 : 14, borderRadius: 7, border: "2px solid var(--color-bg)", background: "var(--color-gold)", cursor: horiz ? "ew-resize" : "ns-resize", touchAction: "none", padding: 0 }} />
    );
  };

  return (
    <div ref={view} className="map-view" style={{ flex: 1, minHeight: 340, position: "relative", overflow: "hidden", borderRadius: 16, border, boxShadow: glow, background: "#050505", containerType: "size", userSelect: "none", touchAction: "none" }}
      onPointerDown={(e) => { if (e.target === e.currentTarget) { onSelect(null); onBackground?.(); } }}>
      <div ref={layer} data-scene=""
        onDragOver={(e) => { if (isMaster && onDrop && !fogMode && !cropping) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; setMapDrop(true); } }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setMapDrop(false); }}
        onDrop={dropOnMap}
        onDoubleClick={(e) => { if (!onPing || !map || cropping || (e.target !== e.currentTarget && !(e.target as HTMLElement).dataset.bg)) return; const r = e.currentTarget.getBoundingClientRect(); onPing(clamp(((e.clientX - r.left) / r.width) * 100, 0, 100), clamp(((e.clientY - r.top) / r.height) * 100, 0, 100)); }}
        onPointerDown={(e) => { if (e.target !== e.currentTarget && !(e.target as HTMLElement).dataset.bg) return; onSelect(null); ot.setSel([]); onBackground?.(); if (locked) return; e.currentTarget.setPointerCapture(e.pointerId); panRef.current = { x: pan.x, y: pan.y, px: e.clientX, py: e.clientY }; setPanning(true); }}
        onPointerMove={(e) => { const p = panRef.current; if (p) setPan({ x: p.x + e.clientX - p.px, y: p.y + e.clientY - p.py }); }}
        onPointerUp={() => { panRef.current = null; setPanning(false); }} onPointerCancel={() => { panRef.current = null; setPanning(false); }}
        style={{ position: "absolute", left: "50%", top: "50%", containerType: "inline-size", aspectRatio: String(ratio), width: box ? Math.min(box.w, box.h * ratio) * zoom : `calc(min(100cqw, 100cqh * ${ratio}) * ${zoom})`, transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px))`, touchAction: "none", cursor: locked ? "default" : panning ? "grabbing" : "grab", outline: mapDrop ? "2px dashed var(--color-gold)" : undefined, outlineOffset: -3, transition: panning || drag || cropDraft ? undefined : "width 160ms ease" }}>
        <div data-bg="1" aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none", background: map ? undefined : "repeating-linear-gradient(135deg, var(--color-card) 0 12px, var(--color-deep) 12px 24px)", clipPath: cropping ? undefined : `inset(${CR.t}% ${CR.r}% ${CR.b}% ${CR.l}%)`, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--color-muted)", fontSize: 14 }}>{map ? <span style={{ position: "absolute", left: "50%", top: "50%", width: side ? `${100 / ratio}cqw` : "100%", height: side ? "100cqw" : "100%", transform: `translate(-50%, -50%) rotate(${rot}deg)`, background: `url(${map}) center/100% 100% no-repeat` }} /> : "Cena ativa · sem mapa"}</div>
        {grid && map && <div aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none", clipPath: cropping ? undefined : `inset(${CR.t}% ${CR.r}% ${CR.b}% ${CR.l}%)`, backgroundImage: "linear-gradient(to right, rgb(0 0 0 / 0.4) 1px, rgb(255 255 255 / 0.32) 1px, rgb(255 255 255 / 0.32) 2px, transparent 2px), linear-gradient(to bottom, rgb(0 0 0 / 0.4) 1px, rgb(255 255 255 / 0.32) 1px, rgb(255 255 255 / 0.32) 2px, transparent 2px)", backgroundSize: `calc(100cqw / ${grid.n}) calc(100cqw / ${grid.n})` }} />}
        {objs.length > 0 && map && <ObjectArt objs={objs} ratio={ratio} t={isMaster && onObj && !fogMode && !cropping && !ruler ? ot : null} onObj={onObj} pt={objPt} />}
        {fog && (
          <svg aria-hidden="true" viewBox={`0 0 100 ${100 / ratio}`} preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", opacity: isMaster ? 0.6 : 1 }}>
            <mask id="nexus-fog">
              <rect x="0" y="0" width="100" height={100 / ratio} fill="#fff" />
              {fog.map((o, i) => fogEl(o, i))}
              {draftOp && fogEl(draftOp, "draft")}
            </mask>
            <rect x="0" y="0" width="100" height={100 / ratio} fill="#050505" mask="url(#nexus-fog)" />
          </svg>
        )}
        {state.tokens.map((t) => {
          const p = drag?.id === t.id ? drag : t;
          const sel = selected === t.id, mine = t.kind === "pc" && t.userId === meId, mov = canMove(t), turn = turnToken === t.id;
          const free = t.shape === "free" && !!t.img;
          const col = t.kind === "npc" ? EL_COLOR[t.el || ""]?.c || "var(--color-muted)" : mine ? "var(--color-text)" : "var(--color-gold)";
          const u = SIZES[t.size] || 4.5;
          let disc: React.CSSProperties;
          if (free) {
            const f = t.rings.map((r) => `drop-shadow(0 0 2px ${RINGC[r.t]}) drop-shadow(0 0 5px ${RINGC[r.t]})`);
            if (turn) f.push("drop-shadow(0 0 6px var(--color-gold))");
            f.push("drop-shadow(0 6px 6px rgba(0,0,0,.6))");
            disc = { width: u + "cqw", height: u * 2 + "cqw", filter: f.join(" "), background: `url(${t.img}) center bottom/contain no-repeat`, ...(sel ? { outline: "2px dashed var(--color-accent)", outlineOffset: 4, borderRadius: 8 } : {}) };
          } else {
            const sh: string[] = [];
            t.rings.forEach((r, i) => { sh.push(`0 0 0 ${2 + i * 6}px var(--color-bg)`, `0 0 0 ${5 + i * 6}px ${RINGC[r.t]}`); });
            if (turn) sh.push(`0 0 14px ${4 + t.rings.length * 6}px rgb(var(--gold-rgb) / .75)`);
            sh.push("0 6px 14px rgba(0,0,0,.55)");
            disc = { width: u + "cqw", height: u + "cqw", boxSizing: "border-box", borderRadius: t.shape === "square" ? "18%" : "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: `max(11px, ${(u * 0.32).toFixed(2)}cqw)`, fontWeight: 700, color: t.kind === "npc" ? col : "var(--color-bg)",
              background: t.img ? `var(--color-card) url(${t.img}) center ${t.cut ? "8%" : "20%"}/cover no-repeat` : t.kind === "npc" ? `radial-gradient(circle, ${col}33, transparent 70%) var(--color-card)` : col,
              border: "2px solid " + col, boxShadow: sh.join(","), ...(sel ? { outline: "2px dashed var(--color-accent)", outlineOffset: 6 + t.rings.length * 6 } : {}) };
          }
          return (
            <Fragment key={t.id}>
            {sel && onEdit && drag?.id !== t.id && (
              <button type="button" aria-label={"Editar " + t.name} title="Editar token: dano, cura, efeitos, dados" onPointerDown={(e) => e.stopPropagation()} onClick={() => onEdit(t.id)}
                style={{ position: "absolute", left: `calc(${p.x}% + ${u / 2}cqw)`, top: `calc(${p.y}% - ${(free ? u : u / 2)}cqw - 12px)`, transform: "translate(-30%, -70%)", zIndex: 9, width: 30, height: 30, borderRadius: "50%", border: "2px solid var(--color-bg)", background: "var(--color-gold)", color: "#0D0D0B", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 4px 10px rgba(0,0,0,.6)" }}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>
              </button>
            )}
            <button type="button" ref={(el) => { if (el) tokenEls.current.set(t.id, el); else tokenEls.current.delete(t.id); }} aria-label={t.name + (mov ? " — arraste para mover" : "")} aria-pressed={sel} onKeyDown={(e) => tokenKey(e, t)}
              onPointerDown={(e) => { e.stopPropagation(); onSelect(t.id); if (!mov) return; e.currentTarget.setPointerCapture(e.pointerId); const q = raw(e); dragRef.current = { id: t.id, moved: false, sx: e.clientX, sy: e.clientY, dx: t.x - q.x, dy: t.y - q.y, buf: [] }; }}
              onPointerMove={(e) => {
                const d = dragRef.current; if (!d || d.id !== t.id) return;
                if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < DRAG_START) return;
                const q = pos(e, d), first = !d.moved; d.moved = true; livePos.current = q;
                if (first) setDrag({ id: t.id, ...q });
                else {
                  glides.current.set(t.id, { x: q.x, y: q.y, tx: q.x, ty: q.y, tau: GLIDE_FOLLOW, at: performance.now() });
                  e.currentTarget.style.left = q.x + "%"; e.currentTarget.style.top = q.y + "%";
                }
                sample(d, q);
              }}
              onPointerUp={(e) => { const d = dragRef.current; dragRef.current = null; livePos.current = null; if (d?.moved) { const q = pos(e, d); sample(d, q); flushDrag(d, true); onMove(t.id, q.x, q.y); setDrag({ id: t.id, ...q, dropped: true }); } else setDrag((c) => (c?.id === t.id ? null : c)); }}
              onPointerCancel={() => { const d = dragRef.current; if (d) flushDrag(d, true); dragRef.current = null; livePos.current = null; setDrag(null); }}
              style={{ position: "absolute", left: p.x + "%", top: p.y + "%", transform: "translate(-50%, -50%)", display: "flex", flexDirection: "column", alignItems: "center", gap: 4, padding: 0, border: 0, background: "none", touchAction: "none", userSelect: "none", fontFamily: FONT, zIndex: sel ? 8 : mine ? 5 : 4, cursor: mov ? (drag?.id === t.id && !drag.dropped ? "grabbing" : "grab") : "pointer" }}>
              <span className={mine ? "me-pulse" : undefined} style={disc}>
                {!t.img && (t.kind === "npc" && t.el && EL_COLOR[t.el] ? <ElementIcon el={t.el} size={0} style={{ width: "58%", height: "58%" }} /> : initials(t.name))}
              </span>
              {mine && <span aria-hidden="true" style={{ position: "absolute", top: -26, left: "50%", transform: "translateX(-50%)", padding: "2px 8px", borderRadius: 6, background: "var(--color-gold)", color: "#0D0D0B", font: `700 11px ${FONT}`, letterSpacing: ".08em", whiteSpace: "nowrap", boxShadow: "0 4px 10px rgba(0,0,0,.5)" }}>VOCÊ ▾</span>}
              <span style={{ fontSize: 12, lineHeight: 1.2, padding: "2px 8px", borderRadius: 99, whiteSpace: "nowrap", ...(mine ? { color: "#0D0D0B", background: "var(--color-gold)", fontWeight: 700, border: "1px solid var(--color-gold)" } : { color: "var(--color-text)", background: "rgb(var(--bg-rgb) / .85)", border: "1px solid " + (sel ? "var(--color-accent)" : "var(--color-line)") }) }}>{mine ? "Você" : t.name}{isMaster && t.kind === "npc" && t.pvMax ? ` · ${t.pv}/${t.pvMax}` : ""}</span>
              {t.rings.length > 0 && <span style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 3, maxWidth: 140 }}>{t.rings.map((r, i) => <span key={i} style={{ fontSize: 10, padding: "1px 6px", borderRadius: 99, color: "#0D0D0B", background: RINGC[r.t] }}>{r.l}</span>)}</span>}
            </button>
            </Fragment>
          );
        })}
        {pingOn && (
          <span role="status" style={{ position: "absolute", left: pingOn.x + "%", top: pingOn.y + "%", zIndex: 14, pointerEvents: "none", transform: "translate(-50%, -50%)", display: "flex", flexDirection: "column", alignItems: "center" }}>
            <span aria-hidden="true" key={pingOn.n} style={{ position: "absolute", width: 44, height: 44, top: -22, borderRadius: "50%", border: "3px solid var(--color-gold)", boxShadow: "0 0 0 2px rgb(0 0 0 / 0.6)", animation: "mapPing 1s ease-out infinite" }} />
            <span aria-hidden="true" style={{ width: 10, height: 10, marginTop: -5, borderRadius: "50%", background: "var(--color-gold)", boxShadow: "0 0 0 2px rgb(0 0 0 / 0.7)" }} />
            <span style={{ marginTop: 22, padding: "2px 8px", borderRadius: 99, background: "rgb(var(--bg-rgb) / 0.9)", border: "1px solid var(--color-gold)", color: "var(--color-title)", font: `600 12px ${FONT}`, whiteSpace: "nowrap" }}>{pingOn.by}</span>
          </span>
        )}
        {isMaster && onObj && ot.mode && !fogMode && !cropping && <ObjectOverlay t={ot} objs={objs} ratio={ratio} pt={objPt} onObj={onObj} />}
        {ruler && !fogMode && !cropping && !ot.mode && (
          <div aria-label="Arraste para medir a distância" style={{ position: "absolute", inset: 0, zIndex: 12, cursor: "crosshair", touchAction: "none" }}
            onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); const q = fogPt(e); setRule({ x0: q.x, y0: q.y, x1: q.x, y1: q.y }); }}
            onPointerMove={(e) => { if (!rule) return; const q = fogPt(e); setRule({ ...rule, x1: q.x, y1: q.y }); }}
            onPointerUp={() => setRule(null)} onPointerCancel={() => setRule(null)} onLostPointerCapture={() => setRule(null)}>
            {rule && dist && (
              <>
                <svg aria-hidden="true" viewBox={`0 0 100 ${100 / ratio}`} preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", overflow: "visible" }}>
                  <line x1={rule.x0} y1={rule.y0 / ratio} x2={rule.x1} y2={rule.y1 / ratio} stroke="#000" strokeWidth={5} strokeLinecap="round" vectorEffect="non-scaling-stroke" opacity={0.6} />
                  <line x1={rule.x0} y1={rule.y0 / ratio} x2={rule.x1} y2={rule.y1 / ratio} stroke="#E9C25A" strokeWidth={2.5} strokeLinecap="round" strokeDasharray="8 5" vectorEffect="non-scaling-stroke" />
                </svg>
                {[[rule.x0, rule.y0], [rule.x1, rule.y1]].map(([x, y], i) => <span key={i} aria-hidden="true" style={{ position: "absolute", left: x + "%", top: y + "%", width: 10, height: 10, transform: "translate(-50%, -50%)", borderRadius: "50%", background: "#E9C25A", boxShadow: "0 0 0 2px rgb(0 0 0 / 0.7)", pointerEvents: "none" }} />)}
                <span role="status" style={{ position: "absolute", left: (rule.x0 + rule.x1) / 2 + "%", top: (rule.y0 + rule.y1) / 2 + "%", transform: "translate(-50%, -150%)", padding: "3px 10px", borderRadius: 99, background: "rgb(var(--bg-rgb) / 0.92)", border: "1px solid var(--color-gold)", color: "var(--color-title)", font: `600 13px ${FONT}`, whiteSpace: "nowrap", pointerEvents: "none" }}>{num(dist.m)} m · {num(dist.q)} q</span>
              </>
            )}
          </div>
        )}
        {fogMode && onFog && (
          <div aria-label={fogMode === "reveal" ? "Passe o pincel para revelar" : "Passe o pincel para cobrir"} style={{ position: "absolute", inset: 0, zIndex: 12, cursor: "none", touchAction: "none" }}
            onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); const q = fogPt(e); setBrushAt(q); setFogDraft([Math.round(q.x * 10) / 10, Math.round(q.y * 10) / 10]); }}
            onPointerMove={(e) => {
              const q = fogPt(e); setBrushAt(q);
              if (!fogDraft) return;
              const p = fogDraft, far = Math.hypot(q.x - p[p.length - 2], (q.y - p[p.length - 1]) / ratio) >= Math.max(0.5, fogSize / 3);
              if (far && p.length < 240) setFogDraft([...p, Math.round(q.x * 10) / 10, Math.round(q.y * 10) / 10]);
            }}
            onPointerLeave={() => { if (!fogDraft) setBrushAt(null); }}
            onPointerCancel={() => setBrushAt(null)}>
            {brushAt && <span aria-hidden="true" style={{ position: "absolute", left: brushAt.x + "%", top: brushAt.y + "%", width: fogSize * 2 + "%", aspectRatio: "1", transform: "translate(-50%, -50%)", borderRadius: "50%", pointerEvents: "none", border: "2px solid " + (fogMode === "hide" ? "#E06A4E" : "#E9C25A"), boxShadow: "0 0 0 1px rgb(0 0 0 / 0.7)" }} />}
          </div>
        )}
        {cropping && <><div style={{ position: "absolute", zIndex: 12, pointerEvents: "none", top: CR.t + "%", right: CR.r + "%", bottom: CR.b + "%", left: CR.l + "%", border: "2px dashed var(--color-accent)", boxShadow: "0 0 0 9999px rgba(0,0,0,.6)" }} />{(["t", "r", "b", "l"] as const).map(handle)}</>}
      </div>
      <div className="map-tools" style={{ position: "absolute", right: 12, bottom: 12, zIndex: 16, display: "flex", flexWrap: "wrap", justifyContent: "flex-end", maxWidth: "calc(100% - 24px)", boxSizing: "border-box", alignItems: "center", gap: 4, padding: 4, borderRadius: 10, background: "rgb(var(--card-rgb) / 0.92)", border: "1px solid var(--color-line)", fontFamily: FONT }}>
        <button type="button" aria-pressed={locked} aria-label={locked ? "Destravar o mapa" : "Travar o mapa"} title={locked ? "Mapa travado: não arrasta nem dá zoom com a roda. Clique para destravar." : "Travar o mapa para ele não se mexer enquanto você move os tokens"} onClick={toggleLock} style={{ ...ZB, display: "flex", alignItems: "center", justifyContent: "center", ...(locked ? { background: "var(--color-gold)", color: "#0D0D0B", border: 0 } : {}) }}><Icon d={I.lock} size={16} /></button>
        <button type="button" aria-label="Diminuir zoom" onClick={() => setZoom((z) => clamp(z - 0.25, 0.5, 2.5))} style={ZB}>−</button>
        <span aria-live="polite" style={{ minWidth: 48, textAlign: "center", fontSize: 13 }}>{Math.round(zoom * 100)}%</span>
        <button type="button" aria-label="Aumentar zoom" onClick={() => setZoom((z) => clamp(z + 0.25, 0.5, 2.5))} style={ZB}>+</button>
        <button type="button" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }} style={{ ...ZB, width: "auto", padding: "0 10px", fontSize: 13 }}>Ajustar</button>
        {map && !fogMode && !cropping && <button type="button" aria-pressed={ruler} title="Régua: arraste no mapa para medir em metros e quadrados (1 quadrado = 1,5 m)" onClick={() => { setRuler(!ruler); setRule(null); onSelect(null); }} style={{ ...ZB, width: "auto", padding: "0 10px", fontSize: 13, ...(ruler ? { background: "var(--color-gold)", color: "#0D0D0B", border: 0 } : {}) }}>Régua</button>}
        {isMaster && onGrid && map && !fogMode && !cropping && (
          <>
            <button type="button" aria-pressed={!!grid} title="Grade: quadrados de 1,5 m por cima do mapa, para todos" onClick={() => onGrid(grid ? null : { n: GRID_DEFAULT, k: ratio })} style={{ ...ZB, width: "auto", padding: "0 10px", fontSize: 13, ...(grid ? { border: "1px solid var(--color-accent)" } : {}) }}>Grade</button>
            {grid && (
              <span role="group" aria-label="Quadrados na largura do mapa" style={{ display: "flex", alignItems: "center", gap: 2 }}>
                <button type="button" aria-label="Quadrados maiores" title="Quadrados maiores" disabled={grid.n <= GRID_MIN} onClick={() => onGrid({ n: Math.round(grid.n) - 1, k: ratio })} style={ZB}>−</button>
                <span title="Quadrados na largura do mapa" style={{ minWidth: 26, textAlign: "center", fontSize: 13, color: "var(--color-text)" }}>{Math.round(grid.n)}</span>
                <button type="button" aria-label="Quadrados menores" title="Quadrados menores" disabled={grid.n >= GRID_MAX} onClick={() => onGrid({ n: Math.round(grid.n) + 1, k: ratio })} style={ZB}>+</button>
              </span>
            )}
          </>
        )}
        {isMaster && onObj && map && !fogMode && !cropping && <ObjectButton t={ot} count={objs.length} ratio={ratio} onObj={onObj} style={{ ...ZB, width: "auto", padding: "0 10px", fontSize: 13 }} />}
        {isMaster && onObj && map && !fogMode && !cropping && objs.length > 0 && <button type="button" aria-pressed={ot.mode === "pick"} title="Selecionar vários objetos arrastando no mapa, para mostrar, ocultar ou apagar de uma vez" onClick={() => { ot.setMode(ot.mode === "pick" ? null : "pick"); ot.setSel([]); setRuler(false); onSelect(null); }} style={{ ...ZB, width: "auto", padding: "0 10px", fontSize: 13, ...(ot.mode === "pick" ? { background: "var(--color-gold)", color: "#0D0D0B", border: 0 } : {}) }}>Selecionar</button>}
        {isMaster && onFog && map && !cropping && (
          <button type="button" aria-pressed={!!fogMode} title="Névoa: os jogadores só veem as áreas que você revelar" onClick={() => { if (fogMode) { setFogMode(null); return; } if (!fog) onFog({ on: true }); setFogMode("reveal"); onSelect(null); }} style={{ ...ZB, width: "auto", padding: "0 10px", fontSize: 13, ...(fogMode ? { background: "var(--color-gold)", color: "#0D0D0B", border: 0 } : fog ? { border: "1px solid var(--color-accent)" } : {}) }}>{fogMode ? "Concluir névoa" : fog ? "Névoa · editar" : "Névoa"}</button>
        )}
        {isMaster && onRotate && map && !fogMode && !cropping && <button type="button" title="Gira o mapa 90°; tokens, névoa e recorte giram junto" onClick={onRotate} style={{ ...ZB, width: "auto", padding: "0 10px", fontSize: 13 }}>Girar</button>}
        {isMaster && onCrop && map && !fogMode && (
          <>
            <button type="button" aria-pressed={cropping} onClick={() => { setCropping(!cropping); onSelect(null); }} style={{ ...ZB, width: "auto", padding: "0 10px", fontSize: 13, ...(cropping ? { background: "var(--color-gold)", color: "#0D0D0B", border: 0 } : {}) }}>{cropping ? "Concluir recorte" : "Recortar"}</button>
            {(cropping || cropped) && <button type="button" onClick={() => { setCropDraft(null); onCrop(null); }} style={{ ...ZB, width: "auto", padding: "0 10px", fontSize: 13 }}>Redefinir</button>}
          </>
        )}
      </div>
      {isMaster && onObj && map && !fogMode && !cropping && <ObjectModeBar t={ot} objs={objs} onObj={onObj} />}
      {fogMode && onFog && (
        <div role="toolbar" aria-label="Névoa" style={{ position: "absolute", left: "50%", bottom: 58, transform: "translateX(-50%)", zIndex: 16, display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: 4, padding: 4, maxWidth: "calc(100% - 24px)", borderRadius: 10, background: "rgb(var(--card-rgb) / 0.96)", border: "1px solid var(--color-accent)", fontFamily: FONT }}>
          <span style={{ fontSize: 12, color: "var(--color-muted)", padding: "0 8px" }}>Passe o pincel para</span>
          {([["reveal", "Revelar"], ["hide", "Cobrir"]] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={fogMode === k} onClick={() => setFogMode(k)} style={{ ...ZB, width: "auto", padding: "0 12px", fontSize: 13, ...(fogMode === k ? { background: "var(--color-gold)", color: "#0D0D0B", border: 0 } : {}) }}>{l}</button>)}
          <span aria-hidden="true" style={{ width: 1, height: 22, background: "var(--color-line)", margin: "0 2px" }} />
          <label style={{ display: "flex", alignItems: "center", gap: 6, padding: "0 6px", fontSize: 12, color: "var(--color-muted)" }}>Tamanho
            <input type="range" min={1} max={12} step={0.5} value={fogSize} onChange={(e) => setFogSize(Number(e.target.value))} style={{ width: 96, accentColor: "var(--color-gold)" }} />
          </label>
          <span role="group" aria-label="Força do pincel" style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <span style={{ fontSize: 12, color: "var(--color-muted)", padding: "0 2px 0 6px" }}>Força</span>
            {[0.25, 0.5, 0.75, 1].map((f) => <button key={f} type="button" aria-pressed={fogForce === f} title={f === 1 ? (fogMode === "hide" ? "Cobre por completo" : "Revela por completo") : "Deixa a área em penumbra"} onClick={() => setFogForce(f)} style={{ ...ZB, width: "auto", padding: "0 8px", fontSize: 12, ...(fogForce === f ? { background: "rgb(var(--gold-rgb) / 0.22)", border: "1px solid var(--color-gold)", color: "var(--color-title)" } : {}) }}>{f * 100}%</button>)}
          </span>
          <span aria-hidden="true" style={{ width: 1, height: 22, background: "var(--color-line)", margin: "0 2px" }} />
          <button type="button" disabled={!fog?.length} onClick={() => onFog({ undo: true })} style={{ ...ZB, width: "auto", padding: "0 12px", fontSize: 13, opacity: fog?.length ? 1 : 0.5 }}>Desfazer</button>
          <button type="button" onClick={() => onFog({ clear: true })} style={{ ...ZB, width: "auto", padding: "0 12px", fontSize: 13 }}>Cobrir tudo</button>
          <button type="button" onClick={() => onFog({ all: true })} style={{ ...ZB, width: "auto", padding: "0 12px", fontSize: 13 }}>Revelar tudo</button>
          <button type="button" onClick={() => { onFog({ on: false }); setFogMode(null); }} style={{ ...ZB, width: "auto", padding: "0 12px", fontSize: 13, border: "1px solid #E06A4E", color: "#E06A4E" }}>Tirar névoa</button>
        </div>
      )}
      {children}
    </div>
  );
}
