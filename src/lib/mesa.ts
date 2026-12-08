// Lógica de servidor da mesa: o que cada participante enxerga e as ações em tempo real.
import { randomBytes } from "node:crypto";
import { db } from "./db";
import { online, publish } from "./bus";
import { compute, currentRes, normalizeSheet, rollDice, rollText, type RollResult, type Sheet } from "./rules";
import { CUTOUT, findThreat, SIZE_TOKEN, threatExpr, type Threat } from "./threats";
import { customKey, fileUrl, resolveThreat } from "./acervo";
import { customThreats } from "./vault";
import type { User } from "./auth";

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
    /** Névoa por mapa: se o mapa tem entrada aqui, começa todo coberto e cada operação revela (ou cobre de novo) um retângulo. */
    fog: Record<string, FogOp[]> };
  ep: { serie: number; missao: number; episodio: number };
  media: Media;
};
/** Retângulo da névoa em % do mapa. Sem `hide` revela; com `hide` cobre de novo. */
export type FogOp = { x: number; y: number; w: number; h: number; hide?: boolean;
  /** Formato: retângulo (padrão), "c" = círculo/elipse inscrito na caixa, "p" = traço livre (polígono em `pts`: x0,y0,x1,y1…). */
  s?: "c" | "p"; pts?: number[] };
const inFog = (o: FogOp, x: number, y: number) => {
  if (x < o.x || x > o.x + o.w || y < o.y || y > o.y + o.h) return false;
  if (o.s === "c") { const rx = o.w / 2, ry = o.h / 2; return rx > 0 && ry > 0 && ((x - o.x - rx) / rx) ** 2 + ((y - o.y - ry) / ry) ** 2 <= 1; }
  if (o.s === "p" && o.pts) {
    let inside = false; const p = o.pts;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > y) !== (p[j + 1] > y) && x < ((p[j] - p[i]) * (y - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) inside = !inside;
    return inside;
  }
  return true;
};
/** O ponto está visível para os jogadores? Vale a última operação que o contém; sem nenhuma, está coberto. */
export function fogShows(ops: FogOp[] | undefined, x: number, y: number) {
  if (!ops) return true;
  for (let i = ops.length - 1; i >= 0; i--) { const o = ops[i]; if (inFog(o, x, y)) return !o.hide; }
  return false;
}
/** Recorte do mapa em % de cada borda. */
export type Crop = { l: number; t: number; r: number; b: number };
export type Sound = { name: string; url: string };
/** Som da mesa, controlado pelo mestre e tocado no navegador de todos. */
export type Media = { track: number; on: boolean; at: number; pos: number; loop: boolean; fade: boolean; vol: number; amb: Record<string, { on: boolean; vol: number }>; tracks: Sound[]; sfx: Sound[] };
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
  sheet: { name: string; classe: string; nex: number; origem: string; portrait: number | null; bars: { pv: number; pe: number; san: number; max: { pv: number; pe: number; san: number } } | null; full: Sheet | null } | null;
};
export type TableView = {
  id: number; name: string; code: string; data: CampData; isMaster: boolean; me: User; ownerId: number; ownerName: string;
  members: MemberView[]; state: TableState; messages: Msg[]; clues: Clue[]; hiddenClues: number; threats: string[]; onlineIds: number[]; library: LibItem[];
  /** Ameaças personalizadas do acervo do mestre (vazio para jogadores). */
  custom: Threat[];
};

export const defaultState = (): TableState => ({
  tokens: [], combat: { active: false, round: 1, turn: 0, order: [] }, scene: { hidden: false, map: "/img/mapas/mapa-1.png", presence: null, maps: [], crops: {}, fog: {} }, ep: { serie: 1, missao: 1, episodio: 1 },
  media: { track: 0, on: false, at: 0, pos: 0, loop: true, fade: true, vol: 70, amb: {}, tracks: [], sfx: [] },
});
export const defaultCampData = (): CampData => ({
  synopsis: "", cover: null, tags: [], format: "serie", nex: 5, maxPlayers: 4, rating: "16+", firstMission: "",
  rules: { approval: true, autoRoll: true, publicRolls: true, showBars: false, voice: true, optional: false }, optional: "", els: [], firstDate: "", firstTime: "20:00", freq: "Semanal", vis: "privada",
});

