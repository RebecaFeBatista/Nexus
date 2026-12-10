// Lógica de servidor da mesa: o que cada participante enxerga e as ações em tempo real.
import { cleanOp, fogShows, FOG_MAX, rotateOp, type FogOp } from "./fog";
import { cleanGrid, rotateGrid, type Grid } from "./grid";
import { applyObjOp, objectsFor, rotateObj, type MapObj } from "./objects";
import { randomBytes } from "node:crypto";
import { all, get, run } from "./db";
import { compute, currentRes, normalizeSheet, portraitUrl, rollDice, rollText, type Portrait, type RollResult, type Sheet } from "./rules";
import { CUTOUT, findThreat, SIZE_TOKEN, threatExpr, type Threat } from "./threats";
import { customKey, fileUrl, inCamp, resolveThreat, toThreat, ambKey } from "./acervo";
import { customThreats, vaultOf } from "./vault";
import type { User } from "./auth";
import { publishCampaignChange } from "./realtime";

export type Ring = { t: "buff" | "debuff"; l: string };
export type Token = {
  id: string; kind: "pc" | "npc"; name: string; userId?: number; sheetId?: number; threat?: string; el?: string; img?: string | null;
  /** NPC da biblioteca da campanha ligado a este token (nome e imagem andam juntos). */
  lib?: number;
  shape: "circle" | "square" | "free"; cut?: boolean; size: "s" | "m" | "l" | "xl"; x: number; y: number; rings: Ring[]; pv?: number; pvMax?: number; def?: number;
};
export type TableState = {
  tokens: Token[];
  combat: { active: boolean; round: number; turn: number; order: { tokenId: string; name: string; init: number; kind: string }[] };
  scene: { hidden: boolean; map: string | null; presence: string | null; maps: { src: string; name: string }[]; crops: Record<string, Crop>;
    /** Giro de cada mapa em graus (0, 90, 180, 270). Tokens, névoa e recorte são guardados já na posição girada. */
    rots?: Record<string, number>;
    /** Névoa por mapa: se o mapa tem entrada aqui, começa todo coberto e cada operação revela (ou cobre de novo) um retângulo. */
    fog: Record<string, FogOp[]>;
    /** Grade por mapa (só existe se estiver ligada). */
    grids?: Record<string, Grid>;
    /** Objetos do mestre por mapa (imagens, notas, desenhos). Os jogadores só recebem os visíveis. */
    objects?: Record<string, MapObj[]>;
    /** Último ponto marcado no mapa: `n` sobe a cada ping para os clientes notarem um novo. */
    ping?: { x: number; y: number; by: string; n: number } };
  ep: { serie: number; missao: number; episodio: number };
  media: Media;
};
export { fogShows, type FogOp } from "./fog";
/** Recorte do mapa em % de cada borda. */
export type Crop = { l: number; t: number; r: number; b: number };
export type Sound = { name: string; url: string };
/** Som da mesa, controlado pelo mestre e tocado no navegador de todos. */
export type Media = { track: number; on: boolean; at: number; pos: number; loop: boolean; fade: boolean; vol: number; amb: Record<string, { on: boolean; vol: number }>; tracks: Sound[]; sfx: Sound[]; /** Atmosferas enviadas pelo mestre: tocam em loop; o estado fica em amb[ambKey(url)]. */ ambs?: Sound[]; fx?: { url: string; n: number } };
/** NPC ou item da campanha. `notes` são observações só do mestre (nunca vão para os jogadores). */
export type LibItem = { id: number; tab: "npcs" | "itens"; name: string; meta: string; el: string | null; vis: "gm" | "all" | "user"; peer: number | null; img: string | null; notes: string };
export type CampData = {
  synopsis: string; cover: number | null; tags: string[]; format: "serie" | "missao" | "avulso"; nex: number; maxPlayers: number; rating: string;
  firstMission: string; rules: { approval: boolean; autoRoll: boolean; publicRolls: boolean; showBars: boolean; voice: boolean; optional: boolean }; optional: string; els: string[];
  firstDate: string; firstTime: string; freq: string; vis: "privada" | "publica";
};
export type Msg = { id: number; userId: number | null; who: string; scope: "all" | "priv" | "gm"; peer: number | null; kind: "chat" | "roll" | "system"; text: string; payload: RollResult | null; at: string };
export type Clue = { id: number; kind: "principal" | "complementar" | "nota"; text: string; by: string | null; vis: "all" | "gm" | "user"; peer: number | null };
export type MemberView = {
  userId: number; username: string; online: boolean; sheetId: number | null;
  sheet: { name: string; classe: string; nex: number; origem: string; portrait: Portrait; bars: { pv: number; pe: number; san: number; max: { pv: number; pe: number; san: number } } | null; full: Sheet | null } | null;
};
export type TableView = {
  id: number; name: string; code: string; data: CampData; isMaster: boolean; me: User; ownerId: number; ownerName: string;
  members: MemberView[]; state: TableState; messages: Msg[]; clues: Clue[]; hiddenClues: number; threats: string[]; onlineIds: number[]; library: LibItem[];
  /** Ameaças personalizadas do acervo do mestre (vazio para jogadores). */
  custom: Threat[];
  rev: number;
};

