// Regras de Ordem Paranormal RPG usadas pela plataforma (cálculos da ficha e rolagens).
// Arquivo compartilhado entre cliente e servidor.

export const ATTRS = ["AGI", "FOR", "INT", "PRE", "VIG"] as const;
export type Attr = (typeof ATTRS)[number];
export const ATTR_FULL: Record<Attr, string> = { AGI: "Agilidade", FOR: "Força", INT: "Intelecto", PRE: "Presença", VIG: "Vigor" };

/** [nome, atributo, marcas]: "*" = somente treinada, "+" = sofre penalidade de carga */
export const SKILLS: [string, Attr, string][] = [
  ["Acrobacia", "AGI", "+"], ["Adestramento", "PRE", "*"], ["Artes", "PRE", "*"], ["Atletismo", "FOR", ""],
  ["Atualidades", "INT", ""], ["Ciências", "INT", "*"], ["Crime", "AGI", "*+"], ["Diplomacia", "PRE", ""],
  ["Enganação", "PRE", ""], ["Fortitude", "VIG", ""], ["Furtividade", "AGI", "+"], ["Iniciativa", "AGI", ""],
  ["Intimidação", "PRE", ""], ["Intuição", "PRE", ""], ["Investigação", "INT", ""], ["Luta", "FOR", ""],
  ["Medicina", "INT", ""], ["Ocultismo", "INT", "*"], ["Percepção", "PRE", ""], ["Pilotagem", "AGI", "*"],
  ["Pontaria", "AGI", ""], ["Profissão", "INT", "*"], ["Profissão 2", "INT", "*"], ["Reflexos", "AGI", ""],
  ["Religião", "PRE", "*"], ["Sobrevivência", "INT", ""], ["Tática", "INT", "*"], ["Tecnologia", "INT", "*"], ["Vontade", "PRE", ""],
];

export const CLASSES = {
  Combatente: { pv: [20, 4], pe: [2, 2], san: [12, 3], trilhas: ["Aniquilador", "Comandante de Campo", "Guerreiro", "Operações Especiais", "Tropa de Choque"] },
  Especialista: { pv: [16, 3], pe: [3, 3], san: [16, 4], trilhas: ["Atirador de Elite", "Infiltrador", "Médico de Campo", "Negociador", "Técnico"] },
  Ocultista: { pv: [12, 2], pe: [4, 4], san: [20, 5], trilhas: ["Conduíte", "Flagelador", "Graduado", "Intuitivo", "Lâmina Paranormal"] },
} as const;
export type Classe = keyof typeof CLASSES;

/** Origem -> perícias treinadas que ela concede (o poder de origem é cadastrado em Habilidades). */
export const ORIGENS: Record<string, string[]> = {
  "Acadêmico": ["Ciências", "Investigação"], "Agente de Saúde": ["Intuição", "Medicina"], "Amnésico": [],
  "Artista": ["Artes", "Enganação"], "Atleta": ["Acrobacia", "Atletismo"], "Chef": ["Fortitude", "Profissão"],
  "Criminoso": ["Crime", "Furtividade"], "Cultista Arrependido": ["Ocultismo", "Religião"], "Desgarrado": ["Fortitude", "Sobrevivência"],
  "Engenheiro": ["Profissão", "Tecnologia"], "Executivo": ["Diplomacia", "Profissão"], "Investigador": ["Investigação", "Percepção"],
  "Lutador": ["Luta", "Reflexos"], "Magnata": ["Diplomacia", "Pilotagem"], "Mercenário": ["Iniciativa", "Intimidação"],
  "Militar": ["Pontaria", "Tática"], "Operário": ["Fortitude", "Profissão"], "Policial": ["Percepção", "Pontaria"],
  "Religioso": ["Religião", "Vontade"], "Servidor Público": ["Intuição", "Vontade"], "Teórico da Conspiração": ["Investigação", "Ocultismo"],
  "T.I.": ["Investigação", "Tecnologia"], "Trabalhador Rural": ["Adestramento", "Sobrevivência"], "Trambiqueiro": ["Crime", "Enganação"],
  "Universitário": ["Atualidades", "Investigação"], "Vítima": ["Reflexos", "Vontade"],
};

