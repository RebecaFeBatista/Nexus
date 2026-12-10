"use client";
import { ask } from "@/components/Confirm";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { call } from "@/lib/client";
import type { Clue, LibItem, MemberView, Msg, TableState, TableView, Token } from "@/lib/mesa";
import type { MoveSignal } from "@/lib/realtime";
import { ATTRS, compute, EL_COLOR, portraitUrl, type RollResult } from "@/lib/rules";
import { THREATS, THREAT_SKILLS, threatExpr } from "@/lib/threats";
import { resolveThreat } from "@/lib/acervo";
import { ElementBadge, ElementIcon } from "@/components/ElementIcon";
import { GlideSelect } from "@/components/GlideSelect";
import { Icon, I } from "@/components/Icons";
import { ThreatSheet } from "@/components/ThreatSheet";
import { ThemeButton } from "@/components/ThemePicker";
import { MapBoard, type MapDropData } from "./MapBoard";
import { RollShow } from "./RollShow";
import { DiceThrow } from "./DiceThrow";
import { has3D, useDiceAnim } from "@/components/Die3D";
import { DiceRoller } from "./DiceRoller";
import { SheetDrawer } from "./SheetDrawer";
import { RightPanel, type RightTab } from "./RightPanel";
import { CombatPanel, MediaTray } from "./MasterPanels";
import { useMedia, tracksOf } from "./useMedia";
import { useSync } from "./useSync";
import { Avatar, BTN, FONT, GOLD, OUTLINE, panel, railBtn, SHADOW, useSize, vertical } from "./ui";
import { COLORS } from "@/lib/objects";

const DICE = [4, 6, 8, 10, 12, 20];
const BUFFS = ["Protegido", "Fortalecido", "Acelerado", "Inspirado", "Camuflado"];
const DEBUFFS = ["Abalado", "Atordoado", "Cego", "Enredado", "Fraco", "Lento", "Vulnerável", "Sangrando"];
const RINGC = { buff: "#7FB069", debuff: "#E06A4E" };
const seg = (on: boolean): React.CSSProperties => ({ flex: 1, minHeight: 34, borderRadius: 8, cursor: "pointer", font: `500 13px ${FONT}`, ...(on ? { background: "var(--color-gold)", color: "#0D0D0B", border: 0 } : { background: "var(--color-bg)", color: "var(--color-text)", border: "1px solid var(--color-line)" }) });
const field: React.CSSProperties = { minHeight: 44, padding: "0 12px", borderRadius: 8, border: "1px solid var(--color-line)", background: "var(--color-bg)", color: "var(--color-text)", font: `15px ${FONT}`, boxSizing: "border-box", minWidth: 0 };
const portrait = (m?: MemberView | null) => portraitUrl(m?.sheet?.portrait ?? null);

/** Sem socket: intervalo (ms) entre gravações da posição de um token que ainda está sendo arrastado. */
const HELD_SAVE = 500;