export const defaultState = (): TableState => ({
  tokens: [], combat: { active: false, round: 1, turn: 0, order: [] }, scene: { hidden: false, map: "/img/mapas/mapa-1.png", presence: null, maps: [], crops: {}, fog: {} }, ep: { serie: 1, missao: 1, episodio: 1 },
  media: { track: 0, on: false, at: 0, pos: 0, loop: true, fade: true, vol: 70, amb: {}, tracks: [], sfx: [], ambs: [], fx: { url: "", n: 0 } },
});
export const defaultCampData = (): CampData => ({
  synopsis: "", cover: null, tags: [], format: "serie", nex: 5, maxPlayers: 4, rating: "16+", firstMission: "",
  rules: { approval: true, autoRoll: true, publicRolls: true, showBars: false, voice: true, optional: false }, optional: "", els: [], firstDate: "", firstTime: "20:00", freq: "Semanal", vis: "privada",
});

type CampRow = { id: number; owner_id: number; name: string; code: string; data: string; state: string; rev: number };
/** Comandos que apagam uma campanha e tudo o que depende dela (não conta com chaves estrangeiras ligadas no banco). */
export const campaignDeletes = (id: number) => [
  ...["messages", "clues", "campaign_threats", "invites", "library", "presence", "members"].map((t) => ({ sql: `DELETE FROM ${t} WHERE campaign_id = ?`, args: [id] as unknown[] })),
  { sql: "DELETE FROM campaigns WHERE id = ?", args: [id] as unknown[] },
];
export class HttpError extends Error { constructor(public status: number, msg: string) { super(msg); } }
export class Conflict extends Error { constructor() { super("Conflito de revisão."); } }

export async function loadCampaign(id: number): Promise<{ row: CampRow; data: CampData; state: TableState; rev: number }> {
  const row = await get<CampRow>("SELECT * FROM campaigns WHERE id = ?", id);
  if (!row) throw new HttpError(404, "Campanha não encontrada.");
  const data = { ...defaultCampData(), ...JSON.parse(row.data) } as CampData;
  data.rules = { ...defaultCampData().rules, ...data.rules };
  const st = JSON.parse(row.state);
  const state: TableState = { ...defaultState(), ...st, combat: { ...defaultState().combat, ...st.combat }, scene: { ...defaultState().scene, ...st.scene }, ep: { ...defaultState().ep, ...st.ep }, media: { ...defaultState().media, ...st.media } };
  return { row, data, state, rev: row.rev ?? 0 };
}
const saveState = async (id: number, state: TableState, rev: number) => {
  const result = await run("UPDATE campaigns SET state = ?, rev = rev + 1 WHERE id = ? AND rev = ?", JSON.stringify(state), id, rev);
  if (result.changes === 0) throw new Conflict();
  publishCampaignChange(id, rev + 1);
  return result;
};

export async function bump(id: number): Promise<number> {
  await run("UPDATE campaigns SET rev = rev + 1 WHERE id = ?", id);
  const rev = (await get<{ rev: number }>("SELECT rev FROM campaigns WHERE id = ?", id))?.rev ?? 0;
  publishCampaignChange(id, rev);
  return rev;
}

/** Janela em que um participante conta como online. O polling com socket é de 10s: sobra margem para uma batida perdida. */
export const PRESENCE_WINDOW = 30_000;

export async function online(cid: number): Promise<number[]> {
  const now = Date.now();
  const rows = await all<{ user_id: number }>("SELECT user_id FROM presence WHERE campaign_id = ? AND seen_at >= ?", cid, now - PRESENCE_WINDOW);
  return rows.map((r) => r.user_id);
}

/** Papel do usuário na campanha (ou erro 403). */
export async function roleOf(row: CampRow, userId: number): Promise<"master" | "player"> {
  if (row.owner_id === userId) return "master";
  const m = await get("SELECT 1 FROM members WHERE campaign_id = ? AND user_id = ?", row.id, userId);
  if (!m) throw new HttpError(403, "Você não participa desta campanha.");
  return "player";
}

type MemberRow = { user_id: number; username: string; sheet_id: number | null; sdata: string | null };
const memberRows = async (cid: number) =>
  await all<MemberRow>(`SELECT m.user_id, u.username, m.sheet_id, s.data AS sdata FROM members m JOIN users u ON u.id = m.user_id
                LEFT JOIN sheets s ON s.id = m.sheet_id WHERE m.campaign_id = ? ORDER BY m.joined_at`, cid);

async function membersFor(cid: number, data: CampData, viewerId: number, isMaster: boolean): Promise<MemberView[]> {
  const on = await online(cid);
  return (await memberRows(cid)).map((m) => {
    let sheet: MemberView["sheet"] = null;
    if (m.sdata) {
      const s = normalizeSheet(JSON.parse(m.sdata), m.username);
      const own = isMaster || m.user_id === viewerId;
      const r = currentRes(s);
      sheet = { name: s.name || "Agente sem nome", classe: s.classe, nex: s.nex, origem: s.origem, portrait: s.portrait,
        bars: own || data.rules.showBars ? { pv: r.pv, pe: r.pe, san: r.san, max: r.max } : null, full: own ? s : null };
    }
    return { userId: m.user_id, username: m.username, online: on.includes(m.user_id), sheetId: m.sheet_id, sheet };
  });
}

