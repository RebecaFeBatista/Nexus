// Homebrew: habilidades, rituais e equipamentos guardados no acervo para copiar para as fichas.
// Lógica pura, usada no servidor e no navegador. Só importa tipos, para rodar nos testes com node.
import type { Habilidade, Item, Ritual } from "./rules";

export const HB_KINDS = ["habilidade", "ritual", "equip"] as const;
export type HbKind = (typeof HB_KINDS)[number];
export const isHbKind = (k: unknown): k is HbKind => (HB_KINDS as readonly string[]).includes(String(k));
export const HAB_TIPOS = ["Origem", "Classe", "Trilha", "Paranormal", "Outro"];

/** Listas de valores aceitos (vêm de rules.ts). */
export type HbLists = { elements: readonly string[]; exec: readonly string[]; alcance: readonly string[]; cats: readonly string[] };
/** Campos além de nome, descrição e elemento. Cada tipo usa só os seus. */
export type HbFields = { tipo: string; circ: number; exec: string; alcance: string; alvo: string; dur: string; resist: string; cat: string; esp: number };
/** Registro de homebrew, do jeito que fica no acervo: o texto (descrição ou efeito) vai em desc. */
export type HbRecord = { name: string; desc: string; el: string | null; hb: HbFields };
export type HbOption = HbRecord & { id: number; kind: HbKind; mine: boolean };

const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const int = (v: unknown, a: number, b: number, d: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : d; };
const pick = (v: unknown, list: readonly string[], d: string) => (list.includes(String(v)) ? String(v) : d);

export const emptyHb = (L: HbLists): HbFields => ({ tipo: "Classe", circ: 1, exec: L.exec[0], alcance: L.alcance[0], alvo: "", dur: "", resist: "", cat: L.cats[0], esp: 1 });

/** Limpa o que veio do navegador: valores fora das listas caem no padrão. */
export function cleanHb(raw: unknown, L: HbLists): HbFields {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    tipo: pick(r.tipo, HAB_TIPOS, "Outro"), circ: int(r.circ, 1, 4, 1), exec: pick(r.exec, L.exec, L.exec[0]), alcance: pick(r.alcance, L.alcance, L.alcance[0]),
    alvo: str(r.alvo, 200), dur: str(r.dur, 200), resist: str(r.resist, 200), cat: pick(r.cat, L.cats, L.cats[0]), esp: int(r.esp, 0, 99, 1),
  };
}

/** Registro do acervo -> entrada pronta para entrar na ficha. */
export function toEntry(kind: "habilidade", r: HbRecord): Habilidade;
export function toEntry(kind: "ritual", r: HbRecord): Ritual;
export function toEntry(kind: "equip", r: HbRecord): Item;
export function toEntry(kind: HbKind, r: HbRecord): Habilidade | Ritual | Item;
export function toEntry(kind: HbKind, r: HbRecord): Habilidade | Ritual | Item {
  const h = r.hb;
  if (kind === "habilidade") return { nome: r.name, tipo: h.tipo, desc: r.desc };
  if (kind === "ritual") return { nome: r.name, el: r.el ?? "", circ: h.circ, exec: h.exec, alcance: h.alcance, alvo: h.alvo, dur: h.dur, resist: h.resist, efeito: r.desc };
  return { nome: r.name, cat: h.cat, esp: h.esp };
}

/** Entrada da ficha -> registro para gravar no acervo. */
export function fromEntry(kind: HbKind, e: Partial<Habilidade & Ritual & Item>, L: HbLists): HbRecord {
  const el = L.elements.includes(String(e.el)) ? String(e.el) : null;
  return { name: str(e.nome, 80), desc: str(kind === "ritual" ? e.efeito : kind === "habilidade" ? e.desc : "", 2000), el: kind === "ritual" ? el : null, hb: cleanHb(e, L) };
}

/** Linha curta que resume o registro nas listas. */
export function summary(kind: HbKind, r: HbRecord): string {
  const h = r.hb;
  if (kind === "habilidade") return h.tipo;
  if (kind === "ritual") return [r.el, h.circ + "º círculo", h.exec, h.alcance].filter(Boolean).join(" · ");
  return "Categoria " + h.cat + " · " + h.esp + (h.esp === 1 ? " espaço" : " espaços");
}

const norm = (x: string) => x.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** Busca sem acento e sem diferença de maiúsculas. Busca vazia aceita tudo. */
export const matches = (q: string, ...texts: (string | null | undefined)[]) => !q.trim() || norm(texts.filter(Boolean).join(" ")).includes(norm(q.trim()));
