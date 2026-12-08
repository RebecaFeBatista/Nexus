/** Objetos do mestre sobre o mapa: imagens, notas e desenhos. Módulo puro (servidor, cliente e testes). */

/** `show` = os jogadores veem. `x, y` = centro em % do mapa. */
type Base = { id: string; show: boolean };
/** Imagem: `w` = largura em % da largura do mapa, `ar` = proporção da imagem, `k` = proporção do mapa, `rot` = giro (acompanha o mapa). */
export type ImgObj = Base & { t: "i"; src: string; x: number; y: number; w: number; ar: number; k: number; rot: number };
export type NoteObj = Base & { t: "n"; x: number; y: number; text: string; c: string };
/** Traço livre: `w` = espessura em % da largura do mapa. */
export type DrawObj = Base & { t: "d"; pts: number[]; c: string; w: number; k: number };
export type MapObj = ImgObj | NoteObj | DrawObj;

export const COLORS = ["#E9C25A", "#E2543F", "#4CAF6A", "#3F7FC4", "#FFFFFF", "#111111"];
export const OBJ_MAX = 120;
export const IMG_MIN = 2, IMG_MAX = 150;

const lim = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const fin = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const r1 = (v: number) => Math.round(v * 10) / 10;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const pos = (v: number) => r1(lim(v, 0, 100));
const color = (v: unknown) => (COLORS.includes(v as string) ? (v as string) : COLORS[0]);
const prop = (v: unknown) => r3(lim(fin(v) ? v : 1, 0.2, 5));

function clean(raw: unknown, id: string): MapObj | null {
  if (!raw || typeof raw !== "object") return null;
  const f = raw as Record<string, unknown>;
  if (f.t === "i") {
    if (typeof f.src !== "string" || !/^\/api\/files\/\d{1,16}$/.test(f.src) || !fin(f.x) || !fin(f.y) || !fin(f.w)) return null;
    return { id, show: false, t: "i", src: f.src, x: pos(f.x), y: pos(f.y), w: r1(lim(f.w, IMG_MIN, IMG_MAX)), ar: r3(lim(fin(f.ar) ? f.ar : 1, 0.1, 10)), k: prop(f.k), rot: 0 };
  }
  if (f.t === "n") {
    const text = typeof f.text === "string" ? f.text.trim().slice(0, 80) : "";
    if (!text || !fin(f.x) || !fin(f.y)) return null;
    return { id, show: false, t: "n", x: pos(f.x), y: pos(f.y), text, c: color(f.c) };
  }
  if (f.t === "d") {
    if (!Array.isArray(f.pts) || !f.pts.every(fin)) return null;
    const pts = (f.pts as number[]).slice(0, 240).map(pos);
    if (pts.length % 2) pts.pop();
    if (pts.length < 2) return null;
    return { id, show: false, t: "d", pts, c: color(f.c), w: Math.round(lim(fin(f.w) ? f.w : 0.6, 0.2, 5) * 100) / 100, k: prop(f.k) };
  }
  return null;
}