type CampRow = { id: number; owner_id: number; name: string; code: string; data: string; state: string };
export class HttpError extends Error { constructor(public status: number, msg: string) { super(msg); } }

export function loadCampaign(id: number) {
  const row = db().prepare("SELECT * FROM campaigns WHERE id = ?").get(id) as CampRow | undefined;
  if (!row) throw new HttpError(404, "Campanha não encontrada.");
  const data = { ...defaultCampData(), ...JSON.parse(row.data) } as CampData;
  data.rules = { ...defaultCampData().rules, ...data.rules };
  const st = JSON.parse(row.state);
  const state: TableState = { ...defaultState(), ...st, combat: { ...defaultState().combat, ...st.combat }, scene: { ...defaultState().scene, ...st.scene }, ep: { ...defaultState().ep, ...st.ep }, media: { ...defaultState().media, ...st.media } };
  return { row, data, state };
}
const saveState = (id: number, state: TableState) => db().prepare("UPDATE campaigns SET state = ? WHERE id = ?").run(JSON.stringify(state), id);

/** Papel do usuário na campanha (ou erro 403). */
export function roleOf(row: CampRow, userId: number): "master" | "player" {
  if (row.owner_id === userId) return "master";
  const m = db().prepare("SELECT 1 FROM members WHERE campaign_id = ? AND user_id = ?").get(row.id, userId);
  if (!m) throw new HttpError(403, "Você não participa desta campanha.");
  return "player";
}

type MemberRow = { user_id: number; username: string; sheet_id: number | null; sdata: string | null };
const memberRows = (cid: number) =>
  db().prepare(`SELECT m.user_id, u.username, m.sheet_id, s.data AS sdata FROM members m JOIN users u ON u.id = m.user_id
                LEFT JOIN sheets s ON s.id = m.sheet_id WHERE m.campaign_id = ? ORDER BY m.joined_at`).all(cid) as MemberRow[];