export function MesaClient({ initial, mySheets }: { initial: TableView; mySheets: { id: number; label: string }[] }) {
  const [v, setV] = useState(initial);
  const { id, isMaster, me } = v;
  const [tab, setTab] = useState<RightTab>(isMaster ? "npcs" : "chat");
  const [chan, setChan] = useState("all"); // "all" | "priv:<userId>"
  const [unread, setUnread] = useState<Record<string, number>>({});
  const [left, setLeft] = useState(false);
  const [right, setRight] = useState(false);
  const [tray, setTray] = useState(false);
  const [roller, setRoller] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [menu, setMenu] = useState<"buff" | "debuff" | null>(null);
  /** Painel do token: fechado por padrão (só o lápis aparece); abre pelo lápis. */
  const [edit, setEdit] = useState(false);
  const [focusLib, setFocusLib] = useState<number | null>(null);
  const addNpc = async () => editNpc((await act<{ lib: number | null }>("token.add", { kind: "npc", name: "NPC" }))?.lib);
  /** Abre a aba NPCs com o registro já em edição (imagem, descrição, observações). */
  const editNpc = (lib: number | null | undefined) => { if (!lib) return; setTab("npcs"); setRight(true); setFocusLib(lib); };
  const [amt, setAmt] = useState("5");
  const [resK, setResK] = useState<"pv" | "pe" | "san">("pv");
  const [picker, setPicker] = useState(false);
  const [monQ, setMonQ] = useState("");
  const [sheetOf, setSheetOf] = useState<number | null>(null); // userId da ficha aberta
  const [threatTk, setThreatTk] = useState<string | null>(null);
  const [last, setLast] = useState<RollResult | null>(null);
  const [history, setHistory] = useState<RollResult[]>([]);
  const [show, setShow] = useState<{ r: RollResult; n: number } | null>(null);
  const closeShow = useCallback(() => setShow(null), []);
  const diceAnim = useDiceAnim();
  const [hiddenRoll, setHiddenRoll] = useState(false);
  const [toast, setToast] = useState("");
  const [showCode, setShowCode] = useState(false);
  const [modal, setModal] = useState<"" | "invite" | "episode">("");
  const [sfx, setSfx] = useState<{ url: string; n: number } | null>(null);
  const [pickId, setPickId] = useState(mySheets[0] ? String(mySheets[0].id) : "");
  const lsz = useSize(280, 220, 560);
  const seen = useRef({ chan, tab, right }); seen.current = { chan, tab, right };

  /** Aplica a visão devolvida por uma ação; depois do useSync passa a ser o `adopt` dele. */
  const adoptRef = useRef<(view: TableView) => void>(setV);
  const vRef = useRef(v); vRef.current = v;
  /** Entrega ao mapa os trechos de arrasto de outras pessoas, sem passar pelo estado (não redesenha a mesa a cada trecho). */
  const remoteMoves = useRef<((m: MoveSignal) => void) | null>(null);

  const say = useCallback((t: string) => { setToast(t); setTimeout(() => setToast((cur) => (cur === t ? "" : cur)), 4000); }, []);
  const act = useCallback(async <T = unknown,>(type: string, payload: Record<string, unknown> = {}): Promise<T | null> => {
    try {
      const out = await call<{ result: T; view: TableView }>(`/api/campaigns/${id}/action`, "POST", { type, ...payload });
      if (out.view) adoptRef.current(out.view);
      return out.result;
    }
    catch (e) { say((e as Error).message); return null; }
  }, [id, say]);

  const onSyncedView = useCallback((next: TableView, prev: TableView) => {
    // rolagem nova de outra pessoa: mostra os dados na mesa
    const theirs = next.messages.filter((m) => m.kind === "roll" && m.payload && m.userId !== me.id && !prev.messages.some((x) => x.id === m.id)).pop();
    if (theirs?.payload) setShow({ r: theirs.payload, n: theirs.id });
    setV((cur) => {
      for (const m of next.messages) {
        if (m.userId !== me.id && !prev.messages.some((x) => x.id === m.id)) {
          const k = m.scope === "priv" ? "priv:" + m.peer : "all", s = seen.current;
          if (!(s.right && s.tab === "chat" && s.chan === k)) setUnread((u) => ({ ...u, [k]: (u[k] || 0) + 1 }));
        }
      }
      const nextFx = next.state.media.fx;
      if (nextFx?.n && nextFx.n !== prev.state.media.fx?.n) {
        setSfx({ url: nextFx.url, n: nextFx.n });
      }
      return next;
    });
  }, [me.id]);
  const onRemoteMove = useCallback((m: MoveSignal) => {
    const cur = vRef.current, t = cur.state.tokens.find((x) => x.id === m.id);
    // O servidor carimba `by`; aqui vale a mesma regra de quem pode mover o token. O eco da própria aba já foi
    // descartado no useSync: outra aba da mesma conta (o mestre com a mesa aberta em duas telas) vê o arrasto.
    if (!t || !(m.by === cur.ownerId || (t.kind === "pc" && t.userId === m.by))) return;
    remoteMoves.current?.(m);
  }, []);
  const { live, adopt, sendMove, realtime, realtimeIssue } = useSync(id, initial, onSyncedView, onRemoteMove);
  useEffect(() => { adoptRef.current = adopt; }, [adopt]);

  const { state } = v;
  const media = state.media;
  const audio = useMedia(media, sfx, isMaster ? () => {
    const total = tracksOf(media).length, next = media.track + 1;
    if (next < total || media.loop) void act("media", { play: next % total, pos: 0 }); else void act("media", { pause: 0 });
  } : undefined);

  const myMember = v.members.find((m) => m.userId === me.id);
  const myToken = state.tokens.find((t) => t.kind === "pc" && t.userId === me.id);
  const selTk = state.tokens.find((t) => t.id === sel) || null;
  const openMember = sheetOf != null ? v.members.find((m) => m.userId === sheetOf) : null;
  const threatToken = state.tokens.find((t) => t.id === threatTk);
  const turn = state.combat.active ? state.combat.order[state.combat.turn] : null;
  const presence = state.scene.presence, pc = presence ? EL_COLOR[presence]?.c : null;
  const hiddenForMe = !isMaster && state.scene.hidden;
  // com o mapa à vista os dados são arremessados nele; senão (cena oculta, animação desligada) vai o cartão simples
  const throwOk = !!show && diceAnim && has3D(show.r.faces) && !hiddenForMe;

  const pickChan = (c: string) => { setChan(c); setUnread((u) => ({ ...u, [c]: 0 })); };
  useEffect(() => { if (right && tab === "chat") setUnread((u) => (u[chan] ? { ...u, [chan]: 0 } : u)); }, [right, tab, chan]);

  const doRoll = useCallback(async (label: string, ex: string, kind: "test" | "sum", as?: string, quiet = false) => {
    const r = await act<RollResult>("roll", { label, expr: ex, kind, hidden: isMaster && hiddenRoll, as });
    if (r) { setLast(r); setHistory((h) => [r, ...h].slice(0, 6)); if (!quiet) setShow({ r, n: Date.now() }); }
    return r;
  }, [act, isMaster, hiddenRoll]);
  const rollCmd = (raw: string) => { const ex = raw.replace(/\s/g, "").replace(/^d/i, "1d"); void doRoll("Rolagem " + ex, ex, /^-?\d+d20(?![0-9])/i.test(ex) ? "test" : "sum").then((r) => { if (!r) say("Use o formato /r 2d20+5."); }); };
  /** Gravações de posição em andamento: a posição final só vai depois delas, para não ser sobrescrita por uma mais antiga. */
  const moveSaves = useRef<Promise<unknown>>(Promise.resolve());
  const heldSave = useRef({ busy: false, at: 0, x: -1, y: -1 });
  const moveToken = useCallback((tid: string, x: number, y: number) => {
    setV((c) => ({ ...c, state: { ...c.state, tokens: c.state.tokens.map((t) => (t.id === tid ? { ...t, x, y } : t)) } }));
    moveSaves.current = moveSaves.current.then(() => act("token.move", { id: tid, x, y }));
  }, [act]);
  // Sem socket não há como mostrar o arrasto ao vivo: grava a posição de tempos em tempos enquanto o
  // token ainda está na mão, para os outros o verem andando pelo polling em vez de só quando é solto.
  const saveWhileHeld = useCallback((tid: string, _t: number, samples: [number, number, number][], end: boolean) => {
    const h = heldSave.current, last = samples[samples.length - 1], now = Date.now();
    if (end || !last || h.busy || now - h.at < HELD_SAVE || (last[1] === h.x && last[2] === h.y)) return;
    h.busy = true; h.at = now; h.x = last[1]; h.y = last[2];
    const done = () => { h.busy = false; };
    // sem `act`: a resposta não é aplicada aqui, para não mexer no token que ainda está na minha mão
    moveSaves.current = moveSaves.current.then(() => call(`/api/campaigns/${id}/action`, "POST", { type: "token.move", id: tid, x: last[1], y: last[2] })).then(done, done);
  }, [id]);
  const dropOnMap = async (data: MapDropData, x: number, y: number, ratio: number) => {
    if (data.type === "existing-token") {
      moveToken(data.id, x, y);
      return;
    }
    if (data.type === "token") {
      const source = data.source === "library" ? { lib: data.lib } : data.source === "threat" ? { threat: data.threat } : { custom: data.custom };
      const npcName = data.source === "library" ? v.library.find((entry) => entry.id === data.lib && entry.tab === "npcs")?.name || "este NPC" : "";
      const confirmDuplicate = () => ask({
        title: "Adicionar NPC duplicado?",
        text: `Já existe um token de ${npcName} na mesa. Tem certeza de que deseja adicionar outro? A vida e os efeitos da nova entidade serão independentes.`,
        ok: "Adicionar outro",
      });
      let allowDuplicate = false;
      if (data.source === "library" && state.tokens.some((token) => token.kind === "npc" && token.lib === data.lib)) {
        if (!(await confirmDuplicate())) return;
        allowDuplicate = true;
      }
      const action = { kind: "npc", ...source, x, y, allowDuplicate };
      const result = await act<{ existing?: boolean }>("token.add", action);
      if (result?.existing && !allowDuplicate && await confirmDuplicate()) {
        await act("token.add", { ...action, allowDuplicate: true });
      }
      return;
    }
    const item = v.library.find((entry) => entry.id === data.lib && entry.tab === "itens");
    if (!item) { say("Este item não está mais disponível nesta campanha."); return; }
    if (!state.scene.map) { say("Selecione um mapa antes de adicionar itens."); return; }
    if (!item.img) {
      await act("obj", { op: "add", obj: { t: "n", x, y, text: item.name, c: COLORS[0] } });
      return;
    }
    try {
      const image = new Image();
      image.src = item.img;
      await image.decode();
      await act("obj", { op: "add", obj: { t: "i", src: item.img, x, y, w: 18, ar: image.naturalWidth / Math.max(1, image.naturalHeight), k: ratio } });
    } catch (e) {
      say((e as Error).message || "Não foi possível adicionar a imagem do item ao mapa.");
    }
  };
  const copy = async (text: string, what: string) => { try { await navigator.clipboard.writeText(text); say(what + " copiado."); } catch { say(text); } };
  const openToken = (t: Token) => { if (t.kind === "npc") { if (isMaster && t.threat) setThreatTk(t.id); } else if (t.userId != null) setSheetOf(t.userId); };
  const select = (tid: string | null) => { if (tid !== sel) { setEdit(false); setMenu(null); } setSel(tid); if (tid) setPicker(false); };
  const link = (typeof window !== "undefined" ? window.location.origin : "") + "/convite/" + v.code;

  // ---------- painel do token selecionado ----------
  const selPanel = selTk && edit && (() => {
    const mine = selTk.kind === "pc" && selTk.userId === me.id;
    const canEdit = isMaster || mine;
    const hasSheet = selTk.kind === "pc" ? !!v.members.find((m) => m.userId === selTk.userId)?.sheet?.full : isMaster && !!selTk.threat;
    const toggleRing = (t: "buff" | "debuff", l: string) => { const has = selTk.rings.some((r) => r.l === l); void act("token.update", { id: selTk.id, patch: { rings: has ? selTk.rings.filter((r) => r.l !== l) : [...selTk.rings, { t, l }] } }); };
    const small: React.CSSProperties = { fontSize: 12, color: "var(--color-muted)" };
    // ----- ações rápidas: vida, dado, perícias/ataques/rituais -----
    const mem = selTk.kind === "pc" ? v.members.find((m) => m.userId === selTk.userId) : null;
    const full = canEdit ? mem?.sheet?.full ?? null : null, bars = canEdit ? mem?.sheet?.bars ?? null : null;
    const calc = full ? compute(full) : null;
    const th = isMaster ? resolveThreat(selTk.threat, v.custom) : null;
    const as = isMaster ? selTk.name : undefined;
    const n = Math.max(0, Math.round(Number(amt)) || 0);
    const quick = (label: string, ex: string, kind: "test" | "sum" = "test") => void doRoll(selTk.name + " · " + label, ex, kind, as);
    const apply = (delta: number) => {
      if (selTk.kind === "npc") void act("token.update", { id: selTk.id, patch: { pv: (selTk.pv ?? 0) + delta } });
      else if (bars && mem?.sheetId) void act("res", { sheetId: mem.sheetId, k: resK, v: bars[resK] + delta });
    };
    const hit = (dir: -1 | 1) => { if (n) apply(dir * n); };
    const life = selTk.kind === "npc" ? (isMaster && selTk.pvMax ? { cur: selTk.pv ?? 0, max: selTk.pvMax } : null) : bars ? { cur: bars[resK], max: bars.max[resK] } : null;
    const chipQ: React.CSSProperties = { minHeight: 30, padding: "0 9px", borderRadius: 8, cursor: "pointer", font: `500 12px ${FONT}`, border: "1px solid var(--color-line)", background: "var(--color-bg)", color: "var(--color-text)" };
    const actions: { l: string; t?: string; run: () => void }[] = [];
    if (th) {
      THREAT_SKILLS.forEach((k, i) => { const ex = threatExpr(th.skills[i]); if (ex) actions.push({ l: k, t: ex, run: () => quick(k, ex) }); });
      ATTRS.forEach((k, i) => th.attrs[i] > 0 && actions.push({ l: k, t: th.attrs[i] + "d20", run: () => quick(k, th.attrs[i] + "d20") }));
    } else if (full && calc) {
      calc.attacks.forEach((a) => { actions.push({ l: a.nome || "Ataque", t: a.expr, run: () => quick(a.nome || "Ataque", a.expr) }); if (/^\d*d\d+/i.test(a.dano || "")) actions.push({ l: "Dano " + a.dano, run: () => quick((a.nome || "Ataque") + " (dano)", a.dano.replace(/\s/g, "").replace(/^d/i, "1d"), "sum") }); });
      ["Iniciativa", "Percepção", "Fortitude", "Reflexos", "Vontade"].forEach((k) => { const ex = calc.skill(k).expr; actions.push({ l: k, t: ex, run: () => quick(k, ex) }); });
      full.rituais.forEach((r, idx) => actions.push({ l: "Conjurar " + (r.nome || "ritual"), run: () => void act("cast", { sheetId: mem!.sheetId, idx }) }));
    }
    return (
      <div role="group" aria-label={"Token selecionado: " + selTk.name} style={{ position: "absolute", top: 12, right: 12, zIndex: 18, width: 270, maxWidth: "calc(100% - 24px)", maxHeight: "calc(100% - 76px)", overflowY: "auto", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 10, padding: 12, borderRadius: 12, background: "rgb(var(--card-rgb) / 0.96)", border: "1px solid var(--color-accent)", boxShadow: "0 12px 28px rgba(0,0,0,.6)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {isMaster && selTk.kind === "npc" && !selTk.threat
            ? <input aria-label="Nome do NPC" key={selTk.id + selTk.name} defaultValue={selTk.name} maxLength={40} onBlur={(e) => e.target.value.trim() && e.target.value !== selTk.name && act("token.update", { id: selTk.id, patch: { name: e.target.value } })} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); e.stopPropagation(); }} style={{ ...field, flex: 1, minHeight: 34 }} />
            : <span style={{ flex: 1, fontSize: 15, color: "var(--color-title)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{mine ? "Você · " : ""}{selTk.name}</span>}
          <button type="button" aria-label="Minimizar painel" title="Minimizar (volta para o lápis)" onClick={() => setEdit(false)} style={{ width: 32, height: 32, flex: "none", borderRadius: 8, border: "1px solid var(--color-line)", background: "transparent", color: "var(--color-text)", cursor: "pointer" }}>–</button>
          <button type="button" aria-label="Fechar" onClick={() => select(null)} style={{ width: 32, height: 32, flex: "none", borderRadius: 8, border: "1px solid var(--color-line)", background: "transparent", color: "var(--color-text)", cursor: "pointer" }}>×</button>
        </div>
        {selTk.kind === "pc" && bars && (
          <div style={{ display: "flex", gap: 4 }}>{(["pv", "pe", "san"] as const).map((k) => <button key={k} type="button" aria-pressed={resK === k} onClick={() => setResK(k)} style={seg(resK === k)}>{k.toUpperCase()} {bars[k]}/{bars.max[k]}</button>)}</div>
        )}
        {life && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {selTk.kind === "npc" && (
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 15, color: "var(--color-title)", whiteSpace: "nowrap" }}>PV {life.cur} / {life.max}</span>
                <span aria-hidden="true" style={{ flex: 1, height: 6, borderRadius: 99, background: "var(--color-bg)", border: "1px solid var(--color-line)", overflow: "hidden" }}><span style={{ display: "block", height: "100%", width: Math.round((life.cur / Math.max(1, life.max)) * 100) + "%", background: life.cur / Math.max(1, life.max) > 0.5 ? "#7FB069" : life.cur / Math.max(1, life.max) > 0.25 ? "var(--color-gold)" : "#E06A4E" }} /></span>
              </div>
            )}
            <div style={{ display: "flex", gap: 6 }}>
              <input aria-label="Quantidade" type="text" inputMode="numeric" value={amt} onFocus={(e) => e.target.select()} onChange={(e) => setAmt(e.target.value.replace(/\D/g, "").slice(0, 5))} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") hit(e.shiftKey ? 1 : -1); }} placeholder="Qtd." title="Enter aplica dano · Shift+Enter cura" style={{ ...field, flex: "1 1 0", width: 0, minWidth: 56, minHeight: 38, padding: "0 8px", textAlign: "center", fontSize: 16 }} />
              <button type="button" onClick={() => hit(-1)} disabled={!n} style={{ ...BTN, minHeight: 38, flex: "none", borderColor: "#E06A4E", color: "#E06A4E" }}>{selTk.kind === "pc" && resK !== "pv" ? "Gastar" : "Dano"}</button>
              <button type="button" onClick={() => hit(1)} disabled={!n} style={{ ...BTN, minHeight: 38, flex: "none", borderColor: "#7FB069", color: "#7FB069" }}>{selTk.kind === "pc" && resK !== "pv" ? "Recuperar" : "Cura"}</button>
            </div>
            <div style={{ display: "flex", gap: 4 }}>
              {[-10, -5, -1, 1, 5, 10].map((d) => <button key={d} type="button" aria-label={(d < 0 ? "Tirar " : "Dar ") + Math.abs(d)} onClick={() => apply(d)} style={{ flex: 1, minWidth: 0, minHeight: 30, padding: 0, borderRadius: 8, cursor: "pointer", font: `500 12px ${FONT}`, background: "var(--color-bg)", color: d < 0 ? "#E06A4E" : "#7FB069", border: "1px solid var(--color-line)" }}>{d > 0 ? "+" + d : "−" + -d}</button>)}
            </div>
          </div>
        )}
        {isMaster && selTk.kind === "npc" && !selTk.pvMax && (
          <form onSubmit={(e) => { e.preventDefault(); if (n) void act("token.update", { id: selTk.id, patch: { pvMax: n } }); }} style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={small}>PV máximo</span>
            <input aria-label="PV máximo" type="text" inputMode="numeric" value={amt} onChange={(e) => setAmt(e.target.value.replace(/\D/g, "").slice(0, 5))} onKeyDown={(e) => e.stopPropagation()} style={{ ...field, flex: "1 1 0", width: 0, minWidth: 56, minHeight: 36, padding: "0 8px", textAlign: "center" }} />
            <button type="submit" style={BTN}>Definir</button>
          </form>
        )}
        {canEdit && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={small}>Dado rápido{isMaster && hiddenRoll ? " · oculto" : ""}</span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>{[4, 6, 8, 10, 12, 20, 100].map((d) => <button key={d} type="button" className="rollbtn" onClick={() => quick("d" + d, "1d" + d, d === 20 ? "test" : "sum")} style={chipQ}>d{d}</button>)}</div>
          </div>
        )}
        {actions.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={small}>Ações rápidas · clique para rolar</span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4, maxHeight: 132, overflowY: "auto" }}>{actions.map((a2, i) => <button key={i} type="button" className="rollbtn" title={a2.t} onClick={a2.run} style={chipQ}>{a2.l}{a2.t ? <span style={{ color: "var(--color-accent)" }}> {a2.t}</span> : null}</button>)}</div>
          </div>
        )}
        <span style={{ fontSize: 13, color: "var(--color-muted)" }}>Efeitos: {selTk.rings.length ? selTk.rings.map((r) => r.l).join(", ") : "nenhum"}</span>
        {isMaster && (
          <>
            <div style={{ display: "flex", gap: 6 }}>
              {(["buff", "debuff"] as const).map((t) => <button key={t} type="button" aria-expanded={menu === t} onClick={() => setMenu(menu === t ? null : t)} style={{ ...BTN, flex: 1, borderColor: RINGC[t], ...(menu === t ? { background: RINGC[t], color: "#0D0D0B" } : {}) }}>{t === "buff" ? "+ Buff" : "+ Debuff"}</button>)}
            </div>
            {menu && <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>{(menu === "buff" ? BUFFS : DEBUFFS).map((l) => { const on = selTk.rings.some((r) => r.l === l); return <button key={l} type="button" aria-pressed={on} onClick={() => toggleRing(menu, l)} style={{ minHeight: 30, padding: "0 10px", borderRadius: 99, cursor: "pointer", font: `500 12px ${FONT}`, border: "1px solid " + RINGC[menu], ...(on ? { background: RINGC[menu], color: "#0D0D0B" } : { background: "var(--color-bg)", color: "var(--color-text)" }) }}>{l}</button>; })}</div>}
            {selTk.rings.length > 0 && <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}><span style={{ ...small, width: "100%" }}>Anéis ativos · clique para remover</span>{selTk.rings.map((r) => <button key={r.l} type="button" onClick={() => toggleRing(r.t, r.l)} style={{ minHeight: 30, padding: "0 10px", borderRadius: 99, border: 0, cursor: "pointer", font: `500 12px ${FONT}`, color: "#0D0D0B", background: RINGC[r.t] }}>{r.l} ×</button>)}</div>}
          </>
        )}
        {isMaster && selTk.kind === "npc" && !selTk.threat && <button type="button" onClick={async () => editNpc((await act<{ lib: number }>("token.npc", { id: selTk.id }))?.lib)} style={{ ...OUTLINE, minHeight: 36, fontSize: 13 }}>Imagem, descrição e observações</button>}
        {hasSheet && <button type="button" onClick={() => openToken(selTk)} style={{ ...OUTLINE, minHeight: 36, fontSize: 13 }}>Ver ficha</button>}
        {canEdit && (
          <>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}><span style={small}>Formato</span><div style={{ display: "flex", gap: 4 }}>{([["circle", "Círculo"], ["square", "Quadrado"], ["free", "Livre"]] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={selTk.shape === k} disabled={k === "free" && !selTk.img} title={k === "free" && !selTk.img ? "Precisa de uma imagem" : undefined} onClick={() => act("token.update", { id: selTk.id, patch: { shape: k } })} style={{ ...seg(selTk.shape === k), opacity: k === "free" && !selTk.img ? 0.5 : 1 }}>{l}</button>)}</div></div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}><span style={small}>Tamanho</span><div style={{ display: "flex", gap: 4 }}>{([["s", "P"], ["m", "M"], ["l", "G"], ["xl", "GG"]] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={selTk.size === k} onClick={() => act("token.update", { id: selTk.id, patch: { size: k } })} style={seg(selTk.size === k)}>{l}</button>)}</div></div>
          </>
        )}
        {isMaster && (
          <>
            <div style={{ display: "flex", gap: 6 }}>
              <button type="button" disabled={!selTk.rings.length} onClick={() => act("token.update", { id: selTk.id, patch: { rings: [] } })} style={{ ...BTN, flex: 1, opacity: selTk.rings.length ? 1 : 0.5 }}>Limpar anéis</button>
              <button type="button" onClick={() => { void act("token.remove", { id: selTk.id }); select(null); }} style={{ ...BTN, flex: 1, borderColor: "#E06A4E", color: "#E06A4E" }}>Remover token</button>
            </div>
            <span style={{ fontSize: 12, color: "var(--color-off)" }}>Arraste o token para mover · setas também · Delete remove</span>
          </>
        )}
        {mine && <><button type="button" onClick={() => { void act("token.remove", { id: selTk.id }); select(null); }} style={BTN}>Recolher meu token</button><span style={{ fontSize: 12, color: "var(--color-off)" }}>Arraste para mover · setas também</span></>}
        {!canEdit && <span style={{ fontSize: 12, color: "var(--color-off)" }}>Só o mestre move este token.</span>}
      </div>
    );
  })();

  // ---------- seletor de criaturas (mestre) ----------
  const monsters = useMemo(() => {
    const q = monQ.trim().toLowerCase();
    // primeiro as ameaças do acervo do mestre, depois as salvas na campanha, depois o resto do livro
    const savedFirst = [...v.custom, ...[...THREATS].sort((a, b) => Number(v.threats.includes(b.name)) - Number(v.threats.includes(a.name)))];
    return (q ? savedFirst.filter((t) => (t.name + " " + t.el).toLowerCase().includes(q)) : savedFirst).slice(0, 40);
  }, [monQ, v.threats, v.custom]);
  const creatureTools = isMaster && (
    <div style={{ position: "absolute", top: 12, left: 12, zIndex: 17, display: "flex", flexDirection: "column", gap: 8, maxWidth: "calc(100% - 24px)" }}>
      <div style={{ display: "flex", gap: 6 }}>
        <button type="button" aria-expanded={picker} onClick={() => { setPicker(!picker); setRoller(false); setSel(null); }} style={{ ...GOLD, minHeight: 36, padding: "0 12px", borderRadius: 8, fontSize: 13 }}>+ Token de criatura</button>
        <button type="button" onClick={addNpc} style={{ ...OUTLINE, minHeight: 36, padding: "0 12px", borderRadius: 8, fontSize: 13, background: "rgb(var(--bg-rgb) / .85)" }}>+ NPC</button>
        <button type="button" aria-expanded={roller} onClick={() => { setRoller(!roller); setPicker(false); }} style={{ ...OUTLINE, minHeight: 36, padding: "0 12px", borderRadius: 8, fontSize: 13, background: "rgb(var(--bg-rgb) / .85)" }}>Rolar dados</button>
      </div>
      {roller && <DiceRoller hidden={hiddenRoll} setHidden={setHiddenRoll} onRoll={(ex) => void doRoll("Rolagem " + ex, ex, /^\d+d20(?!\d)/.test(ex) ? "test" : "sum")} />}
      {picker && (
        <div style={{ width: 290, maxWidth: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 8, padding: 10, borderRadius: 12, background: "rgb(var(--card-rgb) / 0.97)", border: "1px solid var(--color-accent)", boxShadow: "0 12px 28px rgba(0,0,0,.6)" }}>
          <input autoFocus value={monQ} onChange={(e) => setMonQ(e.target.value)} placeholder="Buscar ameaça" aria-label="Buscar ameaça" autoComplete="off" style={{ ...field, minHeight: 38, padding: "0 10px", font: `14px ${FONT}` }} />
          <span style={{ fontSize: 11, color: "var(--color-muted)" }}>Arraste uma criatura até o mapa ou clique para adicionar.</span>
          <div style={{ maxHeight: 320, overflow: "auto", display: "flex", flexDirection: "column", gap: 4, paddingRight: 4 }}>
            {monsters.map((t) => { const c = EL_COLOR[t.el]?.c || "var(--color-muted)"; return (
              <button key={t.custom ? "@" + t.custom : t.name} type="button" className="rollbtn" draggable onDragStart={(e) => { e.dataTransfer.effectAllowed = "copy"; e.dataTransfer.setData("text/plain", JSON.stringify(t.custom ? { type: "token", source: "custom", custom: t.custom } : { type: "token", source: "threat", threat: t.name })); }} onClick={() => act("token.add", t.custom ? { kind: "npc", custom: t.custom } : { kind: "npc", threat: t.name })} style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 44, padding: "4px 8px", borderRadius: 8, border: "1px solid var(--color-line)", background: "var(--color-bg)", color: "var(--color-text)", fontFamily: FONT, textAlign: "left", cursor: "grab" }}>
                {t.img ? <span style={{ width: 34, height: 34, flex: "none", borderRadius: 8, border: "1px solid " + c, background: `var(--color-card) url(${t.img}) center 10%/cover no-repeat` }} /> : <ElementBadge el={t.el} size={34} round={false} />}
                <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 1 }}><span style={{ fontSize: 13, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{t.name}</span><span style={{ fontSize: 11, color: c }}>VD {t.vd} · {t.el}{t.custom ? " · do seu acervo" : ""}</span></span>
              </button>
            ); })}
            {!monsters.length && <span style={{ fontSize: 13, color: "var(--color-muted)", padding: 6 }}>Nenhuma ameaça encontrada.</span>}
          </div>
        </div>
      )}
    </div>
  );

  // ---------- painel esquerdo do jogador: Agentes ----------
  const bar = (val: number, max: number, color: string, flex: number) => <span style={{ flex, height: 5, borderRadius: 3, background: "var(--color-bg)", overflow: "hidden" }}><span style={{ display: "block", height: "100%", background: color, width: (max ? Math.round((val / max) * 100) : 0) + "%" }} /></span>;
  const agents = !isMaster && (
    <section aria-label="Agentes" className="mesa-side" data-open={left} style={panel(left, "l", lsz.size, lsz.dragging)}>
      {!left ? (
        <>
          <button type="button" aria-label="Expandir painel de agentes" onClick={() => setLeft(true)} style={railBtn()}><Icon d={I.right} /></button>
          <span className="vert" style={vertical}>Agentes</span>
          {v.members.map((m) => {
            const mine = m.userId === me.id, name = m.sheet?.name || m.username;
            const st: React.CSSProperties = mine ? { border: "2px solid var(--color-gold)", boxShadow: "0 0 0 2px var(--color-bg), 0 0 0 4px var(--color-gold)" } : { border: "2px solid var(--color-line)", opacity: m.online ? 1 : 0.55 };
            return mine && m.sheet?.full
              ? <button key={m.userId} type="button" aria-label="Abrir minha ficha" title={name + " (você)"} onClick={() => setSheetOf(me.id)} style={{ padding: 0, border: 0, background: "none", borderRadius: "50%", cursor: "pointer" }}><Avatar img={portrait(m)} name={name} size={34} style={st} /></button>
              : <span key={m.userId} title={name + (m.online ? "" : " · fora da mesa")}><Avatar img={portrait(m)} name={name} size={34} style={st} /></span>;
          })}
        </>
      ) : (
        <>
          <div {...lsz.handle("x", 1, "Redimensionar painel da esquerda")} />
          <div style={{ padding: 20, display: "flex", flexDirection: "column", gap: 12, overflowY: "auto" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <h2 style={{ margin: 0, flex: 1, font: `700 15px ${FONT}`, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--color-muted)" }}>Agentes</h2>
              <button type="button" aria-label="Minimizar painel" onClick={() => setLeft(false)} style={{ ...railBtn(), width: 40, height: 40 }}><Icon d={I.left} /></button>
            </div>
            {v.members.map((m) => {
              const mine = m.userId === me.id, name = m.sheet?.name || m.username, b = m.sheet?.bars;
              return (
                <div key={m.userId} style={{ display: "flex", gap: 10, padding: 10, borderRadius: 12, background: mine ? "var(--color-gold-deep)" : "var(--color-card)", border: "1px solid " + (mine ? "var(--color-gold)" : "var(--color-line)"), boxShadow: SHADOW }}>
                  <Avatar img={portrait(m)} name={name} size={44} ring={"2px solid " + (mine ? "var(--color-gold)" : m.online ? "#7FB069" : "var(--color-line)")} />
                  <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 5 }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 14, fontWeight: 600, color: "var(--color-title)" }}><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>{mine && <span style={{ fontSize: 10, padding: "1px 6px", borderRadius: 6, background: "var(--color-gold)", color: "#0D0D0B", letterSpacing: ".08em" }}>VOCÊ</span>}</span>
                    <span style={{ fontSize: 12, color: "var(--color-muted)" }}>{m.sheet ? (m.sheet.classe || "Sem classe") + " · NEX " + m.sheet.nex + "%" : "Ainda sem ficha"}</span>
                    {b && <div title={`PV ${b.pv}/${b.max.pv} · PE ${b.pe}/${b.max.pe} · SAN ${b.san}/${b.max.san}`} style={{ display: "flex", gap: 4 }}>{bar(b.pv, b.max.pv, "var(--color-accent)", 3)}{bar(b.pe, b.max.pe, "var(--color-gold)", 2)}{bar(b.san, b.max.san, "var(--color-text)", 2)}</div>}
                    {mine && m.sheet?.full && <button type="button" onClick={() => setSheetOf(me.id)} style={{ ...GOLD, minHeight: 34, padding: "0 12px", borderRadius: 8, fontSize: 13, alignSelf: "flex-start", marginTop: 2 }}>Minha ficha</button>}
                  </div>
                </div>
              );
            })}
            <p style={{ margin: 0, fontSize: 12, color: "var(--color-muted)" }}>Barras: PV · PE · SAN{!v.data.rules.showBars ? " (só as suas, por regra da mesa)" : ""}</p>
          </div>
        </>
      )}
    </section>
  );

  // ---------- iniciativa (jogador) ----------
  const initiative = !isMaster && state.combat.active && (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
      <span style={{ fontSize: 13, color: "var(--color-muted)", marginRight: 4 }}>Iniciativa · Rodada {state.combat.round}</span>
      {state.combat.order.map((o, i) => {
        const t = state.tokens.find((x) => x.id === o.tokenId);
        const cur = i === state.combat.turn, mine = !!t && t.kind === "pc" && t.userId === me.id, npc = o.kind === "npc";
        const c = npc ? EL_COLOR[t?.el || ""]?.c || "var(--color-muted)" : "var(--color-line)";
        const st: React.CSSProperties = cur ? { background: "var(--color-gold)", color: "#0D0D0B", fontWeight: 600, border: "1px solid var(--color-gold)" } : npc ? { background: "var(--color-card)", border: "1px solid " + c, boxShadow: `0 0 10px ${c}55` } : mine ? { background: "var(--color-gold-deep)", border: "1px solid var(--color-gold)" } : { background: "var(--color-card)", border: "1px solid var(--color-line)" };
        return (
          <span key={o.tokenId} aria-current={cur ? "true" : undefined} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 12px 5px 6px", borderRadius: 99, fontSize: 13, ...st }}>
            <Avatar img={t?.img} name={o.name} size={22} />
            {npc && t?.el && <ElementIcon el={t.el} size={14} style={{ color: cur ? "var(--color-bg)" : c }} />}
            {mine ? "Você" : o.name}
          </span>
        );
      })}
    </div>
  );

  const diceTray = !isMaster && (
    <section aria-label="Bandeja de dados" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, padding: tray ? 16 : "10px 12px", borderRadius: 16, background: "var(--color-card)", border: "1px solid var(--color-line)", boxShadow: SHADOW }}>
      <button type="button" aria-expanded={tray} aria-label={tray ? "Recolher bandeja de dados" : "Abrir bandeja de dados"} onClick={() => setTray(!tray)} style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 40, padding: "0 12px", borderRadius: 10, border: "1px solid var(--color-line)", background: "var(--color-bg)", color: "var(--color-text)", font: `500 14px ${FONT}`, cursor: "pointer" }}><Icon d={tray ? I.down : I.up} size={16} />Dados</button>
      {tray && DICE.map((n) => <button key={n} type="button" className="rollbtn" onClick={() => doRoll("d" + n, "1d" + n, "sum")} style={{ minWidth: 56, minHeight: 48, borderRadius: 10, border: "1px solid var(--color-line)", background: "var(--color-bg)", color: "var(--color-text)", font: `700 16px ${FONT}`, cursor: "pointer" }}>d{n}</button>)}
      <span style={{ flex: 1 }} />
      <div aria-live="polite" style={{ display: "flex", alignItems: "center", gap: 14, padding: tray ? "14px 16px" : "8px 16px", borderRadius: 12, background: "var(--color-gold)", color: "#0D0D0B", boxShadow: SHADOW }}>
        <span style={{ fontSize: 13 }}>{last ? last.label : "Último resultado"}</span><span style={{ font: `700 ${tray ? 30 : 22}px/1 ${FONT}` }}>{last ? last.total : "—"}</span>
      </div>
    </section>
  );

  const needSheet = !isMaster && !myMember?.sheetId;
  const headBtn: React.CSSProperties = { width: 44, height: 44, flex: "none", display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 10, border: "1px solid var(--color-line)", background: "var(--color-bg)", color: "var(--color-text)" };

  return (
    <div className="mesa-root" style={{ height: "100vh", display: "flex", flexDirection: "column", background: "var(--color-bg)", backgroundImage: "linear-gradient(180deg, var(--color-card) 0%, var(--color-bg) 100%)", color: "var(--color-text)" }}>
      <header style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 16px", padding: "10px clamp(12px, 2vw, 24px)", background: "var(--color-card)", borderBottom: "1px solid var(--color-line)", position: "relative", zIndex: 30 }}>
        <Link href="/" aria-label="Voltar para a Home" style={headBtn}><Icon d={I.left} size={20} /></Link>
        <div style={{ flex: "1 1 220px", minWidth: 0, display: "flex", flexDirection: "column" }}>
          <span style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 18, fontWeight: 700, color: "var(--color-title)" }}><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.name}</span>{isMaster && <span style={{ fontSize: 11, fontWeight: 600, padding: "2px 8px", borderRadius: 99, background: "var(--color-gold)", color: "#0D0D0B" }}>Mestre</span>}</span>
          <span style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, fontSize: 13, color: "var(--color-muted)" }}>
            {isMaster ? <button type="button" title="Editar numeração" aria-haspopup="dialog" onClick={() => setModal("episode")} style={{ padding: 0, border: 0, background: "none", color: "inherit", font: "inherit", cursor: "pointer" }}>Série {state.ep.serie} · Missão {state.ep.missao} · Episódio {state.ep.episodio}</button> : <>Série {state.ep.serie} · Missão {state.ep.missao} · Episódio {state.ep.episodio}</>}
            {isMaster && (
              <>
                <span>· Código da mesa:</span><b style={{ color: "var(--color-title)", letterSpacing: 2 }}>{showCode ? v.code : "••••"}</b>
                <button type="button" aria-pressed={showCode} onClick={() => setShowCode(!showCode)} style={{ display: "flex", alignItems: "center", gap: 6, minHeight: 28, padding: "0 8px", borderRadius: 8, border: 0, background: "transparent", color: "var(--color-text)", font: `13px ${FONT}`, cursor: "pointer" }}><Icon d={I.eye} size={16} />{showCode ? "Ocultar" : "Mostrar"}</button>
              </>
            )}
          </span>
        </div>
        {!live && <span role="status" style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px", borderRadius: 99, background: "var(--color-bg)", fontSize: 13 }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: "#E06A4E" }} />Reconectando…</span>}
        {audio.blocked && <button type="button" onClick={() => say("Som ativado.")} style={{ ...OUTLINE, minHeight: 36, fontSize: 13 }}>Ativar som da mesa</button>}
        <ThemeButton />
        {isMaster ? (
          <>
            {(realtime || realtimeIssue) && <span role="status" title={realtime ? "Os movimentos chegam aos jogadores na hora." : realtimeIssue} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px", borderRadius: 99, background: "var(--color-bg)", fontSize: 13, cursor: "help" }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: realtime ? "var(--color-accent)" : "#E06A4E" }} />{realtime ? "Tempo real" : "Sem tempo real"}</span>}
            <button type="button" onClick={() => setModal("invite")} style={OUTLINE}>Convidar jogadores</button>
            <button type="button" onClick={async () => { if (await ask({ title: "Encerrar o episódio " + state.ep.episodio + "?", text: "O combate termina e o próximo episódio começa.", ok: "Encerrar" })) void act("episode.end"); }} style={GOLD}>Encerrar episódio</button>
          </>
        ) : (
          <>
            {live && <span style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 12px", borderRadius: 99, background: "var(--color-bg)", fontSize: 13 }}><span style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--color-accent)" }} />Ao vivo · {v.onlineIds.length} na mesa{realtime ? " · tempo real" : realtimeIssue ? <span title={realtimeIssue} style={{ color: "#E06A4E", cursor: "help" }}> · sem tempo real</span> : null}</span>}
            <button type="button" aria-label="Microfone" title="Chat de voz" onClick={() => say("O chat de voz ainda não está disponível nesta versão.")} style={{ ...railBtn(true), boxShadow: SHADOW }}><Icon d={I.mic} /></button>
            {myMember?.sheet?.full && <button type="button" onClick={() => setSheetOf(me.id)} style={OUTLINE}>Minha ficha</button>}
          </>
        )}
      </header>

      <div className="mesa-body" style={{ flex: 1, minHeight: 0, display: "flex" }}>
        {isMaster ? <CombatPanel v={v} act={act} open={left} setOpen={setLeft} onSheet={openToken} onPicker={() => { setPicker(true); setSel(null); }} onNpc={addNpc} onSelect={select} onMemberSheet={setSheetOf} /> : agents}

        <main className="mesa-main" style={{ flex: isMaster ? "999 1 520px" : "999 1 560px", minWidth: 0, minHeight: 0, padding: 20, boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 16, overflowY: "auto" }}>
          {isMaster && (
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <h2 style={{ margin: 0, flex: 1, font: `700 18px ${FONT}`, color: "var(--color-title)" }}>O que os jogadores veem</h2>
              <button type="button" aria-pressed={state.scene.hidden} onClick={() => act("scene", { hidden: !state.scene.hidden })} style={{ minHeight: 44, padding: "0 14px", borderRadius: 10, font: `500 14px ${FONT}`, cursor: "pointer", boxShadow: SHADOW, ...(state.scene.hidden ? { background: "var(--color-gold)", color: "#0D0D0B", border: 0 } : { background: "var(--color-card)", color: "var(--color-text)", border: "1px solid var(--color-line)" }) }}>{state.scene.hidden ? "Mostrar cena" : "Ocultar cena"}</button>
            </div>
          )}
          {initiative}
          {hiddenForMe ? (
            <div className="ph" style={{ flex: 1, minHeight: 340, borderRadius: 16, border: "1px solid var(--color-line)", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center", color: "var(--color-muted)" }}>O mestre ocultou a cena. Aguarde a próxima revelação…</div>
          ) : (
            <MapBoard state={state} isMaster={isMaster} meId={me.id} selected={sel} turnToken={turn?.tokenId ?? null} onSelect={select} onEdit={edit || !(isMaster || (selTk?.kind === "pc" && selTk.userId === me.id)) ? undefined : () => setEdit(true)} onMove={moveToken} onDragPath={state.scene.hidden ? undefined : realtime ? sendMove : saveWhileHeld} remoteMoves={remoteMoves} onDrop={isMaster ? dropOnMap : undefined}
              onRemove={(tid) => { void act("token.remove", { id: tid }); select(null); }} onCrop={isMaster ? (c) => void act("scene", { crop: c }) : undefined} onRotate={isMaster ? () => void act("scene", { rotate: true }) : undefined} onFog={isMaster ? (f) => void act("scene", { fog: f }) : undefined} onGrid={isMaster ? (g) => void act("scene", { grid: g }) : undefined} onPing={(x, y) => void act("ping", { x, y })} onObj={isMaster ? (op) => void act("obj", { op }) : undefined} onBackground={() => setPicker(false)}
              border={isMaster ? "2px solid var(--color-gold)" : "1px solid " + (pc || "var(--color-line)")} glow={pc ? `inset 0 0 90px ${pc}47` : undefined}>
              {presence && !(isMaster && picker) && (
                <span style={{ position: "absolute", top: isMaster ? 58 : 14, left: 14, zIndex: 15, display: "flex", alignItems: "center", gap: 8, padding: "6px 12px 6px 6px", borderRadius: 99, background: "rgb(var(--bg-rgb) / 0.85)", fontSize: 13, pointerEvents: "none" }}><ElementBadge el={presence} size={28} />Presença paranormal: {presence}</span>
              )}
              {isMaster && state.scene.hidden && <span style={{ position: "absolute", left: "50%", top: 12, transform: "translateX(-50%)", zIndex: 15, padding: "4px 12px", borderRadius: 99, background: "#E06A4E", color: "#0D0D0B", fontSize: 13, fontWeight: 600, whiteSpace: "nowrap" }}>Cena oculta para os jogadores</span>}
              {creatureTools}
              {!isMaster && !myToken && myMember?.sheetId && <div style={{ position: "absolute", left: 12, bottom: 12, zIndex: 16 }}><button type="button" onClick={() => act("token.add", { kind: "pc" })} style={{ ...GOLD, minHeight: 40, fontSize: 14 }}>+ Colocar meu token</button></div>}
              {selPanel}
              {show && throwOk && <DiceThrow key={show.n} roll={show.r} onClose={closeShow} />}
              {needSheet && (
                <div role="dialog" aria-label="Escolha seu agente" style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)", zIndex: 19, width: 340, maxWidth: "calc(100% - 24px)", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 12, padding: 18, borderRadius: 16, background: "rgb(var(--card-rgb) / 0.97)", border: "1px solid var(--color-accent)", boxShadow: "0 16px 40px rgba(0,0,0,.7)" }}>
                  <span style={{ font: `700 18px ${FONT}`, color: "var(--color-title)" }}>Escolha seu agente</span>
                  {mySheets.length ? (
                    <>
                      <GlideSelect label="Ficha" options={mySheets.map((s) => ({ value: String(s.id), label: s.label }))} value={pickId} onChange={setPickId} />
                      <button type="button" disabled={!pickId} onClick={() => act("sheet.pick", { sheetId: Number(pickId) })} style={GOLD}>Entrar com esta ficha</button>
                    </>
                  ) : <p style={{ margin: 0, fontSize: 14, color: "var(--color-muted)" }}>Você ainda não tem fichas.</p>}
                  <Link href="/?aba=fichas" style={{ fontSize: 14, color: "var(--color-accent)", textDecoration: "underline" }}>Criar uma ficha nova</Link>
                </div>
              )}
            </MapBoard>
          )}
          {isMaster ? <MediaTray v={v} act={act} pos={audio.pos} dur={audio.dur} current={audio.current} say={say} /> : diceTray}
        </main>

        {show && !throwOk && <RollShow key={show.n} roll={show.r} onClose={closeShow} />}
        <RightPanel v={v} act={act} open={right} setOpen={setRight} tab={tab} setTab={setTab} chan={chan} pickChan={pickChan} unread={unread} hiddenRoll={hiddenRoll} setHiddenRoll={setHiddenRoll} onRoll={rollCmd} focusLib={focusLib} onFocused={() => setFocusLib(null)} />
      </div>

      {openMember?.sheet?.full && openMember.sheetId && (
        <SheetDrawer
          sheet={openMember.sheet.full} sheetId={openMember.sheetId} own={openMember.userId === me.id} mesaId={id} history={openMember.userId === me.id ? history : []}
          onClose={() => setSheetOf(null)}
          onRoll={(label, ex, kind) => doRoll(label, ex, kind, openMember.userId === me.id ? undefined : openMember.sheet!.name, true)}
          onRes={(k, val) => act("res", { sheetId: openMember.sheetId, k, v: val })}
          onCast={(nome) => { const idx = openMember.sheet!.full!.rituais.findIndex((r) => (r.nome || "um ritual") === nome); void act("cast", { sheetId: openMember.sheetId, idx }); }}
        />
      )}
      {threatToken?.threat && resolveThreat(threatToken.threat, v.custom) && (
        <>
          <div onClick={() => setThreatTk(null)} aria-hidden="true" style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(0,0,0,.55)", animation: "shFade .2s ease-out" }} />
          <div style={{ position: "fixed", top: 0, right: 0, bottom: 0, zIndex: 61, width: "min(440px, 100vw)", overflowY: "auto", padding: 12, boxSizing: "border-box", animation: "shIn .28s cubic-bezier(.23,1,.32,1)" }}>
            <ThreatSheet t={resolveThreat(threatToken.threat, v.custom)!} onClose={() => setThreatTk(null)} onRoll={(label, ex) => void doRoll(label, ex, "test", threatToken.name)}
              pv={<span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                {([[-5, "−5"], [-1, "−"]] as const).map(([d, l]) => <button key={l} type="button" aria-label={"Tirar " + -d + " PV"} onClick={() => act("token.update", { id: threatToken.id, patch: { pv: (threatToken.pv ?? 0) + d } })} style={{ ...BTN, minHeight: 32, padding: "0 10px" }}>{l}</button>)}
                <span style={{ fontSize: 18, color: "var(--color-title)" }}>{threatToken.pv} / {threatToken.pvMax}</span>
                <button type="button" aria-label="Dar 1 PV" onClick={() => act("token.update", { id: threatToken.id, patch: { pv: (threatToken.pv ?? 0) + 1 } })} style={{ ...BTN, minHeight: 32, padding: "0 10px" }}>+</button>
              </span>} />
          </div>
        </>
      )}
      {modal === "invite" && <InviteModal v={v} link={link} copy={copy} onClose={() => setModal("")} />}
      {modal === "episode" && (
        <Modal title="Numeração da sessão" onClose={() => setModal("")}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
            {([["serie", "Série"], ["missao", "Missão"], ["episodio", "Episódio"]] as const).map(([k, l]) => (
              <label key={k} className="lb">{l}<input type="number" min={1} max={999} key={state.ep[k]} defaultValue={state.ep[k]} onBlur={(e) => Number(e.target.value) !== state.ep[k] && act("episode", { [k]: Number(e.target.value) })} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} style={{ ...field, width: "100%" }} /></label>
            ))}
          </div>
          <p className="hint">A numeração aparece no topo da mesa para todos. “Encerrar episódio” avança o episódio sozinho.</p>
        </Modal>
      )}
      {toast && <div role="status" style={{ position: "fixed", bottom: 20, left: "50%", transform: "translateX(-50%)", zIndex: 90, padding: "10px 16px", borderRadius: 12, background: "var(--color-card)", border: "1px solid var(--color-accent)", fontSize: 14, boxShadow: "0 12px 28px rgba(0,0,0,.6)", maxWidth: "90vw" }}>{toast}</div>}
    </div>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  return (
    <>
      <div onClick={onClose} aria-hidden="true" style={{ position: "fixed", inset: 0, zIndex: 70, background: "rgba(0,0,0,.6)", animation: "shFade .2s ease-out" }} />
      <div role="dialog" aria-modal="true" aria-label={title} style={{ position: "fixed", left: "50%", top: "50%", transform: "translate(-50%, -50%)", zIndex: 71, width: 520, maxWidth: "calc(100vw - 24px)", maxHeight: "calc(100vh - 24px)", overflowY: "auto", boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 16, padding: 24, borderRadius: 16, background: "var(--color-card)", border: "1px solid var(--color-line)", boxShadow: "0 24px 60px rgba(0,0,0,.7)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}><h2 style={{ margin: 0, flex: 1, font: `700 20px ${FONT}`, color: "var(--color-title)" }}>{title}</h2><button type="button" aria-label="Fechar" onClick={onClose} style={{ width: 40, height: 40, borderRadius: 10, border: "1px solid var(--color-line)", background: "var(--color-bg)", color: "var(--color-text)", cursor: "pointer", fontSize: 18 }}>×</button></div>
        {children}
      </div>
    </>
  );
}

/** "Convidar jogadores": link, código e convite por nome de usuário (como na etapa 4 de Criar campanha). */
function InviteModal({ v, link, copy, onClose }: { v: TableView; link: string; copy: (text: string, what: string) => void; onClose: () => void }) {
  const [invited, setInvited] = useState<{ name: string; status: string }[]>([]);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<string[]>([]);
  const [error, setError] = useState("");
  useEffect(() => { call<{ name: string; status: string }[]>("/api/invites?campanha=" + v.id).then(setInvited).catch(() => {}); }, [v.id, v.members.length]);
  // amigos e seguidores para convidar com um clique
  const [friends, setFriends] = useState<{ username: string; following: boolean; follower: boolean }[]>([]);
  useEffect(() => { call<typeof friends>("/api/amigos").then(setFriends).catch(() => {}); }, []);
  const quick = friends.filter((f) => !invited.some((i) => i.name === f.username) && !v.members.some((m) => m.username === f.username));
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setFound([]); return; }
    const t = setTimeout(() => call<string[]>("/api/users?q=" + encodeURIComponent(term)).then(setFound).catch(() => setFound([])), 200);
    return () => clearTimeout(t);
  }, [q]);
  const invite = async (username: string) => {
    setError("");
    try { const r = await call<{ invited: { name: string; status: string }[] }>("/api/invites", "POST", { campaignId: v.id, username }); setInvited(r.invited); setQ(""); setFound([]); }
    catch (e) { setError((e as Error).message); }
  };
  const options = found.filter((f) => !invited.some((i) => i.name === f));
  return (
    <Modal title="Convidar jogadores" onClose={onClose}>
      <div className="lb">Convite
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <span className="f" style={{ flex: "1 1 240px", display: "flex", alignItems: "center", textTransform: "none", letterSpacing: 0, color: "var(--color-muted)", overflow: "hidden", whiteSpace: "nowrap" }}>{link.replace(/^https?:\/\//, "")}</span>
          <button type="button" onClick={() => copy(link, "Link")} style={OUTLINE}>Copiar link</button>
          <button type="button" onClick={() => copy(v.code, "Código")} title="Copiar código" className="f" style={{ width: "auto", display: "flex", alignItems: "center", gap: 8, textTransform: "none", letterSpacing: 0, cursor: "pointer" }}>Código <b style={{ color: "var(--color-accent)", letterSpacing: 2 }}>{v.code}</b></button>
        </div>
      </div>
      <div className="lb" style={{ position: "relative" }}>Convidar por nome de usuário
        <input className="f" aria-label="Convidar por nome de usuário" value={q} onChange={(e) => { setQ(e.target.value); setError(""); }} onKeyDown={(e) => { if (e.key === "Enter" && q.trim()) { e.preventDefault(); void invite(options.length === 1 ? options[0] : q.trim()); } }} placeholder="Buscar jogadores…" autoComplete="off" />
        {options.length > 0 && (
          <div role="listbox" aria-label="Jogadores encontrados" style={{ position: "absolute", zIndex: 5, left: 0, right: 0, top: "calc(100% + 6px)", padding: 4, borderRadius: 10, background: "var(--color-card)", border: "1px solid var(--color-line)", boxShadow: "0 8px 24px rgba(0,0,0,.45)", display: "grid", gap: 1, textTransform: "none", letterSpacing: 0 }}>
            {options.map((f) => <button key={f} type="button" role="option" aria-selected={false} className="rollbtn" onClick={() => invite(f)} style={{ height: 40, padding: "0 12px", borderRadius: 6, border: "1px solid transparent", background: "transparent", color: "var(--color-text)", font: `15px ${FONT}`, textAlign: "left", cursor: "pointer" }}>{f}</button>)}
          </div>
        )}
      </div>
      {quick.length > 0 && (
        <div className="lb">Seus amigos
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, textTransform: "none", letterSpacing: 0 }}>{quick.slice(0, 24).map((f) => <button key={f.username} type="button" onClick={() => invite(f.username)} title={f.following && f.follower ? "Amigo(a)" : f.following ? "Você segue" : "Segue você"} style={{ minHeight: 36, padding: "0 12px", borderRadius: 99, border: "1px dashed var(--color-accent)", background: "transparent", color: "var(--color-text)", font: '14px "Girassol", serif', cursor: "pointer" }}>+ {f.username}</button>)}</div>
        </div>
      )}
      {error && <p role="alert" style={{ margin: 0, fontSize: 14, color: "#E06A4E" }}>{error}</p>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {!invited.length && <p className="hint">Ninguém convidado por nome ainda. Quem recebe o convite vê um aviso no sino da Home.</p>}
        {invited.map((p) => <span key={p.name} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 10px 6px 6px", borderRadius: 99, background: "var(--color-bg)", border: "1px solid var(--color-line)", fontSize: 14 }}><Avatar name={p.name} size={28} />{p.name}<span style={{ color: p.status === "aceitou" ? "#7FB069" : "var(--color-muted)", fontSize: 12 }}>{p.status}</span></span>)}
      </div>
      <p className="hint">{v.members.length} de {v.data.maxPlayers} jogadores na mesa.</p>
    </Modal>
  );
}