function stateFor(state: TableState, isMaster: boolean): TableState {
  if (isMaster) return state;
  if (state.scene.hidden) return { ...state, tokens: [], scene: { ...state.scene, map: null, maps: [], crops: {}, fog: {}, grids: undefined, ping: undefined, objects: undefined }, combat: { ...state.combat, order: [] } };
  // sob a névoa o jogador não recebe os NPCs/ameaças (nem na iniciativa); os agentes sempre aparecem
  const ops = state.scene.map ? state.scene.fog[state.scene.map] : undefined;
  const tokens = state.tokens.filter((t) => t.kind === "pc" || fogShows(ops, t.x, t.y));
  const seen = new Set(tokens.map((t) => t.id));
  return { ...state, tokens: tokens.map((t) => (t.kind === "npc" ? { ...t, pv: undefined, pvMax: undefined, def: undefined } : t)),
    combat: { ...state.combat, order: state.combat.order.filter((o) => seen.has(o.tokenId)) }, scene: { ...state.scene, fog: ops && state.scene.map ? { [state.scene.map]: ops } : {}, objects: state.scene.map && state.scene.objects?.[state.scene.map] ? { [state.scene.map]: objectsFor(state.scene.objects[state.scene.map], false) } : undefined } };
}

type MsgRow = { id: number; user_id: number | null; who: string; scope: Msg["scope"]; peer: number | null; kind: Msg["kind"]; text: string; payload: string | null; created_at: string };
const toMsg = (r: MsgRow): Msg => ({ id: r.id, userId: r.user_id, who: r.who, scope: r.scope, peer: r.peer, kind: r.kind, text: r.text, payload: r.payload ? JSON.parse(r.payload) : null, at: r.created_at });
const canSeeMsg = (m: Msg, userId: number, isMaster: boolean) => m.scope === "all" || isMaster || (m.scope === "priv" && m.peer === userId);

type ClueRow = { id: number; kind: Clue["kind"]; text: string; by_name: string | null; vis: Clue["vis"]; peer: number | null };
async function cluesFor(cid: number, userId: number, isMaster: boolean) {
  const rows = (await all<ClueRow>("SELECT id, kind, text, by_name, vis, peer FROM clues WHERE campaign_id = ? ORDER BY id", cid))
    .map((c): Clue => ({ id: c.id, kind: c.kind, text: c.text, by: c.by_name, vis: c.vis, peer: c.peer }));
  if (isMaster) return { clues: rows, hiddenClues: 0 };
  const clues = rows.filter((c) => c.vis === "all" || (c.vis === "user" && c.peer === userId));
  return { clues, hiddenClues: rows.filter((c) => c.kind !== "nota").length - clues.filter((c) => c.kind !== "nota").length };
}

const libraryOf = async (cid: number) => await all<LibItem>("SELECT id, tab, name, meta, el, vis, peer, img, notes FROM library WHERE campaign_id = ? ORDER BY id", cid);
/** O mestre vê tudo; o jogador só o que foi mostrado/entregue a ele, sem as observações do mestre. */
const libraryFor = (lib: LibItem[], userId: number, isMaster: boolean): LibItem[] =>
  isMaster ? lib : lib.filter((l) => l.vis === "all" || (l.vis === "user" && l.peer === userId)).map((l) => ({ ...l, notes: "" }));

export async function tableView(cid: number, user: User): Promise<TableView & { rev: number }> {
  const { row, data, state, rev } = await loadCampaign(cid);
  const isMaster = (await roleOf(row, user.id)) === "master";
  const owner = await get<{ username: string }>("SELECT username FROM users WHERE id = ?", row.owner_id);
  const msgs = (await all<MsgRow>("SELECT * FROM (SELECT * FROM messages WHERE campaign_id = ? ORDER BY id DESC LIMIT 300) ORDER BY id", cid))
    .map(toMsg).filter((m) => canSeeMsg(m, user.id, isMaster));
  const threats = (await all<{ threat: string }>("SELECT threat FROM campaign_threats WHERE campaign_id = ?", cid)).map((t) => t.threat);
  return { id: row.id, name: row.name, code: row.code, data, isMaster, me: user, ownerId: row.owner_id, ownerName: owner!.username,
    members: await membersFor(cid, data, user.id, isMaster), state: stateFor(state, isMaster), messages: msgs, ...(await cluesFor(cid, user.id, isMaster)), threats, onlineIds: await online(cid), library: libraryFor(await libraryOf(cid), user.id, isMaster), 
    // ameaças do acervo desta campanha (ou sem campanha); as que já têm token na mesa entram de qualquer jeito
    custom: isMaster ? (await vaultOf(row.owner_id, "ameaca")).filter((it) => inCamp(it, cid) || state.tokens.some((t) => t.threat === customKey(it.id))).map(toThreat) : [], rev };
}

// ---------- Revisão ----------
export async function pushState(cid: number, _state: TableState) { await bump(cid); }
export async function pushMembers(cid: number) { await bump(cid); }
export async function pushClues(cid: number) { await bump(cid); }
export async function pushLibrary(cid: number) { await bump(cid); }

async function addMsg(cid: number, m: Omit<Msg, "id" | "at">) {
  const info = await run("INSERT INTO messages (campaign_id, user_id, who, scope, peer, kind, text, payload) VALUES (?,?,?,?,?,?,?,?)",
    cid, m.userId, m.who, m.scope, m.peer, m.kind, m.text, m.payload ? JSON.stringify(m.payload) : null);
  const msg = toMsg((await get<MsgRow>("SELECT * FROM messages WHERE id = ?", info.lastId))!);
  await bump(cid);
  return msg;
}
const system = async (cid: number, text: string) => await addMsg(cid, { userId: null, who: "Sistema", scope: "all", peer: null, kind: "system", text, payload: null });