function membersFor(cid: number, data: CampData, viewerId: number, isMaster: boolean): MemberView[] {
  const on = online(cid);
  return memberRows(cid).map((m) => {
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
  if (state.scene.hidden) return { ...state, tokens: [], scene: { ...state.scene, map: null, maps: [], crops: {}, fog: {} }, combat: { ...state.combat, order: [] } };
  // sob a névoa o jogador não recebe os NPCs/ameaças (nem na iniciativa); os agentes sempre aparecem
  const ops = state.scene.map ? state.scene.fog[state.scene.map] : undefined;
  const tokens = state.tokens.filter((t) => t.kind === "pc" || fogShows(ops, t.x, t.y));
  const seen = new Set(tokens.map((t) => t.id));
  return { ...state, tokens: tokens.map((t) => (t.kind === "npc" ? { ...t, pv: undefined, pvMax: undefined, def: undefined } : t)),
    combat: { ...state.combat, order: state.combat.order.filter((o) => seen.has(o.tokenId)) }, scene: { ...state.scene, fog: ops && state.scene.map ? { [state.scene.map]: ops } : {} } };
}

type MsgRow = { id: number; user_id: number | null; who: string; scope: Msg["scope"]; peer: number | null; kind: Msg["kind"]; text: string; payload: string | null; created_at: string };
const toMsg = (r: MsgRow): Msg => ({ id: r.id, userId: r.user_id, who: r.who, scope: r.scope, peer: r.peer, kind: r.kind, text: r.text, payload: r.payload ? JSON.parse(r.payload) : null, at: r.created_at });
const canSeeMsg = (m: Msg, userId: number, isMaster: boolean) => m.scope === "all" || isMaster || (m.scope === "priv" && m.peer === userId);

type ClueRow = { id: number; kind: Clue["kind"]; text: string; by_name: string | null; vis: Clue["vis"]; peer: number | null };
function cluesFor(cid: number, userId: number, isMaster: boolean) {
  const all = (db().prepare("SELECT id, kind, text, by_name, vis, peer FROM clues WHERE campaign_id = ? ORDER BY id").all(cid) as ClueRow[])
    .map((c): Clue => ({ id: c.id, kind: c.kind, text: c.text, by: c.by_name, vis: c.vis, peer: c.peer }));
  if (isMaster) return { clues: all, hiddenClues: 0 };
  const clues = all.filter((c) => c.vis === "all" || (c.vis === "user" && c.peer === userId));
  return { clues, hiddenClues: all.filter((c) => c.kind !== "nota").length - clues.filter((c) => c.kind !== "nota").length };
}

const libraryOf = (cid: number) => db().prepare("SELECT id, tab, name, meta, el, vis, peer, img, notes FROM library WHERE campaign_id = ? ORDER BY id").all(cid) as LibItem[];
/** O mestre vê tudo; o jogador só o que foi mostrado/entregue a ele, sem as observações do mestre. */
const libraryFor = (lib: LibItem[], userId: number, isMaster: boolean): LibItem[] =>
  isMaster ? lib : lib.filter((l) => l.vis === "all" || (l.vis === "user" && l.peer === userId)).map((l) => ({ ...l, notes: "" }));

export function tableView(cid: number, user: User): TableView {
  const { row, data, state } = loadCampaign(cid);
  const isMaster = roleOf(row, user.id) === "master";
  const owner = db().prepare("SELECT username FROM users WHERE id = ?").get(row.owner_id) as { username: string };
  const msgs = (db().prepare("SELECT * FROM (SELECT * FROM messages WHERE campaign_id = ? ORDER BY id DESC LIMIT 300) ORDER BY id").all(cid) as MsgRow[])
    .map(toMsg).filter((m) => canSeeMsg(m, user.id, isMaster));
  const threats = (db().prepare("SELECT threat FROM campaign_threats WHERE campaign_id = ?").all(cid) as { threat: string }[]).map((t) => t.threat);
  return { id: row.id, name: row.name, code: row.code, data, isMaster, me: user, ownerId: row.owner_id, ownerName: owner.username,
    members: membersFor(cid, data, user.id, isMaster), state: stateFor(state, isMaster), messages: msgs, ...cluesFor(cid, user.id, isMaster), threats, onlineIds: online(cid), library: libraryFor(libraryOf(cid), user.id, isMaster), custom: isMaster ? customThreats(row.owner_id) : [] };
}

// ---------- Eventos ----------
export function pushState(cid: number, state: TableState) { publish(cid, "state", (s) => stateFor(state, s.isMaster)); }
export function pushMembers(cid: number) { const { data } = loadCampaign(cid); publish(cid, "members", (s) => membersFor(cid, data, s.userId, s.isMaster)); }
export function pushClues(cid: number) { publish(cid, "clues", (s) => cluesFor(cid, s.userId, s.isMaster)); }
export function pushLibrary(cid: number) { const lib = libraryOf(cid); publish(cid, "library", (s) => libraryFor(lib, s.userId, s.isMaster)); }
export function pushPresence(cid: number) { const ids = online(cid); publish(cid, "presence", () => ids); }

function addMsg(cid: number, m: Omit<Msg, "id" | "at">) {
  const info = db().prepare("INSERT INTO messages (campaign_id, user_id, who, scope, peer, kind, text, payload) VALUES (?,?,?,?,?,?,?,?)")
    .run(cid, m.userId, m.who, m.scope, m.peer, m.kind, m.text, m.payload ? JSON.stringify(m.payload) : null);
  const msg = toMsg(db().prepare("SELECT * FROM messages WHERE id = ?").get(info.lastInsertRowid) as MsgRow);
  publish(cid, "msg", (s) => (canSeeMsg(msg, s.userId, s.isMaster) ? msg : null));
  return msg;
}
const system = (cid: number, text: string) => addMsg(cid, { userId: null, who: "Sistema", scope: "all", peer: null, kind: "system", text, payload: null });

// ---------- Ações ----------
const newId = () => randomBytes(5).toString("hex");
const clamp = (v: unknown, a: number, b: number) => Math.max(a, Math.min(b, Number(v) || 0));
const str = (v: unknown, max = 2000) => String(v ?? "").trim().slice(0, max);

/* eslint-disable @typescript-eslint/no-explicit-any */
export function runAction(cid: number, user: User, a: any): unknown {
  const { row, data, state } = loadCampaign(cid);
  const isMaster = roleOf(row, user.id) === "master";
  const master = () => { if (!isMaster) throw new HttpError(403, "Só o mestre pode fazer isso."); };
  const mine = memberRows(cid).find((m) => m.user_id === user.id);
  const mySheet = mine?.sdata ? normalizeSheet(JSON.parse(mine.sdata), user.username) : null;
  const myName = isMaster ? "Mestre" : mySheet?.name || user.username;
  const commit = () => { saveState(cid, state); pushState(cid, state); };
  const token = (id: string) => { const t = state.tokens.find((x) => x.id === id); if (!t) throw new HttpError(404, "Token não encontrado."); return t; };
  const canEdit = (t: Token) => isMaster || (t.kind === "pc" && t.userId === user.id);
  /** Cria um NPC na biblioteca da campanha; nomes repetidos ganham número ("NPC 2"). */
  const newNpc = (base: string, img: string | null, number = true) => {
    const names = (db().prepare("SELECT name FROM library WHERE campaign_id = ? AND tab = 'npcs'").all(cid) as { name: string }[]).map((r) => r.name);
    let name = base, i = 1;
    while (number && names.includes(name)) name = base + " " + ++i;
    const info = db().prepare("INSERT INTO library (campaign_id, tab, name, meta, img, notes) VALUES (?,?,?,?,?,?)").run(cid, "npcs", name, "", img, "");
    pushLibrary(cid);
    return { id: Number(info.lastInsertRowid), name, img };
  };
  let customs: Threat[] | null = null;
  const custom = () => (customs ??= customThreats(row.owner_id));

  switch (a?.type) {
    case "chat": {
      const text = str(a.text, 1000);
      if (!text) throw new HttpError(400, "Mensagem vazia.");
      if (a.channel === "priv") {
        const peer = isMaster ? Number(a.peer) : user.id;
        if (!memberRows(cid).some((m) => m.user_id === peer)) throw new HttpError(400, "Jogador inválido.");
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
        const th = a.custom ? customThreats(row.owner_id).find((c) => c.custom === Number(a.custom)) ?? null : a.threat ? findThreat(String(a.threat)) : null;
        if ((a.custom || a.threat) && !th) throw new HttpError(404, "Ameaça não encontrada.");
        const key = th ? (th.custom ? customKey(th.custom) : th.name) : undefined;
        const n = state.tokens.filter((t) => t.threat && t.threat === key).length;
        const cut = !!th && !th.custom && CUTOUT.has(th.slug);
        // NPC solto: fica ligado a um registro da aba NPCs (o indicado, ou um novo), para o mestre editar imagem e observações.
        let lib: { id: number; name: string; img: string | null } | undefined;
        if (!th) {
          lib = a.lib ? (db().prepare("SELECT id, name, img FROM library WHERE id = ? AND campaign_id = ? AND tab = 'npcs'").get(Number(a.lib), cid) as typeof lib) : undefined;
          if (!lib) lib = newNpc(str(a.name, 40) || "NPC", fileUrl(a.img));
        }
        state.tokens.push({ id: newId(), kind: "npc", name: th ? th.name + (n ? " " + (n + 1) : "") : lib!.name.slice(0, 40), threat: key, el: th?.el, img: th ? th.img : lib!.img, lib: lib?.id,
          shape: cut ? "free" : "circle", cut, size: (th && (SIZE_TOKEN[th.size] as Token["size"])) || "m", x: 60 + Math.random() * 20, y: 30 + Math.random() * 30, rings: [], pv: th?.pv, pvMax: th?.pv, def: th?.def });
      } else {
        if (isMaster) throw new HttpError(400, "O mestre não tem token de agente.");
        if (state.tokens.some((t) => t.kind === "pc" && t.userId === user.id)) throw new HttpError(400, "Seu token já está no mapa.");
        state.tokens.push({ id: newId(), kind: "pc", name: mySheet?.name || user.username, userId: user.id, sheetId: mine?.sheet_id ?? undefined,
          img: mySheet?.portrait ? "/api/files/" + mySheet.portrait : null, shape: "circle", size: "m", x: 35 + Math.random() * 20, y: 55 + Math.random() * 20, rings: [] });
      }
      commit();
      return { lib: state.tokens[state.tokens.length - 1].lib ?? null };
    }
    case "token.npc": {
      // Garante que um token de NPC antigo (sem registro) tenha o seu registro na aba NPCs.
      master();
      const t = token(String(a.id));
      if (t.kind !== "npc" || t.threat) throw new HttpError(400, "Este token não é um NPC.");
      if (!t.lib || !db().prepare("SELECT 1 FROM library WHERE id = ? AND campaign_id = ?").get(t.lib, cid)) { t.lib = newNpc(t.name, t.img ?? null, false).id; commit(); }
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
        if (p.name !== undefined) { t.name = str(p.name, 40) || t.name; if (t.lib) { db().prepare("UPDATE library SET name = ? WHERE id = ? AND campaign_id = ?").run(t.name, t.lib, cid); pushLibrary(cid); } }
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
      const members = memberRows(cid);
      const lines: string[] = [];
      state.combat.order = state.tokens.map((t) => {
        let expr: string | null = "1d20";
        if (t.kind === "pc") { const m = members.find((x) => x.user_id === t.userId); if (m?.sdata) expr = compute(normalizeSheet(JSON.parse(m.sdata))).skill("Iniciativa").expr; }
        else if (t.threat) expr = threatExpr(resolveThreat(t.threat, custom())?.skills[1] || "") || "1d20";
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
        if (f.add) {
          const r1 = (n: unknown, lo: number, hi: number) => Math.round(clamp(n, lo, hi) * 10) / 10;
          let o: FogOp | null = null;
          if (f.add.s === "p" && Array.isArray(f.add.pts) && f.add.pts.length >= 6) {
            const pts = (f.add.pts as unknown[]).slice(0, 400).map((n) => r1(n, 0, 100));
            if (pts.length % 2) pts.pop();
            const xs = pts.filter((_, i) => i % 2 === 0), ys = pts.filter((_, i) => i % 2 === 1);
            const x = Math.min(...xs), y = Math.min(...ys);
            o = { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, s: "p", pts };
          } else o = { x: r1(f.add.x, -100, 100), y: r1(f.add.y, -100, 100), w: r1(f.add.w, 0, 300), h: r1(f.add.h, 0, 300), ...(f.add.s === "c" ? { s: "c" as const } : {}) };
          if (f.add.hide) o.hide = true;
          if (o.w >= 0.5 && o.h >= 0.5) state.scene.fog[key] = [...(state.scene.fog[key] || []), o].slice(-120);
        }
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
      if (a.delSfx !== undefined) m.sfx = m.sfx.filter((_, i) => i !== Number(a.delSfx));
      if (a.sfx !== undefined) { const fx = m.sfx[Number(a.sfx)]; if (fx) publish(cid, "sfx", () => fx); return; }
      return commit();
    }
    case "lib.add": {
      master();
      const tab = a.tab === "itens" ? "itens" : "npcs";
      const name = str(a.name, 60);
      if (!name) throw new HttpError(400, "Dê um nome.");
      db().prepare("INSERT INTO library (campaign_id, tab, name, meta, el, img, notes) VALUES (?,?,?,?,?,?,?)").run(cid, tab, name, str(a.meta, 2000), a.el ? str(a.el, 20) : null, fileUrl(a.img), str(a.notes, 4000));
      return pushLibrary(cid);
    }
    case "lib.update": {
      master();
      const name = str(a.name, 60);
      if (!name) throw new HttpError(400, "Dê um nome.");
      const info = db().prepare("UPDATE library SET name = ?, meta = ?, img = ?, notes = ? WHERE id = ? AND campaign_id = ?").run(name, str(a.meta, 2000), fileUrl(a.img), str(a.notes, 4000), Number(a.id), cid);
      if (!info.changes) throw new HttpError(404, "Não encontrado.");
      // tokens ligados a este NPC acompanham nome e imagem
      const linked = state.tokens.filter((t) => t.lib === Number(a.id));
      if (linked.length) { for (const t of linked) { t.name = name.slice(0, 40); t.img = fileUrl(a.img); if (!t.img && t.shape === "free") t.shape = "circle"; } commit(); }
      return pushLibrary(cid);
    }
    case "lib.show": {
      // Mostra um NPC / entrega um item para todos, para um jogador, ou oculta de novo.
      master();
      const it = db().prepare("SELECT id, tab, name FROM library WHERE id = ? AND campaign_id = ?").get(Number(a.id), cid) as { id: number; tab: string; name: string } | undefined;
      if (!it) throw new HttpError(404, "Não encontrado.");
      const vis = a.vis === "user" ? "user" : a.vis === "gm" ? "gm" : "all";
      const peer = vis === "user" ? Number(a.peer) : null;
      const who = peer ? memberRows(cid).find((m) => m.user_id === peer) : null;
      if (vis === "user" && !who) throw new HttpError(400, "Jogador inválido.");
      db().prepare("UPDATE library SET vis = ?, peer = ? WHERE id = ?").run(vis, peer, it.id);
      pushLibrary(cid);
      const verb = it.tab === "itens" ? "entregou" : "mostrou";
      if (vis === "all") system(cid, `O mestre ${verb} ${it.name} para todos.`);
      if (vis === "user" && peer) addMsg(cid, { userId: null, who: "Sistema", scope: "priv", peer, kind: "system", text: `O mestre ${verb} ${it.name} só para você.`, payload: null });
      return;
    }
    case "lib.remove": {
      master();
      db().prepare("DELETE FROM library WHERE id = ? AND campaign_id = ?").run(Number(a.id), cid);
      return pushLibrary(cid);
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
      db().prepare("INSERT INTO clues (campaign_id, kind, text, by_name, vis) VALUES (?,?,?,?,?)").run(cid, kind, text, myName, vis);
      return pushClues(cid);
    }
    case "clue.reveal": {
      master();
      const vis = a.vis === "user" ? "user" : a.vis === "gm" ? "gm" : "all";
      const peer = vis === "user" ? Number(a.peer) : null;
      const by = vis === "gm" ? null : str(a.by, 60) || null;
      db().prepare("UPDATE clues SET vis = ?, peer = ?, by_name = COALESCE(?, by_name) WHERE id = ? AND campaign_id = ?").run(vis, peer, by, Number(a.id), cid);
      pushClues(cid);
      if (vis === "user" && peer) addMsg(cid, { userId: null, who: "Sistema", scope: "priv", peer, kind: "system", text: "O mestre revelou uma pista só para você. Veja em Pistas.", payload: null });
      if (vis === "all") system(cid, "O mestre revelou uma pista para todos. Veja em Pistas.");
      return;
    }
    case "clue.remove": {
      const c = db().prepare("SELECT kind, by_name FROM clues WHERE id = ? AND campaign_id = ?").get(Number(a.id), cid) as { kind: string; by_name: string } | undefined;
      if (!c) return;
      if (!isMaster && !(c.kind === "nota" && c.by_name === myName)) throw new HttpError(403, "Você não pode apagar isto.");
      db().prepare("DELETE FROM clues WHERE id = ?").run(Number(a.id));
      return pushClues(cid);
    }
    case "res": {
      // Altera PV/PE/SAN atuais de uma ficha da mesa (dono ou mestre).
      const m = memberRows(cid).find((x) => x.sheet_id === Number(a.sheetId));
      if (!m || !m.sdata) throw new HttpError(404, "Ficha não está nesta mesa.");
      if (!isMaster && m.user_id !== user.id) throw new HttpError(403, "Esta ficha não é sua.");
      const s = normalizeSheet(JSON.parse(m.sdata));
      const k = a.k as "pv" | "pe" | "san";
      if (!["pv", "pe", "san"].includes(k)) throw new HttpError(400, "Recurso inválido.");
      s.cur[k] = clamp(a.v, 0, compute(s).max[k]);
      db().prepare("UPDATE sheets SET data = ?, updated_at = datetime('now') WHERE id = ?").run(JSON.stringify(s), m.sheet_id);
      return pushMembers(cid);
    }
    case "cast": {
      // Conjura um ritual da ficha: gasta PE e avisa a mesa.
      const m = memberRows(cid).find((x) => x.sheet_id === Number(a.sheetId));
      if (!m || !m.sdata) throw new HttpError(404, "Ficha não está nesta mesa.");
      if (!isMaster && m.user_id !== user.id) throw new HttpError(403, "Esta ficha não é sua.");
      const s = normalizeSheet(JSON.parse(m.sdata));
      const r = s.rituais[Number(a.idx)];
      if (!r) throw new HttpError(404, "Ritual não encontrado.");
      const cost = [1, 3, 6, 10][r.circ - 1] ?? 1, pe = currentRes(s).pe;
      if (pe < cost) throw new HttpError(400, "PE insuficiente para conjurar.");
      s.cur.pe = pe - cost;
      db().prepare("UPDATE sheets SET data = ?, updated_at = datetime('now') WHERE id = ?").run(JSON.stringify(s), m.sheet_id);
      pushMembers(cid);
      return addMsg(cid, { userId: null, who: "Ritual · " + (r.el || "Sem elemento"), scope: "all", peer: null, kind: "system", text: `${s.name || m.username} conjurou ${r.nome || "um ritual"} (${r.circ}º círculo) · −${cost} PE`, payload: null });
    }
    case "sheet.pick": {
      if (isMaster) throw new HttpError(400, "O mestre não joga com ficha.");
      const sid = Number(a.sheetId);
      const sh = db().prepare("SELECT data FROM sheets WHERE id = ? AND user_id = ?").get(sid, user.id) as { data: string } | undefined;
      if (!sh) throw new HttpError(404, "Ficha não encontrada.");
      db().prepare("UPDATE members SET sheet_id = ? WHERE campaign_id = ? AND user_id = ?").run(sid, cid, user.id);
      const s = normalizeSheet(JSON.parse(sh.data));
      const t = state.tokens.find((x) => x.kind === "pc" && x.userId === user.id);
      if (t) { t.name = s.name || user.username; t.sheetId = sid; t.img = s.portrait ? "/api/files/" + s.portrait : null; commit(); }
      pushMembers(cid);
      return system(cid, `${user.username} entrou na mesa com ${s.name || "um agente sem nome"}.`);
    }
    default:
      throw new HttpError(400, "Ação desconhecida.");
  }
}

export function newCode() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (;;) {
    const code = Array.from(randomBytes(6), (b) => abc[b % abc.length]).join("");
    if (!db().prepare("SELECT 1 FROM campaigns WHERE code = ?").get(code)) return code;
  }
}
