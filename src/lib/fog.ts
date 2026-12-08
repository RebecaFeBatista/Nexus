/** Névoa do mapa: lista de operações em % do mapa. Módulo puro (servidor, cliente e testes). */

/**
 * Sem `s` é retângulo; "c" = elipse inscrita na caixa; "p" = polígono em `pts` (x0,y0,x1,y1…);
 * "b" = passada de pincel: `pts` é o traço, `r` o raio em % da largura, `k` a proporção largura/altura do mapa.
 * Revelação da área: `a` (0 = coberto, 1 = revelado); nas formas antigas, `hide` = 0 e sem `hide` = 1.
 * `x, y, w, h` é sempre a caixa que contém a operação.
 */
export type FogOp = { x: number; y: number; w: number; h: number; hide?: boolean; s?: "c" | "p" | "b"; pts?: number[]; r?: number; k?: number; a?: number };

export const FOG_MAX = 300;
const PTS_MAX = 240;

export const levelOf = (o: FogOp) => (typeof o.a === "number" ? o.a : o.hide ? 0 : 1);

const num = (v: unknown, lo: number, hi: number, d = lo) => { const n = Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
const r1 = (v: unknown, lo: number, hi: number) => Math.round(num(v, lo, hi) * 10) / 10;

function points(raw: unknown): number[] | null {
  if (!Array.isArray(raw) || raw.some((n) => typeof n !== "number" || !Number.isFinite(n))) return null;
  const pts = raw.slice(0, PTS_MAX).map((n) => r1(n, 0, 100));
  if (pts.length % 2) pts.pop();
  return pts;
}
const box = (pts: number[], px = 0, py = 0) => {
  let x0 = 100, y0 = 100, x1 = 0, y1 = 0;
  for (let i = 0; i < pts.length; i += 2) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); y0 = Math.min(y0, pts[i + 1]); y1 = Math.max(y1, pts[i + 1]); }
  return { x: r1(x0 - px, -100, 200), y: r1(y0 - py, -100, 200), w: r1(x1 - x0 + 2 * px, 0, 300), h: r1(y1 - y0 + 2 * py, 0, 300) };
};
const brush = (pts: number[], r: number, k: number, a: number): FogOp => ({ ...box(pts, r, r * k), s: "b", pts, r, k, a });

/** Valida o que veio do cliente. Devolve null se não der uma operação aproveitável. */
export function cleanOp(raw: unknown): FogOp | null {
  if (!raw || typeof raw !== "object") return null;
  const f = raw as Record<string, unknown>;
  let o: FogOp;
  if (f.s === "b") {
    const pts = points(f.pts);
    if (!pts || pts.length < 2) return null;
    o = brush(pts, r1(f.r, 0.5, 15), Math.round(num(f.k, 0.2, 5, 1) * 1000) / 1000, Math.round(num(f.a, 0, 1, 1) * 4) / 4);
  } else if (f.s === "p") {
    const pts = points(f.pts);
    if (!pts || pts.length < 6) return null;
    o = { ...box(pts), s: "p", pts };
  } else {
    if (![f.x, f.y, f.w, f.h].every((n) => typeof n === "number" && Number.isFinite(n))) return null;
    o = { x: r1(f.x, -100, 100), y: r1(f.y, -100, 100), w: r1(f.w, 0, 300), h: r1(f.h, 0, 300), ...(f.s === "c" ? { s: "c" as const } : {}) };
  }
  if (f.s !== "b" && f.hide) o.hide = true;
  return o.w >= 0.5 && o.h >= 0.5 ? o : null;
}

function inside(o: FogOp, x: number, y: number) {
  if (x < o.x || x > o.x + o.w || y < o.y || y > o.y + o.h) return false;
  if (o.s === "c") { const rx = o.w / 2, ry = o.h / 2; return rx > 0 && ry > 0 && ((x - o.x - rx) / rx) ** 2 + ((y - o.y - ry) / ry) ** 2 <= 1; }
  if (o.s === "p" && o.pts) {
    let hit = false; const p = o.pts;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > y) !== (p[j + 1] > y) && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) hit = !hit;
    return hit;
  }
  if (o.s === "b" && o.pts) {
    // mede em unidades da largura: y em % da altura vale y / k
    const k = o.k || 1, r2 = (o.r || 0) ** 2, p = o.pts, py = y / k;
    for (let i = 0; i < p.length; i += 2) {
      const ax = p[i], ay = p[i + 1] / k, j = Math.min(i + 2, p.length - 2), bx = p[j], by = p[j + 1] / k;
      const dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy, t = len ? Math.max(0, Math.min(1, ((x - ax) * dx + (py - ay) * dy) / len)) : 0;
      if ((x - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2 <= r2) return true;
    }
    return false;
  }
  return true;
}

/** Revelação no ponto (0 a 1). Vale a última operação que o contém; sem nenhuma, está coberto. Sem névoa, tudo aparece. */
export function levelAt(ops: FogOp[] | undefined, x: number, y: number): number {
  if (!ops) return 1;
  for (let i = ops.length - 1; i >= 0; i--) if (inside(ops[i], x, y)) return levelOf(ops[i]);
  return 0;
}

/** Os jogadores veem um token neste ponto? Só onde a área está mais revelada que coberta. */
export const fogShows = (ops: FogOp[] | undefined, x: number, y: number) => levelAt(ops, x, y) > 0.5;

/** Gira 90° no sentido horário, junto com o mapa: (x, y) → (100 − y, x). */
export function rotateOp(o: FogOp): FogOp {
  const pts = o.pts?.map((_, i, p) => (i % 2 === 0 ? Math.round((100 - p[i + 1]) * 10) / 10 : p[i - 1]));
  if (o.s === "b" && pts) { const k = o.k || 1; return brush(pts, Math.round((o.r || 0) * k * 10) / 10, Math.round((1 / k) * 1000) / 1000, levelOf(o)); }
  return { ...o, x: Math.round((100 - o.y - o.h) * 10) / 10, y: o.x, w: o.h, h: o.w, ...(pts ? { pts } : {}) };
}
