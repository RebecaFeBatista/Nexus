// Lógica de servidor da mesa: o que cada participante enxerga e as ações em tempo real.
import { randomBytes } from "node:crypto";
import { db } from "./db";
import { online, publish } from "./bus";
import { compute, currentRes, normalizeSheet, rollDice, rollText, type RollResult, type Sheet } from "./rules";
import { findThreat, SIZE_TOKEN, threatExpr } from "./threats";
import type { User } from "./auth";

export type Ring = { t: "buff" | "debuff"; l: string };
export type Token = {
  id: string; kind: "pc" | "npc"; name: string; userId?: number; sheetId?: number; threat?: string; el?: string; img?: string | null;
  shape: "circle" | "square"; size: "s" | "m" | "l" | "xl"; x: number; y: number; rings: Ring[]; pv?: number; pvMax?: number; def?: number;
};
export type TableState = {
  tokens: Token[];
  combat: { active: boolean; round: number; turn: number; order: { tokenId: string; name: string; init: number; kind: string }[] };
  scene: { hidden: boolean; map: string | null; presence: string | null };
  ep: { serie: number; missao: number; episodio: number };
};
export type CampData = {
  synopsis: string; cover: number | null; tags: string[]; format: "serie" | "missao" | "avulso"; nex: number; maxPlayers: number; rating: string;
  firstMission: string; rules: { approval: boolean; autoRoll: boolean; publicRolls: boolean; showBars: boolean }; optional: string; els: string[];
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
  members: MemberView[]; state: TableState; messages: Msg[]; clues: Clue[]; hiddenClues: number; threats: string[]; onlineIds: number[];
};

export const defaultState = (): TableState => ({
  tokens: [], combat: { active: false, round: 1, turn: 0, order: [] }, scene: { hidden: false, map: "/img/mapas/mapa-1.png", presence: null }, ep: { serie: 1, missao: 1, episodio: 1 },
});
export const defaultCampData = (): CampData => ({
  synopsis: "", cover: null, tags: [], format: "serie", nex: 5, maxPlayers: 4, rating: "14+", firstMission: "",
  rules: { approval: false, autoRoll: true, publicRolls: true, showBars: true }, optional: "", els: [], firstDate: "", firstTime: "", freq: "Semanal", vis: "privada",
});

type CampRow = { id: number; owner_id: number; name: string; code: string; data: string; state: string };
export class HttpError extends Error { constructor(public status: number, msg: string) { super(msg); } }

export function loadCampaign(id: number) {
  const row = db().prepare("SELECT * FROM campaigns WHERE id = ?").get(id) as CampRow | undefined;
  if (!row) throw new HttpError(404, "Campanha não encontrada.");
  const data = { ...defaultCampData(), ...JSON.parse(row.data) } as CampData;
  data.rules = { ...defaultCampData().rules, ...data.rules };
  const st = JSON.parse(row.state);
  const state: TableState = { ...defaultState(), ...st, combat: { ...defaultState().combat, ...st.combat }, scene: { ...defaultState().scene, ...st.scene }, ep: { ...defaultState().ep, ...st.ep } };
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
  if (state.scene.hidden) return { ...state, tokens: [], scene: { ...state.scene, map: null }, combat: { ...state.combat, order: [] } };
  return { ...state, tokens: state.tokens.map((t) => (t.kind === "npc" ? { ...t, pv: undefined, pvMax: undefined, def: undefined } : t)) };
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

export function tableView(cid: number, user: User): TableView {
  const { row, data, state } = loadCampaign(cid);
  const isMaster = roleOf(row, user.id) === "master";
  const owner = db().prepare("SELECT username FROM users WHERE id = ?").get(row.owner_id) as { username: string };
  const msgs = (db().prepare("SELECT * FROM (SELECT * FROM messages WHERE campaign_id = ? ORDER BY id DESC LIMIT 300) ORDER BY id").all(cid) as MsgRow[])
    .map(toMsg).filter((m) => canSeeMsg(m, user.id, isMaster));
  const threats = (db().prepare("SELECT threat FROM campaign_threats WHERE campaign_id = ?").all(cid) as { threat: string }[]).map((t) => t.threat);
  return { id: row.id, name: row.name, code: row.code, data, isMaster, me: user, ownerId: row.owner_id, ownerName: owner.username,
    members: membersFor(cid, data, user.id, isMaster), state: stateFor(state, isMaster), messages: msgs, ...cluesFor(cid, user.id, isMaster), threats, onlineIds: online(cid) };
}

// ---------- Eventos ----------
export function pushState(cid: number, state: TableState) { publish(cid, "state", (s) => stateFor(state, s.isMaster)); }
export function pushMembers(cid: number) { const { data } = loadCampaign(cid); publish(cid, "members", (s) => membersFor(cid, data, s.userId, s.isMaster)); }
export function pushClues(cid: number) { publish(cid, "clues", (s) => cluesFor(cid, s.userId, s.isMaster)); }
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
        const th = a.threat ? findThreat(String(a.threat)) : null;
        const n = state.tokens.filter((t) => t.threat && t.threat === th?.name).length;
        state.tokens.push({ id: newId(), kind: "npc", name: th ? th.name + (n ? " " + (n + 1) : "") : str(a.name, 40) || "NPC", threat: th?.name, el: th?.el, img: th?.img ?? null,
          shape: "circle", size: (th && (SIZE_TOKEN[th.size] as Token["size"])) || "m", x: 60 + Math.random() * 20, y: 30 + Math.random() * 30, rings: [], pv: th?.pv, pvMax: th?.pv, def: th?.def });
      } else {
        if (isMaster) throw new HttpError(400, "O mestre não tem token de agente.");
        if (state.tokens.some((t) => t.kind === "pc" && t.userId === user.id)) throw new HttpError(400, "Seu token já está no mapa.");
        state.tokens.push({ id: newId(), kind: "pc", name: mySheet?.name || user.username, userId: user.id, sheetId: mine?.sheet_id ?? undefined,
          img: mySheet?.portrait ? "/api/files/" + mySheet.portrait : null, shape: "circle", size: "m", x: 35 + Math.random() * 20, y: 55 + Math.random() * 20, rings: [] });
      }
      return commit();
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
      if (p.shape === "circle" || p.shape === "square") t.shape = p.shape;
      if (["s", "m", "l", "xl"].includes(p.size)) t.size = p.size;
      if (isMaster) {
        if (Array.isArray(p.rings)) t.rings = p.rings.slice(0, 8).map((r: any) => ({ t: r.t === "buff" ? "buff" : "debuff", l: str(r.l, 24) })).filter((r: Ring) => r.l);
        if (p.name !== undefined) t.name = str(p.name, 40) || t.name;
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
        else if (t.threat) expr = threatExpr(findThreat(t.threat)?.skills[1] || "") || "1d20";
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
      return commit();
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
      if (vis === "user" && peer) addMsg(cid, { userId: null, who: "Sistema", scope: "priv", peer, kind: "system", text: "O mestre revelou uma pista só para você.", payload: null });
      if (vis === "all") system(cid, "Nova pista na ficha de investigação.");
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
