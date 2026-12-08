// Fichas prontas: agentes já montados que o jogador copia para as próprias fichas e edita à vontade.
import data from "./fichas.json";
import { compute, normalizeSheet, type Sheet } from "../rules";

type Raw = {
  id: string; grupo: string; quote?: string; afinidade?: string | null; portrait?: string | null;
  /** Valores impressos na ficha original (podem diferir do cálculo do livro por causa de poderes). */
  pdf: { pv: number | null; pe: number | null; san: number | null; def: number | null; nex: number };
  sheet: Partial<Sheet>;
};
export type ReadySheet = { id: string; grupo: string; quote: string; afinidade: string | null; name: string; classe: string; trilha: string; origem: string; nex: number; portrait: string | null;
  pv: number; pe: number; san: number; def: number; rituais: number; ataques: string[];
  /** Quanto a ficha exige de quem joga: conta rituais e habilidades para acompanhar, não a força do agente. */
  nivel: (typeof NIVEIS)[number] };
export const NIVEIS = ["Simples", "Média", "Complexa"] as const;
/** Faixas de NEX do filtro: [rótulo, mínimo, máximo]. */
export const FAIXAS: [string, number, number][] = [["Até 20%", 0, 20], ["25 a 50%", 25, 50], ["55 a 75%", 55, 75], ["80% ou mais", 80, 99]];

export const GRUPOS = ["Marcados", "Agentes da Ordem", "Agentes de suporte", "Dragões Metálicos", "Equipe Delta", "Equipe Kelvin", "Equipe Espiãs"];
const RAW = data as unknown as Raw[];

/** A ficha pronta como uma ficha normal do jogador (a Defesa impressa vira bônus em "outros"). */
export function readySheet(id: string, player: string): Sheet | null {
  const r = RAW.find((x) => x.id === id);
  if (!r) return null;
  const s = normalizeSheet({ ...r.sheet, portrait: r.portrait ?? null }, player);
  if (r.pdf.def != null) s.def = { equip: Number(s.def.equip) || 0, outros: r.pdf.def - 10 - s.attrs.AGI - (Number(s.def.equip) || 0) };
  // PV, PE e SAN impressos entram como ajuste sobre o cálculo do livro, para a cópia bater com a ficha original
  s.extra = { pv: 0, pe: 0, san: 0 };
  const base = compute(s).max;
  for (const k of ["pv", "pe", "san"] as const) if (r.pdf[k] != null) s.extra[k] = r.pdf[k]! - base[k];
  s.cur = { ...compute(s).max };
  return s;
}

export const READY: ReadySheet[] = RAW.map((r): ReadySheet => {
  const s = readySheet(r.id, "")!, c = compute(s);
  return { id: r.id, grupo: r.grupo, quote: r.quote || "", afinidade: r.afinidade || null, name: s.name, classe: s.classe || "Mundano", trilha: s.trilha, origem: s.origem, nex: s.nex, portrait: r.portrait ?? null,
    pv: c.max.pv, pe: c.max.pe, san: c.max.san, def: c.defesa, rituais: s.rituais.length, ataques: s.attacks.map((a) => a.nome).filter((n) => n !== "Ataque desarmado").slice(0, 3),
    nivel: s.classe === "Ocultista" || s.rituais.length >= 3 || s.habs.length >= 10 ? "Complexa" : s.rituais.length > 0 || s.habs.length >= 6 ? "Média" : "Simples" };
}).sort((a, b) => GRUPOS.indexOf(a.grupo) - GRUPOS.indexOf(b.grupo) || a.name.localeCompare(b.name, "pt"));