export const NEX_OPTS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 99];
export const PATENTES = [
  { nome: "Recruta", pp: 0, credito: "Baixo", itens: [2, 0, 0, 0] },
  { nome: "Operador", pp: 20, credito: "Médio", itens: [3, 1, 0, 0] },
  { nome: "Agente especial", pp: 50, credito: "Médio", itens: [3, 2, 1, 0] },
  { nome: "Oficial de operações", pp: 100, credito: "Alto", itens: [3, 3, 2, 1] },
  { nome: "Agente de elite", pp: 200, credito: "Ilimitado", itens: [3, 3, 3, 2] },
];
export const ELEMENTS = ["Conhecimento", "Energia", "Morte", "Sangue", "Medo"] as const;
export type Elemento = (typeof ELEMENTS)[number] | "Realidade";
export const EL_COLOR: Record<string, { c: string; t: string }> = {
  Sangue: { c: "#D4334A", t: "#fff" }, Morte: { c: "#8A8F98", t: "#0D0D0B" }, Conhecimento: { c: "#E8B923", t: "#0D0D0B" },
  Energia: { c: "#B57BFF", t: "#0D0D0B" }, Medo: { c: "#F4F1F6", t: "#0D0D0B" }, Realidade: { c: "#C9C3B0", t: "#0D0D0B" },
};
export const RITUAL_COST = [1, 3, 6, 10];
export const EXECUCAO = ["Ação padrão", "Ação completa", "Ação de movimento", "Reação"];
export const ALCANCE = ["Pessoal", "Toque", "Curto", "Médio", "Longo", "Extremo"];
export const CATEGORIAS = ["0", "I", "II", "III", "IV"];

export const PORTRAIT_OPTIONS = [
  { src: "/img/personagens/mascarado.png", label: "Mascarado" },
  { src: "/img/personagens/leque.png", label: "Com leque" },
  { src: "/img/personagens/mascara-roxa.png", label: "Máscara roxa" },
  { src: "/img/personagens/investigador.png", label: "Investigador" },
  { src: "/img/personagens/jaqueta-vermelha.png", label: "Jaqueta vermelha" },
  { src: "/img/personagens/agente-01.png", label: "Agente 1" },
  { src: "/img/personagens/agente-02.png", label: "Agente 2" },
  { src: "/img/personagens/agente-03.png", label: "Agente 3" },
  { src: "/img/personagens/agente-04.png", label: "Agente 4" },
  { src: "/img/personagens/agente-05.png", label: "Agente 5" },
  { src: "/img/personagens/agente-06.png", label: "Agente 6" },
  { src: "/img/personagens/agente-07.png", label: "Agente 7" },
  { src: "/img/personagens/agente-08.png", label: "Agente 8" },
] as const;
export type Portrait = number | string | null;
export const portraitUrl = (portrait: Portrait) => {
  if (typeof portrait === "number") return "/api/files/" + portrait;
  if (typeof portrait === "string" && /^\/img\/prontas\/[a-z0-9/-]+\.webp$/.test(portrait)) return portrait; // retrato de ficha pronta
  return PORTRAIT_OPTIONS.some((option) => option.src === portrait) ? portrait : null;
};

export type Attack = { nome: string; pericia: "Luta" | "Pontaria"; bonus: number; dano: string; crit: string; alcance: string };
export type Habilidade = { nome: string; tipo: string; desc: string };
export type Item = { nome: string; cat: string; esp: number };
export type Ritual = { nome: string; el: string; circ: number; exec: string; alcance: string; alvo: string; dur: string; resist: string; efeito: string };

export type Sheet = {
  name: string; player: string; origem: string; classe: Classe | ""; trilha: string; nex: number; desloc: string;
  portrait: Portrait;
  attrs: Record<Attr, number>;
  cur: { pv: number; pe: number; san: number };
  /** Ajuste no máximo de PV, PE e SAN além do cálculo do livro (poderes, itens, regra da casa). */
  extra: { pv: number; pe: number; san: number };
  def: { equip: number; outros: number }; protecao: string; resist: string;
  treino: Record<string, number>; outros: Record<string, number>; prof: [string, string];
  attacks: Attack[];
  profic: { simples: boolean; taticas: boolean; pesadas: boolean; protLeves: boolean; protPesadas: boolean };
  habs: Habilidade[];
  prestigio: number; patente: string; itens: Item[];
  rituais: Ritual[];
  desc: { aparencia: string; personalidade: string; historico: string; objetivo: string };
};

