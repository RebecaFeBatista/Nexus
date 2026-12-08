// Acervo do mestre: coisas personalizadas (NPCs, ameaças, itens, pistas, mapas) guardadas na conta
// e reaproveitadas em qualquer campanha. Este arquivo roda no servidor e no navegador (sem banco).
import { ALCANCE, CATEGORIAS, ELEMENTS, EXECUCAO } from "./rules";
import { cleanHb, emptyHb, isHbKind, type HbFields, type HbLists } from "./homebrew";
import { findThreat, slugOf, type Threat } from "./threats";

export const VAULT_KINDS = ["npc", "ameaca", "item", "pista", "mapa", "musica", "atmosfera", "efeito", "habilidade", "ritual", "equip"] as const;
/** Listas de regras que o homebrew aceita. */
export const HB_LISTS: HbLists = { elements: ELEMENTS, exec: EXECUCAO, alcance: ALCANCE, cats: CATEGORIAS };
/** Tipos do acervo que guardam um arquivo de áudio em vez de imagem. */
export const isAudioKind = (k: string) => k === "musica" || k === "atmosfera" || k === "efeito";
export type VaultKind = (typeof VAULT_KINDS)[number];
/** Ficha de ameaça personalizada. Perícias na ordem de THREAT_SKILLS; cada uma é [dados, bônus]. */
export type ThreatStats = {
  vd: number; kind: string; size: string; pv: number; def: number; mov: number; attrs: number[]; skills: [number, number][];
  sense: string; pp: string; imun: string; res: string; vul: string; combat: string;
};
export type VaultData = { desc: string; notes: string; img: string | null; audio: string | null; el: string | null; clue: "principal" | "complementar"; stats: ThreatStats | null;
  /** Campos de habilidade, ritual ou equipamento (homebrew para as fichas). */
  hb: HbFields | null;
  /** Campanhas a que o registro pertence. Vazio = aparece em todas. */
  camps: number[] };
export type VaultItem = { id: number; kind: VaultKind; name: string; data: VaultData };

export const THREAT_KINDS = ["Criatura", "Pessoa", "Animal", "Relíquia"] as const;
export const THREAT_SIZES = ["Minúsculo", "Pequeno", "Médio", "Grande", "Enorme", "Colossal"] as const;
export const emptyStats = (): ThreatStats => ({ vd: 20, kind: "Criatura", size: "Médio", pv: 30, def: 15, mov: 9, attrs: [1, 1, 1, 1, 1], skills: [[1, 0], [1, 0], [1, 0], [1, 0], [1, 0]], sense: "", pp: "", imun: "", res: "", vul: "", combat: "" });
export const emptyData = (kind: VaultKind): VaultData => ({ desc: "", notes: "", img: null, audio: null, el: null, clue: "complementar", stats: kind === "ameaca" ? emptyStats() : null, hb: isHbKind(kind) ? emptyHb(HB_LISTS) : null, camps: [] });

const FILE = /^(\/api\/files\/\d+|\/img\/(personagens|prontas)\/[a-z0-9/-]+\.(png|webp))$/;
/** Só aceita imagens enviadas para o próprio Nexus ou que já vêm com ele (retratos padrão e material das missões prontas). */
export const fileUrl = (v: unknown): string | null => (typeof v === "string" && FILE.test(v) ? v : null);
const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
const int = (v: unknown, a: number, b: number) => Math.max(a, Math.min(b, Math.round(Number(v)) || 0));

/** Limpa o que veio do navegador antes de gravar. */
export function cleanData(kind: VaultKind, raw: unknown): VaultData {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d: VaultData = { desc: str(r.desc, 2000), notes: str(r.notes, 4000), img: fileUrl(r.img), audio: fileUrl(r.audio), el: (ELEMENTS as readonly string[]).includes(String(r.el)) ? String(r.el) : null, clue: r.clue === "principal" ? "principal" : "complementar", stats: null, hb: isHbKind(kind) ? cleanHb(r.hb, HB_LISTS) : null,
    camps: [...new Set((Array.isArray(r.camps) ? r.camps : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 30) };
  if (kind === "ameaca") {
    const s = (r.stats && typeof r.stats === "object" ? r.stats : {}) as Record<string, unknown>, e = emptyStats();
    const arr = (v: unknown) => (Array.isArray(v) ? v : []);
    d.stats = {
      vd: int(s.vd, 0, 999), kind: (THREAT_KINDS as readonly string[]).includes(String(s.kind)) ? String(s.kind) : e.kind, size: (THREAT_SIZES as readonly string[]).includes(String(s.size)) ? String(s.size) : e.size,
      pv: int(s.pv, 1, 99999), def: int(s.def, 0, 999), mov: int(s.mov, 0, 99),
      attrs: e.attrs.map((_, i) => int(arr(s.attrs)[i], 0, 20)), skills: e.skills.map((_, i) => { const p = arr(arr(s.skills)[i]); return [int(p[0], 0, 20), int(p[1], 0, 99)] as [number, number]; }),
      sense: str(s.sense, 120), pp: str(s.pp, 160), imun: str(s.imun, 200), res: str(s.res, 200), vul: str(s.vul, 200), combat: str(s.combat, 4000),
    };
  }
  return d;
}

const list = (s: string) => s.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
/** O registro aparece nesta campanha? Os sem campanha aparecem em todas. */
export const inCamp = (it: VaultItem, campId: number) => !it.data.camps.length || it.data.camps.includes(campId);
/** Chave gravada no token para apontar para uma ameaça do acervo. */
export const customKey = (id: number) => "@" + id;
/** Ameaça do acervo no mesmo formato das ameaças do livro (ficha, token, iniciativa). */
export function toThreat(it: VaultItem): Threat {
  const s = it.data.stats ?? emptyStats();
  return {
    name: it.name, slug: slugOf(it.name), img: it.data.img, el: it.data.el || "Realidade", sec: [], vd: s.vd, kind: s.kind, size: s.size,
    imun: list(s.imun), pp: s.pp, skills: s.skills.map(([n, b]) => (n ? n + "d" + b : "-")), sense: s.sense, def: s.def, pv: s.pv, res: list(s.res), vul: list(s.vul),
    attrs: s.attrs, mov: s.mov + "m / " + Math.round(s.mov / 1.5) + "q", custom: it.id, desc: it.data.desc, combat: s.combat, notes: it.data.notes,
  };
}
/** Acha a ameaça de um token: do livro (pelo nome) ou do acervo do mestre (chave "@id"). */
export const resolveThreat = (key: string | undefined, custom: Threat[]): Threat | null =>
  !key ? null : key.startsWith("@") ? custom.find((c) => c.custom === Number(key.slice(1))) ?? null : findThreat(key);

/** Chave de uma atmosfera enviada dentro de media.amb (as embutidas usam o próprio id, ex.: "chuva"). */
export const ambKey = (url: string) => "f" + url.split("/").pop();
