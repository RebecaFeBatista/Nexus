/** Grade do mapa e régua. Módulo puro (servidor, cliente e testes). */

/** `n` = quadrados que cabem na largura do mapa; `k` = proporção largura/altura do mapa quando a grade foi definida. */
export type Grid = { n: number; k: number };
export const GRID_DEFAULT = 20;
export const GRID_MIN = 5, GRID_MAX = 60;
/** Um quadrado vale 1,5 m (regra do sistema). */
export const SQUARE_M = 1.5;

const lim = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function cleanGrid(raw: unknown): Grid | null {
  if (!raw || typeof raw !== "object") return null;
  const { n, k } = raw as Record<string, unknown>;
  if (typeof n !== "number" || typeof k !== "number" || !Number.isFinite(n) || !Number.isFinite(k)) return null;
  return { n: lim(Math.round(n), GRID_MIN, GRID_MAX), k: Math.round(lim(k, 0.2, 5) * 1000) / 1000 };
}

/** Mapa girado 90°: a largura vira a antiga altura, então cabem n / k quadrados e o quadrado segue do mesmo tamanho. */
export const rotateGrid = (g: Grid): Grid => ({ n: Math.round((g.n / g.k) * 100) / 100, k: Math.round((1 / g.k) * 1000) / 1000 });

/** Distância entre dois pontos (em % do mapa): quadrados (de meio em meio) e metros. */
export function measure(ax: number, ay: number, bx: number, by: number, n: number, k: number): { q: number; m: number } {
  const dx = ((bx - ax) / 100) * n, dy = ((by - ay) / 100) * (n / k);
  const q = Math.round(Math.hypot(dx, dy) * 2) / 2;
  return { q, m: q * SQUARE_M };
}