export function newSheet(player: string): Sheet {
  return {
    name: "", player, origem: "", classe: "", trilha: "", nex: 5, desloc: "9m / 6q", portrait: null,
    attrs: { AGI: 1, FOR: 1, INT: 1, PRE: 1, VIG: 1 },
    cur: { pv: 0, pe: 0, san: 0 }, extra: { pv: 0, pe: 0, san: 0 },
    def: { equip: 0, outros: 0 }, protecao: "", resist: "",
    treino: {}, outros: {}, prof: ["", ""],
    attacks: [{ nome: "Ataque desarmado", pericia: "Luta", bonus: 0, dano: "1d3", crit: "20/x2", alcance: "Corpo a corpo" }],
    profic: { simples: true, taticas: false, pesadas: false, protLeves: false, protPesadas: false },
    habs: [], prestigio: 0, patente: "Recruta", itens: [], rituais: [],
    desc: { aparencia: "", personalidade: "", historico: "", objetivo: "" },
  };
}

/** Perícias treinadas que a classe concede: as fixas e quantas livres além do Intelecto. */
const CLASS_SKILLS: Record<Classe, { fixas: string; nFixas: number; livres: number }> = {
  Combatente: { fixas: "Luta ou Pontaria, Fortitude ou Reflexos", nFixas: 2, livres: 1 },
  Especialista: { fixas: "", nFixas: 0, livres: 7 },
  Ocultista: { fixas: "Ocultismo e Vontade", nFixas: 2, livres: 3 },
};
/** Quantas perícias a ficha pode ter treinadas (classe + Intelecto + origem) e quantas já tem. */
export function skillAllowance(s: Sheet): { total: number; usadas: number; texto: string } | null {
  if (!s.classe) return null;
  const c = CLASS_SKILLS[s.classe], livres = c.livres + s.attrs.INT, origem = (ORIGENS[s.origem] || []).length;
  const usadas = SKILLS.filter(([n]) => (s.treino[n] || 0) > 0).length;
  const partes = [c.fixas, `${livres} à sua escolha (${c.livres} + Intelecto)`, origem ? `${origem} da origem` : ""].filter(Boolean);
  return { total: c.nFixas + livres + origem, usadas, texto: `${s.classe}: ${partes.join(", mais ")}.` };
}

export function generateCharacter(current: Sheet, random: () => number = Math.random): Sheet {
  const index = (length: number) => Math.min(length - 1, Math.floor(Math.max(0, random()) * length));
  const pick = <T,>(options: readonly T[]): T => options[index(options.length)]!;
  const classes = Object.keys(CLASSES) as Classe[];
  const generated = newSheet(current.player);
  generated.name = current.name;
  generated.portrait = current.portrait;
  generated.desc = { ...current.desc };
  generated.nex = NEX_OPTS.includes(current.nex) ? current.nex : 5;
  generated.classe = pick(classes);
  generated.origem = pick(Object.keys(ORIGENS));
  generated.trilha = generated.nex >= 10 ? pick(CLASSES[generated.classe].trilhas) : "";

  const attributeLimit = generated.nex < 20 ? 3 : 5;
  let points = 4 + [20, 50, 80, 95].filter((nex) => generated.nex >= nex).length;
  while (points > 0) {
    const available = ATTRS.filter((attr) => generated.attrs[attr] < attributeLimit);
    if (!available.length) throw new Error("Não foi possível distribuir os pontos de atributo.");
    generated.attrs[pick(available)] += 1;
    points -= 1;
  }

  const originSkills = ORIGENS[generated.origem];
  const fixedSkills = generated.classe === "Combatente"
    ? [pick(["Luta", "Pontaria"]), pick(["Fortitude", "Reflexos"])]
    : generated.classe === "Ocultista" ? ["Ocultismo", "Vontade"] : [];
  const trained = new Set([...originSkills, ...fixedSkills]);
  const classSkills = CLASS_SKILLS[generated.classe];
  const targetSkillCount = classSkills.nFixas + classSkills.livres + generated.attrs.INT + originSkills.length;
  const availableSkills = SKILLS.map(([name]) => name).filter((name) => !trained.has(name));
  while (trained.size < targetSkillCount && availableSkills.length) {
    trained.add(availableSkills.splice(index(availableSkills.length), 1)[0]!);
  }
  if (trained.size !== targetSkillCount) throw new Error("Não foi possível distribuir as perícias da ficha.");
  generated.treino = Object.fromEntries([...trained].map((name) => [name, 5]));
  generated.profic = generated.classe === "Combatente"
    ? { simples: true, taticas: true, pesadas: true, protLeves: true, protPesadas: true }
    : generated.classe === "Especialista"
      ? { simples: true, taticas: true, pesadas: false, protLeves: true, protPesadas: false }
      : { simples: true, taticas: false, pesadas: false, protLeves: true, protPesadas: false };
  generated.cur = { ...compute(generated).max };
  return generated;
}

