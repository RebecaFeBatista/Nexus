import { THREAT_DATA, THREAT_IMG } from "./threatData";

export type Threat = {
  name: string; slug: string; img: string | null; el: string; sec: string[]; vd: number; kind: string; size: string;
  imun: string[]; pp: string; skills: string[]; sense: string; def: number; pv: number; res: string[]; vul: string[]; attrs: number[]; mov: string;
  /** Só nas ameaças personalizadas (acervo do mestre): id no acervo e textos escritos pelo mestre. */
  custom?: number; desc?: string; combat?: string; notes?: string;
};

const CAP = (x: string) => (x ? x.charAt(0).toUpperCase() + x.slice(1) : x);
const ELN: Record<string, string> = { sangue: "Sangue", morte: "Morte", conhecimento: "Conhecimento", energia: "Energia", medo: "Medo" };
const DMG: Record<string, string> = { balistico: "Balístico", impacto: "Impacto", perfuracao: "Perfuração", corte: "Corte", dano: "Dano", fogo: "Fogo", ...ELN };
export const slugOf = (n: string) => n.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const THREATS: Threat[] = THREAT_DATA.split("\n").map((line) => {
  const f = line.split("|");
  const [dt, dice, nex] = f[7].split(",");
  const mv = +f[15];
  const slug = slugOf(f[0]);
  return {
    name: f[0], slug, img: THREAT_IMG[slug] ? "/img/ameacas/" + THREAT_IMG[slug] : null,
    el: ELN[f[1]] || "Realidade", sec: f[2] ? f[2].split("+").map((e) => ELN[e] || CAP(e)) : [], vd: +f[3],
    kind: CAP(f[4]).replace("(enxame)", "(Enxame)"), size: CAP(f[5]),
    imun: f[6] ? f[6].split("+").map((x) => DMG[x] || CAP(x)) : [],
    pp: dt ? "DT " + dt + " · " + dice + " mental" + (nex ? " · imune com NEX " + nex + "%" : "") : "",
    skills: f[8].split(","), sense: f[9] && f[9] !== "-" ? f[9] : "", def: +f[10], pv: +f[11],
    res: f[12] ? f[12].split("+").map((x) => { const [k, v] = x.split(":"); return (DMG[k] || CAP(k)) + " " + v; }) : [],
    vul: f[13] ? f[13].split("+").map((x) => DMG[x] || CAP(x)) : [], attrs: f[14].split(",").map(Number), mov: mv + "m / " + Math.round(mv / 1.5) + "q",
  };
});

export const THREAT_SKILLS = ["Percepção", "Iniciativa", "Fortitude", "Reflexos", "Vontade"];
/** "3d10" no cadastro = 3 dados de d20 com +10 de bônus. */
export const threatExpr = (r: string) => { if (!r || r === "-") return null; const [n, b] = r.split("d"); return n + "d20" + (+b ? "+" + b : ""); };
export const findThreat = (name: string) => THREATS.find((t) => t.name === name) || null;
export const SIZE_TOKEN: Record<string, string> = { "Minúsculo": "s", "Pequeno": "s", "Médio": "m", "Grande": "l", "Enorme": "xl", "Colossal": "xl" };
/** Ameaças cuja ilustração é recortada (token de formato "livre", sem moldura). */
export const CUTOUT = new Set("aberracao-de-carne aniquilacao carente dama-de-sangue kerberos minotauro tita-de-sangue zumbi-de-sangue zumbi-de-sangue-bestial ceifador-espiral enraizado escutado esqueleto-de-lodo marionete mumia-xipofaga sempiternal succ anjo estrangeiro existido lembrado ocioso rastejador-sombrio silhueta vulto anarquico anarquico-descontrolado anomiatico infecticidio perturbado-de-energia sukkalgir tempestuoso assassino iniciado policial cao-de-guarda".split(" "));
