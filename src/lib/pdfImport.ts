import { ALCANCE, CATEGORIAS, CLASSES, ELEMENTS, EXECUCAO, ORIGENS, PATENTES, SKILLS, type Attack, type Classe, type Habilidade, type Item, type Ritual, type Sheet } from "./rules";

/** Tira os acentos e a caixa para comparar textos do PDF com as listas do sistema. */
const key = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const pick = <T extends string>(list: readonly T[], v: string): T | "" => list.find((o) => key(o) === key(v)) ?? "";
const int = (v: string) => { const m = v.match(/-?\d+/); return m ? Number(m[0]) : 0; };

/**
 * Lê a ficha de agente oficial (PDF editável da Jambô) e devolve os campos preenchidos no formato da ficha do Nexus.
 * Roda no navegador; o PDF não é enviado ao servidor. Lança erro se o arquivo não tiver os campos da ficha.
 */
export async function sheetFromPdf(bytes: ArrayBuffer): Promise<Partial<Sheet>> {
  const { PDFDocument, PDFTextField, PDFCheckBox, PDFDropdown, PDFRadioGroup } = await import("pdf-lib");
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const text = new Map<string, string>(), checked = new Set<string>();
  for (const f of doc.getForm().getFields()) {
    try {
      if (f instanceof PDFTextField) text.set(f.getName(), (f.getText() ?? "").replace(/\r/g, "").trim());
      else if (f instanceof PDFDropdown) text.set(f.getName(), (f.getSelected()[0] ?? "").trim());
      else if (f instanceof PDFRadioGroup) text.set(f.getName(), (f.getSelected() ?? "").trim());
      else if (f instanceof PDFCheckBox && f.isChecked()) checked.add(f.getName());
    } catch { /* campo malformado: ignora */ }
  }
  const t = (name: string) => text.get(name) ?? "";
  if (!text.has("Personagem") || !text.has("AGI")) throw new Error("Este PDF não parece ser a ficha de agente editável de Ordem Paranormal.");

  const out: Partial<Sheet> = {};
  if (t("Personagem")) out.name = t("Personagem").slice(0, 60);
  if (t("Jogador")) out.player = t("Jogador").slice(0, 40);
  const origem = pick(Object.keys(ORIGENS), t("Origem"));
  if (origem) out.origem = origem;
  const classe = pick(Object.keys(CLASSES) as Classe[], t("Classe"));
  if (classe) out.classe = classe;
  if (classe && t("Trilha")) out.trilha = pick(CLASSES[classe].trilhas as readonly string[], t("Trilha"));
  const nex = int(t("NEXPE"));
  if (nex >= 5 && nex <= 99) out.nex = nex;
  if (t("Desl")) out.desloc = t("Desl").slice(0, 20);

  const attrs = { AGI: 1, FOR: 1, INT: 1, PRE: 1, VIG: 1 };
  for (const a of Object.keys(attrs) as (keyof typeof attrs)[]) if (t(a)) attrs[a] = Math.max(0, Math.min(10, int(t(a))));
  out.attrs = attrs;
  // sem "atuais" preenchidos, começa cheio (o servidor limita ao máximo calculado pelas regras)
  out.cur = { pv: int(t("pvat") || t("PV")), pe: int(t("peat") || t("PE")), san: int(t("sanat") || t("SAN")) };
  out.def = { equip: int(t("DefEquip")), outros: int(t("DefOutr")) };
  out.protecao = t("Proteção");
  out.resist = t("Resistências");

  const treino: Record<string, number> = {}, outros: Record<string, number> = {};
  SKILLS.forEach(([name], i) => {
    const tr = int(t(`Pericias.${i}.1`)), ou = int(t(`Pericias.${i}.3`));
    if ([5, 10, 15].includes(tr)) treino[name] = tr;
    if (ou) outros[name] = ou;
  });
  out.treino = treino; out.outros = outros;
  out.prof = [t("Prof1"), t("Prof2")];

  const attacks: Attack[] = [];
  for (let r = 0; r < 12; r++) {
    const nome = t(`Atq1.0.0.${r}.0`);
    if (!nome) continue;
    const dano = (t(`Atq1.0.0.${r}.2`).match(/^[\dd+\-\s]+/i)?.[0] ?? "").replace(/\s+/g, "").replace(/[+-]$/, "");
    const [crit = "", ...rest] = t(`Atq1.0.0.${r}.3`).split("/").map((p) => p.trim());
    const alcance = rest.join(" / ");
    const distancia = /arremesso|curto|medio|longo|extremo/.test(key(nome + " " + alcance));
    attacks.push({ nome, pericia: distancia ? "Pontaria" : "Luta", bonus: 0, dano: dano || "1d4", crit, alcance });
  }
  if (attacks.length) out.attacks = attacks;

  out.profic = { simples: checked.has("Simples"), taticas: checked.has("Táticas"), pesadas: checked.has("Pesadas"), protLeves: checked.has("Leves"), protPesadas: checked.has("Pesadas_2") };
  // a caixa de habilidades do PDF é texto livre: uma habilidade por linha, "Nome (tipo, custo): descrição"
  const habs: Habilidade[] = [];
  for (const line of t("PROTEÇÕES 1").split("\n").map((l) => l.trim()).filter(Boolean)) {
    const m = line.match(/^([^:(]+?)\s*(?:\(([^)]*)\))?\s*:\s*(.+)$/);
    if (!m) { if (habs.length) habs[habs.length - 1].desc += " " + line; else habs.push({ nome: line.slice(0, 60), tipo: "Outro", desc: "" }); continue; }
    const tipo = pick(["Origem", "Classe", "Trilha", "Paranormal"], (m[2] ?? "").split(",")[0]) || "Outro";
    const custo = (m[2] ?? "").split(",").slice(1).join(",").trim();
    habs.push({ nome: m[1].trim(), tipo, desc: (custo ? `(${custo}) ` : "") + m[3].trim() });
  }
  if (habs.length) out.habs = habs;

  out.prestigio = int(t("Pontos de Prestígio"));
  const patente = PATENTES.find((p) => key(p.nome) === key(t("Patente")));
  if (patente) out.patente = patente.nome;
  const itens: Item[] = [];
  for (let i = 1; i <= 40; i++) {
    const nome = t(`ITEM ${i}`);
    if (nome) itens.push({ nome, cat: pick(CATEGORIAS, t(`Categoria ${i}`)) || "0", esp: Math.max(0, int(t(`Espaços ${i}`))) });
  }
  if (itens.length) out.itens = itens;

  const rituais: Ritual[] = [];
  const slots = [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [2, 1]];
  slots.forEach(([r, c], i) => {
    const nome = t(`Nome Ritual.${r}.${c}`);
    if (!nome) return;
    const el = ELEMENTS.find((_, e) => checked.has(`Check Box1.${e}.${r}.${c}`)) ?? "";
    const circ = Math.max(1, Math.min(4, int(t(i ? `Círculo${i + 1}` : "Círculo")) || 1));
    rituais.push({ nome, el, circ, exec: pick(EXECUCAO, t(`Exec.${r}.${c}`)) || EXECUCAO[0], alcance: pick(ALCANCE, t(`Alcance.${r}.${c}`)) || ALCANCE[0], alvo: t(`Alvo.${r}.${c}`), dur: t(`Duração.${r}.${c}`), resist: t(`Resistência.${r}.${c}`), efeito: t(`Descrição.${r}.${c}`) });
  });
  if (rituais.length) out.rituais = rituais;

  out.desc = { aparencia: t("APARÊNCIA 1"), personalidade: t("PERSONALIDADE 1"), historico: t("HISTÓRICO 1"), objetivo: t("OBJETIVO 1") };
  return out;
}