/** Garante que uma ficha vinda do banco/cliente tenha todos os campos. */
export function normalizeSheet(raw: unknown, player = ""): Sheet {
  const base = newSheet(player);
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Sheet>;
  const s: Sheet = {
    ...base, ...r,
    attrs: { ...base.attrs, ...(r.attrs || {}) }, cur: { ...base.cur, ...(r.cur || {}) }, extra: { ...base.extra, ...(r.extra || {}) }, def: { ...base.def, ...(r.def || {}) },
    profic: { ...base.profic, ...(r.profic || {}) }, desc: { ...base.desc, ...(r.desc || {}) },
    treino: { ...(r.treino || {}) }, outros: { ...(r.outros || {}) },
    attacks: Array.isArray(r.attacks) ? r.attacks : base.attacks, habs: Array.isArray(r.habs) ? r.habs : [],
    itens: Array.isArray(r.itens) ? r.itens : [], rituais: Array.isArray(r.rituais) ? r.rituais : [],
    prof: Array.isArray(r.prof) ? [String(r.prof[0] ?? ""), String(r.prof[1] ?? "")] : base.prof,
  };
  for (const a of ATTRS) s.attrs[a] = clampInt(s.attrs[a], 0, 10);
  for (const k of ["pv", "pe", "san"] as const) s.extra[k] = clampInt(s.extra[k], -999, 999);
  if (!NEX_OPTS.includes(s.nex)) s.nex = 5;
  return s;
}

const clampInt = (v: unknown, min: number, max: number) => Math.max(min, Math.min(max, Math.round(Number(v) || 0)));
export const nivel = (nex: number) => (nex >= 99 ? 20 : Math.max(1, Math.floor(nex / 5)));
export const signed = (n: number) => (n >= 0 ? "+" + n : String(n));
export const skillLabel = (name: string, s: Sheet) =>
  name === "Profissão" ? "Profissão (" + (s.prof[0] || "____") + ")" : name === "Profissão 2" ? "Profissão (" + (s.prof[1] || "____") + ")" : name;

export type Computed = ReturnType<typeof compute>;

/** Tudo o que a plataforma calcula a partir da ficha. */
export function compute(s: Sheet) {
  const lv = nivel(s.nex);
  const c = s.classe ? CLASSES[s.classe] : null;
  const base = c
    ? { pv: c.pv[0] + s.attrs.VIG + (lv - 1) * (c.pv[1] + s.attrs.VIG), pe: c.pe[0] + s.attrs.PRE + (lv - 1) * (c.pe[1] + s.attrs.PRE), san: c.san[0] + (lv - 1) * c.san[1] }
    : { pv: 0, pe: 0, san: 0 };
  const ex = s.extra ?? { pv: 0, pe: 0, san: 0 };
  const max = { pv: Math.max(0, base.pv + (Number(ex.pv) || 0)), pe: Math.max(0, base.pe + (Number(ex.pe) || 0)), san: Math.max(0, base.san + (Number(ex.san) || 0)) };
  const cargaMax = s.attrs.FOR > 0 ? s.attrs.FOR * 5 : 2;
  const carga = s.itens.reduce((n, it) => n + (Number(it.esp) || 0), 0);
  const sobrecarga = carga > cargaMax;
  const skills = SKILLS.map(([name, attr, mark]) => {
    const treino = s.treino[name] || 0;
    const outros = Number(s.outros[name]) || 0;
    const pen = sobrecarga && mark.includes("+") ? -5 : 0;
    const bonus = treino + outros + pen;
    return { name, label: skillLabel(name, s), attr, mark, treino, outros, bonus, dice: s.attrs[attr], expr: s.attrs[attr] + "d20" + (bonus ? signed(bonus) : ""), blocked: mark.includes("*") && treino === 0 };
  });
  const skill = (name: string) => skills.find((k) => k.name === name)!;
  const pat = PATENTES.find((p) => p.nome === s.patente) || PATENTES[0];
  const porCat = [1, 2, 3, 4].map((i) => s.itens.filter((it) => it.cat === CATEGORIAS[i]).length);
  // Atributos: todos começam em 1 e há 4 pontos para distribuir (+1 em NEX 20, 50, 80 e 95). Reduzir um para 0 dá +1 ponto.
  const pontos = 4 + [20, 50, 80, 95].filter((n) => s.nex >= n).length;
  const gastos = ATTRS.reduce((n, a) => n + (s.attrs[a] - 1), 0);
  const limiteAttr = s.nex < 20 ? 3 : 5;
  const avisos: string[] = [];
  if (!s.classe) avisos.push("Escolha uma classe para calcular PV, PE e SAN.");
  if (gastos > pontos) avisos.push(`Atributos: ${gastos} pontos gastos, mas o NEX ${s.nex}% permite ${pontos}.`);
  if (ATTRS.some((a) => s.attrs[a] > limiteAttr)) avisos.push(`Com NEX ${s.nex}%, nenhum atributo passa de ${limiteAttr}.`);
  if (sobrecarga) avisos.push("Sobrecarregado: −5 nas perícias marcadas com + e −3m de deslocamento.");
  porCat.forEach((n, i) => { if (n > pat.itens[i]) avisos.push(`Itens de categoria ${CATEGORIAS[i + 1]}: ${n} na ficha, a patente ${pat.nome} permite ${pat.itens[i]}.`); });
  if (s.trilha && s.nex < 10) avisos.push("A trilha só é escolhida em NEX 10%.");
  return {
    nivel: lv, peRodada: lv, max, defesa: 10 + s.attrs.AGI + (Number(s.def.equip) || 0) + (Number(s.def.outros) || 0),
    skills, skill, cargaMax, carga, sobrecarga, patente: pat, porCat, pontos, gastos,
    dtRitual: 10 + lv + s.attrs.PRE, trilhas: s.classe ? CLASSES[s.classe].trilhas : [],
    attacks: s.attacks.map((a) => ({ ...a, expr: s.attrs[SKILLS.find((k) => k[0] === a.pericia)![1]] + "d20" + (skill(a.pericia).bonus + (Number(a.bonus) || 0) ? signed(skill(a.pericia).bonus + (Number(a.bonus) || 0)) : "") })),
    avisos,
  };
}