// ---------- Ações ----------
const newId = () => randomBytes(5).toString("hex");
const clamp = (v: unknown, a: number, b: number) => Math.max(a, Math.min(b, Number(v) || 0));
const str = (v: unknown, max = 2000) => String(v ?? "").trim().slice(0, max);

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function runAction(cid: number, user: User, a: any): Promise<unknown> {
  const { row, data, state, rev } = await loadCampaign(cid);
  const isMaster = (await roleOf(row, user.id)) === "master";
  const master = () => { if (!isMaster) throw new HttpError(403, "Só o mestre pode fazer isso."); };
  const mine = (await memberRows(cid)).find((m) => m.user_id === user.id);
  const mySheet = mine?.sdata ? normalizeSheet(JSON.parse(mine.sdata), user.username) : null;
  const myName = isMaster ? "Mestre" : mySheet?.name || user.username;
  const commit = async () => { await saveState(cid, state, rev); };
  const token = (id: string) => { const t = state.tokens.find((x) => x.id === id); if (!t) throw new HttpError(404, "Token não encontrado."); return t; };
  const canEdit = (t: Token) => isMaster || (t.kind === "pc" && t.userId === user.id);
  /** Cria um NPC na biblioteca da campanha; nomes repetidos ganham número ("NPC 2"). */
  const newNpc = async (base: string, img: string | null, number = true) => {
    const names = (await all<{ name: string }>("SELECT name FROM library WHERE campaign_id = ? AND tab = 'npcs'", cid)).map((r) => r.name);
    let name = base, i = 1;
    while (number && names.includes(name)) name = base + " " + ++i;
    const info = await run("INSERT INTO library (campaign_id, tab, name, meta, img, notes) VALUES (?,?,?,?,?,?)", cid, "npcs", name, "", img, "");
    await pushLibrary(cid);
    return { id: info.lastId, name, img };
  };
  let customs: Threat[] | null = null;
  const custom = async () => (customs ??= await customThreats(row.owner_id));

  switch (a?.type) {
    case "chat": {
      const text = str(a.text, 1000);
      if (!text) throw new HttpError(400, "Mensagem vazia.");
      if (a.channel === "priv") {
        const peer = isMaster ? Number(a.peer) : user.id;
        if (!(await memberRows(cid)).some((m) => m.user_id === peer)) throw new HttpError(400, "Jogador inválido.");
        return addMsg(cid, { userId: user.id, who: myName, scope: "priv", peer, kind: "chat", text, payload: null });
      }
      return addMsg(cid, { userId: user.id, who: myName, scope: "all", peer: null, kind: "chat", text, payload: null });
    }
    case "roll": {
      const kind = a.kind === "test" ? "test" : "sum";
      const res = rollDice(str(a.label, 80) || "Rolagem", str(a.expr, 20), kind);
      if (!res) throw new HttpError(400, "Expressão de dados inválida.");
      res.who = str(a.as, 60) && isMaster ? str(a.as, 60) : myName;
      const hidden = isMaster && !!a.hidden;
      const scope: Msg["scope"] = hidden ? "gm" : !isMaster && !data.rules.publicRolls ? "priv" : "all";
      addMsg(cid, { userId: user.id, who: res.who + (hidden ? " · oculta" : ""), scope, peer: scope === "priv" ? user.id : null, kind: "roll", text: rollText(res), payload: res });
      return res;
    }
    case "token.add": {
      if (a.kind === "npc") {
        master();
        // ameaça do livro (nome), ameaça do acervo do mestre (id) ou NPC solto (nome + imagem enviada)
        const th = a.custom ? (await custom()).find((c) => c.custom === Number(a.custom)) ?? null : a.threat ? findThreat(String(a.threat)) : null;
        if ((a.custom || a.threat) && !th) throw new HttpError(404, "Ameaça não encontrada.");
        const key = th ? (th.custom ? customKey(th.custom) : th.name) : undefined;
        const n = state.tokens.filter((t) => t.threat && t.threat === key).length;
        const cut = !!th && !th.custom && CUTOUT.has(th.slug);
        // NPC solto: fica ligado a um registro da aba NPCs (o indicado, ou um novo), para o mestre editar imagem e observações.
        let lib: { id: number; name: string; img: string | null } | undefined;
        if (!th) {
          lib = a.lib ? await get<typeof lib>("SELECT id, name, img FROM library WHERE id = ? AND campaign_id = ? AND tab = 'npcs'", Number(a.lib), cid) : undefined;
          if (!lib) lib = await newNpc(str(a.name, 40) || "NPC", fileUrl(a.img));
        }
        if (a.lib && lib) {
          const linked = state.tokens.filter((t) => t.kind === "npc" && t.lib === lib!.id);
          if (linked.length && a.allowDuplicate !== true) return { lib: lib.id, id: linked[0].id, existing: true };
        }
        const linkedCount = lib ? state.tokens.filter((t) => t.kind === "npc" && t.lib === lib!.id).length : 0;
        const suffix = linkedCount ? " " + (linkedCount + 1) : "";
        const npcName = lib ? lib.name.slice(0, 40 - suffix.length) + suffix : "";
        state.tokens.push({ id: newId(), kind: "npc", name: th ? th.name + (n ? " " + (n + 1) : "") : npcName, threat: key, el: th?.el, img: th ? th.img : lib!.img, lib: lib?.id,
          shape: cut ? "free" : "circle", cut, size: (th && (SIZE_TOKEN[th.size] as Token["size"])) || "m", x: a.x === undefined ? 60 + Math.random() * 20 : clamp(a.x, 2, 98), y: a.y === undefined ? 30 + Math.random() * 30 : clamp(a.y, 2, 98), rings: [], pv: th?.pv, pvMax: th?.pv, def: th?.def });
      } else {
        if (isMaster) throw new HttpError(400, "O mestre não tem token de agente.");
        if (state.tokens.some((t) => t.kind === "pc" && t.userId === user.id)) throw new HttpError(400, "Seu token já está no mapa.");
        state.tokens.push({ id: newId(), kind: "pc", name: mySheet?.name || user.username, userId: user.id, sheetId: mine?.sheet_id ?? undefined,
          img: portraitUrl(mySheet?.portrait ?? null), shape: "circle", size: "m", x: 35 + Math.random() * 20, y: 55 + Math.random() * 20, rings: [] });
      }
      if (state.combat.active) {
        const added = state.tokens[state.tokens.length - 1];
        const currentId = state.combat.order[state.combat.turn]?.tokenId;
        let expr = "1d20";
        if (added.kind === "pc") {
          const member = (await memberRows(cid)).find((m) => m.user_id === added.userId);
          if (member?.sdata) expr = compute(normalizeSheet(JSON.parse(member.sdata))).skill("Iniciativa").expr;
        } else if (added.threat) {
          const threat = resolveThreat(added.threat, await custom());
          expr = threatExpr(threat?.skills[1] || "") || expr;
        }
        const roll = rollDice("Iniciativa", expr, "test")!;
        state.combat.order = [...state.combat.order, { tokenId: added.id, name: added.name, init: roll.total, kind: added.kind }].sort((a, b) => b.init - a.init);
        const currentTurn = currentId ? state.combat.order.findIndex((entry) => entry.tokenId === currentId) : -1;
        state.combat.turn = currentTurn >= 0 ? currentTurn : 0;
      }
      commit();
      return { lib: state.tokens[state.tokens.length - 1].lib ?? null };
    }
    case "token.npc": {
      // Garante que um token de NPC antigo (sem registro) tenha o seu registro na aba NPCs.
      master();
      const t = token(String(a.id));
      if (t.kind !== "npc" || t.threat) throw new HttpError(400, "Este token não é um NPC.");
      if (!t.lib || !(await get("SELECT 1 FROM library WHERE id = ? AND campaign_id = ?", t.lib, cid))) { t.lib = (await newNpc(t.name, t.img ?? null, false)).id; await commit(); }
      return { lib: t.lib };
    }
    case "token.move": {
      const t = token(String(a.id));
      if (!canEdit(t)) throw new HttpError(403, "Só o mestre move este token.");
      t.x = clamp(a.x, 2, 98); t.y = clamp(a.y, 2, 98);
      return commit();
    }
    case "token.update": {
      const t = token(String(a.id));
      if (!canEdit(t)) throw new HttpError(403, "Você não pode editar este token.");
      const p = a.patch || {};
      if (p.shape === "circle" || p.shape === "square" || p.shape === "free") t.shape = p.shape;
      if (["s", "m", "l", "xl"].includes(p.size)) t.size = p.size;
      if (isMaster) {
        if (Array.isArray(p.rings)) t.rings = p.rings.slice(0, 8).map((r: any) => ({ t: r.t === "buff" ? "buff" : "debuff", l: str(r.l, 24) })).filter((r: Ring) => r.l);
        if (p.name !== undefined) { t.name = str(p.name, 40) || t.name; if (t.lib) { await run("UPDATE library SET name = ? WHERE id = ? AND campaign_id = ?", t.name, t.lib, cid); await pushLibrary(cid); } }
        if (p.pvMax !== undefined && t.kind === "npc") { t.pvMax = clamp(p.pvMax, 1, 99999); t.pv = Math.min(t.pv ?? t.pvMax, t.pvMax); }
        if (p.pv !== undefined && t.kind === "npc") t.pv = clamp(p.pv, 0, t.pvMax ?? 9999);
      }
      return commit();
    }
    case "token.remove": {
      const t = token(String(a.id));
      if (!canEdit(t)) throw new HttpError(403, "Você não pode remover este token.");
      state.tokens = state.tokens.filter((x) => x.id !== t.id);
      state.combat.order = state.combat.order.filter((o) => o.tokenId !== t.id);
      state.combat.turn = Math.min(state.combat.turn, Math.max(0, state.combat.order.length - 1));
      return commit();
    }
    case "combat.init": {
      master();
      const members = await memberRows(cid);
      const combatCustoms = await custom();
      const lines: string[] = [];
      state.combat.order = state.tokens.map((t) => {
        let expr: string | null = "1d20";
        if (t.kind === "pc") { const m = members.find((x) => x.user_id === t.userId); if (m?.sdata) expr = compute(normalizeSheet(JSON.parse(m.sdata))).skill("Iniciativa").expr; }
        else if (t.threat) expr = threatExpr(resolveThreat(t.threat, combatCustoms)?.skills[1] || "") || "1d20";
        const r = rollDice("Iniciativa", expr!, "test")!;
        if (t.kind === "pc") lines.push(`${t.name} ${r.total}`);
        return { tokenId: t.id, name: t.name, init: r.total, kind: t.kind };
      }).sort((x, y) => y.init - x.init);
      state.combat.active = true; state.combat.round = 1; state.combat.turn = 0;
      commit();
      return system(cid, "Combate iniciado. Iniciativa dos agentes: " + (lines.join(" · ") || "ninguém no mapa") + ".");
    }
    case "combat.next": {
      master();
      if (!state.combat.order.length) throw new HttpError(400, "Role a iniciativa primeiro.");
      state.combat.turn++;
      if (state.combat.turn >= state.combat.order.length) { state.combat.turn = 0; state.combat.round++; }
      return commit();
    }
    case "combat.end": {
      master();
      state.combat = { active: false, round: 1, turn: 0, order: [] };
      commit();
      return system(cid, "Combate encerrado.");
    }
    case "scene": {
      master();
      if (typeof a.hidden === "boolean") state.scene.hidden = a.hidden;
      if (a.map !== undefined) state.scene.map = a.map ? str(a.map, 200) : null;
      if (a.presence !== undefined) state.scene.presence = a.presence ? str(a.presence, 20) : null;
      if (a.addMap && str(a.addMap.src, 200)) { state.scene.maps = [...state.scene.maps, { src: str(a.addMap.src, 200), name: str(a.addMap.name, 40) || "Mapa enviado" }].slice(-12); state.scene.map = str(a.addMap.src, 200); }
      if (a.fog && state.scene.map) {
        const key = state.scene.map, f = a.fog, cur = state.scene.fog[key];
        if (f.on === true && !cur) state.scene.fog[key] = [];
        if (f.on === false) delete state.scene.fog[key];
        if (f.clear) state.scene.fog[key] = [];
        if (f.undo && cur) state.scene.fog[key] = cur.slice(0, -1);
        if (f.all) state.scene.fog[key] = [{ x: 0, y: 0, w: 100, h: 100 }];
        if (f.add) {
          const o = cleanOp(f.add);
          if (o) state.scene.fog[key] = [...(state.scene.fog[key] || []), o].slice(-FOG_MAX);
        }
      }
      if (a.grid !== undefined && state.scene.map) {
        const key = state.scene.map, grids = (state.scene.grids ??= {}), g = a.grid === null ? null : cleanGrid(a.grid);
        if (g) grids[key] = g; else if (a.grid === null) delete grids[key];
      }
      if (a.rotate && state.scene.map) {
        // gira 90° no sentido horário: o ponto (x, y) vai para (100 − y, x); tokens, névoa e recorte acompanham o mapa
        const key = state.scene.map, rots = (state.scene.rots ??= {});
        rots[key] = ((rots[key] || 0) + 90) % 360;
        if (!rots[key]) delete rots[key];
        for (const t of state.tokens) { const x = t.x; t.x = 100 - t.y; t.y = x; }
        const fog = state.scene.fog[key];
        if (fog) state.scene.fog[key] = fog.map(rotateOp);
        const grid = state.scene.grids?.[key];
        if (grid) state.scene.grids![key] = rotateGrid(grid);
        const objs = state.scene.objects?.[key];
        if (objs) state.scene.objects![key] = objs.map(rotateObj);
        const c = state.scene.crops[key];
        if (c) state.scene.crops[key] = { t: c.l, r: c.t, b: c.r, l: c.b };
      }
      if (a.crop !== undefined && state.scene.map) {
        const c = a.crop, key = state.scene.map;
        if (!c) delete state.scene.crops[key];
        else {
          const k: Crop = { l: clamp(c.l, 0, 90), t: clamp(c.t, 0, 90), r: clamp(c.r, 0, 90), b: clamp(c.b, 0, 90) };
          if (k.l + k.r <= 92 && k.t + k.b <= 92) state.scene.crops[key] = k;
        }
      }
      return commit();
    }
    case "media": {
      // Som da mesa: o mestre controla, todos ouvem.
      master();
      const m = state.media;
      const total = 3 + m.tracks.length;
      if (a.play !== undefined) { m.track = clamp(a.play, 0, total - 1); m.on = true; m.pos = Math.max(0, Number(a.pos) || 0); m.at = Date.now(); }
      if (a.pause !== undefined) { m.on = false; m.pos = Math.max(0, Number(a.pause) || 0); }
      if (typeof a.loop === "boolean") m.loop = a.loop;
      if (typeof a.fade === "boolean") m.fade = a.fade;
      if (a.vol !== undefined) m.vol = clamp(a.vol, 0, 100);
      if (a.amb && typeof a.amb.id === "string") {
        const id = str(a.amb.id, 20), cur = m.amb[id] || { on: false, vol: 40 };
        m.amb = { ...m.amb, [id]: { on: typeof a.amb.on === "boolean" ? a.amb.on : cur.on, vol: a.amb.vol !== undefined ? clamp(a.amb.vol, 0, 100) : cur.vol } };
      }
      const snd = (x: any): Sound | null => (x && /^\/api\/files\/\d+$/.test(String(x.url)) ? { name: str(x.name, 40) || "Som", url: String(x.url) } : null);
      if (a.addTrack && snd(a.addTrack)) m.tracks = [...m.tracks, snd(a.addTrack)!].slice(-12);
      if (a.addSfx && snd(a.addSfx)) m.sfx = [...m.sfx, snd(a.addSfx)!].slice(-24);
      if (a.addAmb && snd(a.addAmb) && !(m.ambs ?? []).some((x) => x.url === a.addAmb.url)) m.ambs = [...(m.ambs ?? []), snd(a.addAmb)!].slice(-12);
      if (a.delAmb !== undefined) {
        const gone = (m.ambs ?? [])[Number(a.delAmb)];
        if (gone) { m.ambs = (m.ambs ?? []).filter((x) => x !== gone); const rest = { ...m.amb }; delete rest[ambKey(gone.url)]; m.amb = rest; }
      }
      if (a.delSfx !== undefined) m.sfx = m.sfx.filter((_, i) => i !== Number(a.delSfx));
      if (a.sfx !== undefined) { const fx = m.sfx[Number(a.sfx)]; if (fx) { m.fx = { url: fx.url, n: (m.fx?.n ?? 0) + 1 }; await commit(); } return; }
      return commit();
    }
    case "lib.add": {
      master();
      const tab = a.tab === "itens" ? "itens" : "npcs";
      const name = str(a.name, 60);
      if (!name) throw new HttpError(400, "Dê um nome.");
      await run("INSERT INTO library (campaign_id, tab, name, meta, el, img, notes) VALUES (?,?,?,?,?,?,?)", cid, tab, name, str(a.meta, 2000), a.el ? str(a.el, 20) : null, fileUrl(a.img), str(a.notes, 4000));
      return await pushLibrary(cid);
    }
    case "lib.update": {
      master();
      const name = str(a.name, 60);
      if (!name) throw new HttpError(400, "Dê um nome.");
      const info = await run("UPDATE library SET name = ?, meta = ?, img = ?, notes = ? WHERE id = ? AND campaign_id = ?", name, str(a.meta, 2000), fileUrl(a.img), str(a.notes, 4000), Number(a.id), cid);
      if (!info.changes) throw new HttpError(404, "Não encontrado.");
      // tokens ligados a este NPC acompanham nome e imagem
      const linked = state.tokens.filter((t) => t.lib === Number(a.id));
      if (linked.length) { for (const t of linked) { t.name = name.slice(0, 40); t.img = fileUrl(a.img); if (!t.img && t.shape === "free") t.shape = "circle"; } await commit(); }
      return await pushLibrary(cid);
    }
    case "lib.show": {
      // Mostra um NPC / entrega um item para todos, para um jogador, ou oculta de novo.
      master();
      const it = await get<{ id: number; tab: string; name: string }>("SELECT id, tab, name FROM library WHERE id = ? AND campaign_id = ?", Number(a.id), cid);
      if (!it) throw new HttpError(404, "Não encontrado.");
      const vis = a.vis === "user" ? "user" : a.vis === "gm" ? "gm" : "all";
      const peer = vis === "user" ? Number(a.peer) : null;
      const who = peer ? (await memberRows(cid)).find((m) => m.user_id === peer) : null;
      if (vis === "user" && !who) throw new HttpError(400, "Jogador inválido.");
      await run("UPDATE library SET vis = ?, peer = ? WHERE id = ?", vis, peer, it.id);
      await pushLibrary(cid);
      const verb = it.tab === "itens" ? "entregou" : "mostrou";
      if (vis === "all") system(cid, `O mestre ${verb} ${it.name} para todos.`);
      if (vis === "user" && peer) addMsg(cid, { userId: null, who: "Sistema", scope: "priv", peer, kind: "system", text: `O mestre ${verb} ${it.name} só para você.`, payload: null });
      return;
    }
    case "lib.remove": {
      master();
      await run("DELETE FROM library WHERE id = ? AND campaign_id = ?", Number(a.id), cid);
      return await pushLibrary(cid);
    }
    case "episode": {
      master();
      for (const k of ["serie", "missao", "episodio"] as const) if (a[k] !== undefined) state.ep[k] = clamp(a[k], 1, 999);
      return commit();
    }
    case "episode.end": {
      master();
      const n = state.ep.episodio;
      state.ep.episodio++; state.combat = { active: false, round: 1, turn: 0, order: [] };
      commit();
      return system(cid, `Episódio ${n} encerrado pelo mestre. Até a próxima sessão!`);
    }
    case "clue.add": {
      const text = str(a.text, 1000);
      if (!text) throw new HttpError(400, "Escreva a pista.");
      const kind = isMaster && (a.kind === "principal" || a.kind === "complementar") ? a.kind : "nota";
      const vis = isMaster && kind !== "nota" ? (a.vis === "all" ? "all" : "gm") : "all";
      await run("INSERT INTO clues (campaign_id, kind, text, by_name, vis) VALUES (?,?,?,?,?)", cid, kind, text, myName, vis);
      return await pushClues(cid);
    }
    case "clue.reveal": {
      master();
      const vis = a.vis === "user" ? "user" : a.vis === "gm" ? "gm" : "all";
      const peer = vis === "user" ? Number(a.peer) : null;
      const by = vis === "gm" ? null : str(a.by, 60) || null;
      await run("UPDATE clues SET vis = ?, peer = ?, by_name = COALESCE(?, by_name) WHERE id = ? AND campaign_id = ?", vis, peer, by, Number(a.id), cid);
      await pushClues(cid);
      if (vis === "user" && peer) addMsg(cid, { userId: null, who: "Sistema", scope: "priv", peer, kind: "system", text: "O mestre revelou uma pista só para você. Veja em Pistas.", payload: null });
      if (vis === "all") system(cid, "O mestre revelou uma pista para todos. Veja em Pistas.");
      return;
    }
    case "clue.remove": {
      const c = await get<{ kind: string; by_name: string }>("SELECT kind, by_name FROM clues WHERE id = ? AND campaign_id = ?", Number(a.id), cid);
      if (!c) return;
      if (!isMaster && !(c.kind === "nota" && c.by_name === myName)) throw new HttpError(403, "Você não pode apagar isto.");
      await run("DELETE FROM clues WHERE id = ?", Number(a.id));
      return await pushClues(cid);
    }
    case "obj": {
      // Objetos do mapa atual: pôr, mover, redimensionar, mostrar/ocultar, apagar (só o mestre)
      master();
      const key = state.scene.map;
      if (!key) return;
      const all = (state.scene.objects ??= {}), cur = all[key] || [];
      const next = applyObjOp(cur, a.op, () => randomBytes(4).toString("hex"));
      if (next === cur) return;
      if (next.length) all[key] = next; else delete all[key];
      await commit();
      return;
    }
    case "ping": {
      // Marca um ponto do mapa para todos (qualquer participante).
      if (!isMaster && !mine) throw new HttpError(403, "Você não está nesta mesa.");
      if (state.scene.hidden && !isMaster) return;
      const r1 = (v: unknown) => Math.round(clamp(v, 0, 100) * 10) / 10;
      state.scene.ping = { x: r1(a.x), y: r1(a.y), by: str(myName, 40), n: (state.scene.ping?.n ?? 0) + 1 };
      await commit();
      return;
    }
    case "res": {
      // Altera PV/PE/SAN atuais de uma ficha da mesa (dono ou mestre).
      const m = (await memberRows(cid)).find((x) => x.sheet_id === Number(a.sheetId));
      if (!m || !m.sdata) throw new HttpError(404, "Ficha não está nesta mesa.");
      if (!isMaster && m.user_id !== user.id) throw new HttpError(403, "Esta ficha não é sua.");
      const s = normalizeSheet(JSON.parse(m.sdata));
      const k = a.k as "pv" | "pe" | "san";
      if (!["pv", "pe", "san"].includes(k)) throw new HttpError(400, "Recurso inválido.");
      s.cur[k] = clamp(a.v, 0, compute(s).max[k]);
      await run("UPDATE sheets SET data = ?, updated_at = datetime('now') WHERE id = ?", JSON.stringify(s), m.sheet_id);
      return await pushMembers(cid);
    }
    case "cast": {
      // Conjura um ritual da ficha: gasta PE e avisa a mesa.
      const m = (await memberRows(cid)).find((x) => x.sheet_id === Number(a.sheetId));
      if (!m || !m.sdata) throw new HttpError(404, "Ficha não está nesta mesa.");
      if (!isMaster && m.user_id !== user.id) throw new HttpError(403, "Esta ficha não é sua.");
      const s = normalizeSheet(JSON.parse(m.sdata));
      const r = s.rituais[Number(a.idx)];
      if (!r) throw new HttpError(404, "Ritual não encontrado.");
      const cost = [1, 3, 6, 10][r.circ - 1] ?? 1, pe = currentRes(s).pe;
      if (pe < cost) throw new HttpError(400, "PE insuficiente para conjurar.");
      s.cur.pe = pe - cost;
      await run("UPDATE sheets SET data = ?, updated_at = datetime('now') WHERE id = ?", JSON.stringify(s), m.sheet_id);
      await pushMembers(cid);
      return addMsg(cid, { userId: null, who: "Ritual · " + (r.el || "Sem elemento"), scope: "all", peer: null, kind: "system", text: `${s.name || m.username} conjurou ${r.nome || "um ritual"} (${r.circ}º círculo) · −${cost} PE`, payload: null });
    }
    case "sheet.pick": {
      if (isMaster) throw new HttpError(400, "O mestre não joga com ficha.");
      const sid = Number(a.sheetId);
      const sh = await get<{ data: string }>("SELECT data FROM sheets WHERE id = ? AND user_id = ?", sid, user.id);
      if (!sh) throw new HttpError(404, "Ficha não encontrada.");
      await run("UPDATE members SET sheet_id = ? WHERE campaign_id = ? AND user_id = ?", sid, cid, user.id);
      const s = normalizeSheet(JSON.parse(sh.data));
      const t = state.tokens.find((x) => x.kind === "pc" && x.userId === user.id);
      if (t) { t.name = s.name || user.username; t.sheetId = sid; t.img = portraitUrl(s.portrait); commit(); }
      pushMembers(cid);
      return system(cid, `${user.username} entrou na mesa com ${s.name || "um agente sem nome"}.`);
    }
    default:
      throw new HttpError(400, "Ação desconhecida.");
  }
}

export async function newCode(): Promise<string> {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (;;) {
    const code = Array.from(randomBytes(6), (b) => abc[b % abc.length]).join("");
    if (!(await get("SELECT 1 FROM campaigns WHERE code = ?", code))) return code;
  }
}