/** Aplica uma operação do mestre. Se ela for inválida, devolve a mesma lista (sem mudar nada). */
export function applyObjOp(objs: MapObj[], op: unknown, newId: () => string): MapObj[] {
  if (!op || typeof op !== "object") return objs;
  const o = op as Record<string, unknown>;
  if (o.op === "add") {
    if (objs.length >= OBJ_MAX) return objs;
    const it = clean(o.obj, newId());
    return it ? [...objs, it] : objs;
  }
  // vários de uma vez (seleção): mostrar/ocultar ou apagar
  if (Array.isArray(o.ids)) {
    const ids = new Set(o.ids.filter((x): x is string => typeof x === "string").slice(0, OBJ_MAX));
    if (o.op === "del") return objs.some((x) => ids.has(x.id)) ? objs.filter((x) => !ids.has(x.id)) : objs;
    if (o.op === "show" && typeof o.show === "boolean") return objs.some((x) => ids.has(x.id) && x.show !== o.show) ? objs.map((x) => (ids.has(x.id) ? { ...x, show: o.show as boolean } : x)) : objs;
    return objs;
  }
  const i = objs.findIndex((x) => x.id === o.id);
  if (i < 0) return objs;
  const cur = objs[i], put = (next: MapObj) => objs.map((x, j) => (j === i ? next : x));
  switch (o.op) {
    case "del": return objs.filter((_, j) => j !== i);
    case "show": return typeof o.show === "boolean" ? put({ ...cur, show: o.show }) : objs;
    case "move": return cur.t !== "d" && fin(o.x) && fin(o.y) ? put({ ...cur, x: pos(o.x), y: pos(o.y) }) : objs;
    case "size": return cur.t === "i" && fin(o.w) ? put({ ...cur, w: r1(lim(o.w, IMG_MIN, IMG_MAX)) }) : objs;
    default: return objs;
  }
}

/** O mestre recebe tudo; o jogador, só o que está visível. */
export function objectsFor(objs: MapObj[] | undefined, isMaster: boolean): MapObj[] {
  if (!objs) return [];
  return isMaster ? objs : objs.filter((o) => o.show);
}

/** Gira 90° no sentido horário, junto com o mapa: (x, y) → (100 − y, x). Tamanhos seguem iguais na tela. */
export function rotateObj(o: MapObj): MapObj {
  if (o.t === "d") return { ...o, pts: o.pts.map((_, i, p) => (i % 2 === 0 ? r1(100 - p[i + 1]) : p[i - 1])), w: Math.round(o.w * o.k * 100) / 100, k: r3(1 / o.k) };
  const at = { x: r1(100 - o.y), y: o.x };
  return o.t === "n" ? { ...o, ...at } : { ...o, ...at, rot: (o.rot + 90) % 360, w: r1(o.w * o.k), k: r3(1 / o.k) };
}

/** O clique (x, y) caiu sobre o traço? `k` = proporção atual do mapa. */
export function hitStroke(o: DrawObj, x: number, y: number, k: number): boolean {
  const tol = Math.max(1.5, o.w), p = o.pts, py = y / k;
  for (let i = 0; i < p.length; i += 2) {
    const ax = p[i], ay = p[i + 1] / k, j = Math.min(i + 2, p.length - 2), bx = p[j], by = p[j + 1] / k;
    const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy, t = len ? lim(((x - ax) * dx + (py - ay) * dy) / len, 0, 1) : 0;
    if (Math.hypot(x - ax - t * dx, py - ay - t * dy) <= tol) return true;
  }
  return false;
}

/** Tamanho que a imagem ocupa na tela, em % da largura (`vw`) e da altura (`vh`) do mapa, já contando o giro. `k` = proporção atual do mapa. */
export function imgBox(o: ImgObj, k: number) { const side = o.rot % 180 !== 0; return { side, vw: side ? o.w / o.ar : o.w, vh: (side ? o.w : o.w / o.ar) * k }; }

/** Objetos tocados por um retângulo de seleção (cantos em % do mapa): imagem que encosta, nota dentro, traço com algum ponto dentro. */
export function objsInRect(objs: MapObj[], ax: number, ay: number, bx: number, by: number, k: number): string[] {
  const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), y0 = Math.min(ay, by), y1 = Math.max(ay, by);
  const inside = (x: number, y: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  return objs.filter((o) => {
    if (o.t === "n") return inside(o.x, o.y);
    if (o.t === "d") return o.pts.some((_, i) => i % 2 === 0 && inside(o.pts[i], o.pts[i + 1]));
    const b = imgBox(o, k);
    return o.x - b.vw / 2 <= x1 && o.x + b.vw / 2 >= x0 && o.y - b.vh / 2 <= y1 && o.y + b.vh / 2 >= y0;
  }).map((o) => o.id);
}