/** Recursos atuais limitados ao máximo (ficha nova começa cheia). */
export function currentRes(s: Sheet) {
  const m = compute(s).max;
  return { pv: Math.min(s.cur.pv, m.pv), pe: Math.min(s.cur.pe, m.pe), san: Math.min(s.cur.san, m.san), max: m };
}

// ---------- Dados ----------
export type RollResult = {
  label: string; expr: string; kind: "test" | "sum"; dice: number[]; faces: number; kept: number | null; bonus: number; total: number;
  worst: boolean; crit: boolean; nat1: boolean; who?: string;
};

export function parseDice(expr: string) {
  const m = /^(-?\d+)d(\d+)([+-]\d+)?$/i.exec(String(expr).replace(/\s/g, ""));
  if (!m) return null;
  const n = +m[1], f = +m[2];
  if (f < 2 || f > 1000 || Math.abs(n) > 50) return null;
  return { n, f, b: +(m[3] || 0) };
}

/**
 * Teste (kind "test"): rola N dados e fica com o maior; com 0 ou menos dados, rola 2 (ou mais) e fica com o menor.
 * Soma (kind "sum"): dano e rolagens livres, soma todos os dados.
 */
export function rollDice(label: string, expr: string, kind: "test" | "sum", rnd: () => number = Math.random): RollResult | null {
  const p = parseDice(expr);
  if (!p) return null;
  const worst = kind === "test" && p.n <= 0;
  const count = kind === "test" ? (worst ? 2 + Math.abs(p.n) : p.n) : Math.max(1, Math.abs(p.n));
  const dice = Array.from({ length: count }, () => 1 + Math.floor(rnd() * p.f));
  const kept = kind === "test" ? (worst ? Math.min(...dice) : Math.max(...dice)) : null;
  const total = (kind === "test" ? kept! : dice.reduce((a, b) => a + b, 0)) + p.b;
  return { label, expr, kind, dice, faces: p.f, kept, bonus: p.b, total, worst, crit: kind === "test" && p.f === 20 && kept === 20, nat1: kind === "test" && p.f === 20 && kept === 1 };
}

export function rollText(r: RollResult) {
  const dice = "[" + r.dice.join(", ") + "]";
  const b = r.bonus ? " " + (r.bonus > 0 ? "+" : "−") + " " + Math.abs(r.bonus) : "";
  if (r.kind === "test") return `${r.label}: ${r.dice.length}d${r.faces} ${dice} → ${r.worst ? "menor" : "maior"} ${r.kept}${b} = ${r.total}${r.crit ? " · 20 natural!" : r.nat1 ? " · 1 natural…" : ""}`;
  return `${r.label}: ${r.dice.length}d${r.faces} ${dice}${b} = ${r.total}`;
}
