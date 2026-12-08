/** Contas do escudo do mestre (sem dependências, para testar com node:test). */

/** "12" define o valor; "+3" e "-7" ajustam o atual. Devolve null se o texto não for um inteiro. */
export function applyInput(text: string, cur: number, max: number): number | null {
  const t = text.trim();
  if (!/^[+-]?\d+$/.test(t)) return null;
  const n = Number(t), next = t[0] === "+" || t[0] === "-" ? cur + n : n;
  return Math.max(0, Math.min(Math.max(0, max), next));
}

/** Preenchimento da barra (0 a 100) e se está no vermelho (até 25% do máximo). */
export function barState(cur: number, max: number): { pct: number; low: boolean } {
  if (max <= 0) return { pct: 0, low: false };
  return { pct: Math.max(0, Math.min(100, Math.round((cur / max) * 100))), low: cur <= max * 0.25 };
}
