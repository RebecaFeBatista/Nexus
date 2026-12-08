// Missões prontas: o roteiro resumido e o material (mapas, tokens, pistas, ameaças) que vêm com o Nexus.
// "Adicionar ao acervo" copia tudo para o acervo do mestre, de onde entra em qualquer campanha.
import brumas from "./brumas.json";
import voo from "./voo.json";
import { slugOf } from "../threats";
import type { ThreatStats, VaultData, VaultKind } from "../acervo";

type Raw = {
  title: string; nex: number; players: string; synopsis: string;
  roteiro: { titulo: string; texto: string }[];
  npcs: { name: string; desc: string; notes: string }[];
  ameacas: { name: string; el: string | null; desc: string; notes: string; stats: ThreatStats }[];
  pistas: { name: string; desc: string; clue: string }[];
  locais: { name: string; desc: string }[];
};
/** O que não está no texto da missão: onde ficam as imagens e a que elas correspondem. */
type Art = {
  slug: string; fonte: string; cover: string | null;
  maps: [file: string, name: string][];
  /** Arquivos de token; o nome do arquivo casa com o nome do NPC ou da ameaça. Valor = nome a usar se não houver cadastro no texto. */
  tokens: Record<string, string>;
  /** Documentos para entregar aos jogadores: [arquivo, título, número da "Pista N" correspondente no texto]. */
  handouts: [file: string, name: string, n: number][];
};
export type VaultEntry = { kind: VaultKind; name: string; data: Partial<VaultData> };
export type Mission = Raw & Art & { dir: string; img: (name: string) => string | null; entries: VaultEntry[] };

const ART: Art[] = [
  {
    slug: "brumas-de-vento-baixo", fonte: "Missão Extra 2 · Ordem Paranormal RPG (Jambô Editora)", cover: "capa",
    maps: [["mapa-vento-baixo", "Vento Baixo"], ["mapa-vento-baixo-anotado", "Vento Baixo (com os locais)"]],
    tokens: { "santiago-jueves": "Santiago Jueves", "marina-torres": "Marina Torres", "ramiro-torres": "Ramiro Torres", "enraizado-desperto": "Enraizado Desperto", "xilosapien": "Xilosapien" },
    handouts: [["pista-1", "Carta da Machado Madeiras", 1]],
  },
  {
    slug: "o-voo-da-morte", fonte: "Missão Extra 1 · Ordem Paranormal RPG (Jambô Editora)", cover: null,
    maps: [["mapa-aeroporto", "Aeroporto de Vista Verde"], ["mapa-aviao", "Avião"]],
    tokens: {
      "alex": "Alex", "anna": "Anna", "caroline-ruschel": "Caroline Ruschel", "catarina-navarra": "Catarina Navarra", "dona-tereza": "Dona Tereza", "gabriel": "Gabriel", "henrique": "Henrique",
      "juliana-harada": "Juliana Harada", "leticia": "Letícia", "lorenzo": "Lorenzo", "lucia": "Lúcia", "nicholas": "Nicholas", "patricia": "Patrícia", "ricardo-castro": "Ricardo Castro",
      "dissociado": "Dissociado", "cao-dissociado": "Cão Dissociado", "traumatico": "Traumático",
    },
    handouts: [["pista-1", "Diário queimado", 1], ["pista-2", "Jornal: Desastre em Vista Verde", 2], ["pista-3", "Caderno de anotações", 3], ["pista-4", "Caderno antigo", 4], ["pista-5", "Carta do diretor do aeroporto", 5]],
  },
];
const RAW: Record<string, Raw> = { "brumas-de-vento-baixo": brumas as Raw, "o-voo-da-morte": voo as Raw };

function build(art: Art): Mission {
  const raw = RAW[art.slug], dir = "/img/prontas/" + art.slug.split("-").find((w) => w.length > 2)! + "/";
  const files = Object.keys(art.tokens), used = new Set<string>();
  /** Token cujo arquivo casa com o nome ("Alex Souza" ↔ alex, "Dona Tereza" ↔ dona-tereza). */
  const img = (name: string) => {
    const s = slugOf(name);
    const f = files.find((t) => t === s) ?? files.find((t) => s.startsWith(t + "-") || t.startsWith(s + "-"));
    if (f) used.add(f);
    return f ? dir + f + ".webp" : null;
  };
  const pistaN = (n: number) => raw.pistas.find((p) => new RegExp("Pista " + n + "(\\D|$)").test(p.name));
  const entries: VaultEntry[] = [
    ...art.maps.map(([f, name]): VaultEntry => ({ kind: "mapa", name: `${raw.title}: ${name}`, data: { img: dir + f + ".webp", desc: "Mapa da missão pronta “" + raw.title + "”." } })),
    ...raw.ameacas.map((a): VaultEntry => ({ kind: "ameaca", name: a.name, data: { desc: a.desc, notes: a.notes, img: img(a.name), el: a.el, stats: a.stats } })),
    ...raw.npcs.map((n): VaultEntry => ({ kind: "npc", name: n.name, data: { desc: n.desc, notes: n.notes, img: img(n.name) } })),
  ];
  // tokens que vieram no pacote mas não têm texto próprio na missão viram NPCs só com a imagem
  for (const f of files) if (!used.has(f)) entries.push({ kind: "npc", name: art.tokens[f], data: { desc: "Token da missão “" + raw.title + "”.", img: dir + f + ".webp" } });
  for (const [f, name, n] of art.handouts) {
    const p = pistaN(n);
    entries.push({ kind: "item", name: `Documento: ${name}`, data: { desc: p?.desc || "Documento da missão “" + raw.title + "” para entregar aos jogadores.", img: dir + f + ".webp" } });
  }
  for (const p of raw.pistas) {
    const h = art.handouts.find(([, , n]) => pistaN(n) === p);
    entries.push({ kind: "pista", name: p.name, data: { desc: p.desc, clue: p.clue === "principal" ? "principal" : "complementar", img: h ? dir + h[0] + ".webp" : null } });
  }
  return { ...raw, ...art, dir, img: (name) => entries.find((e) => (e.kind === "npc" || e.kind === "ameaca") && e.name === name)?.data.img ?? null, entries };
}

export const MISSIONS: Mission[] = ART.map(build);
export const findMission = (slug: string) => MISSIONS.find((m) => m.slug === slug) ?? null;
