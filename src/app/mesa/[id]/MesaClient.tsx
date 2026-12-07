"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { call, upload } from "@/lib/client";
import type { Clue, MemberView, Msg, TableState, TableView, Token } from "@/lib/mesa";
import { EL_COLOR, ELEMENTS, type RollResult } from "@/lib/rules";
import { findThreat, THREATS } from "@/lib/threats";
import { ElementIcon } from "@/components/ElementIcon";
import { RollOverlay } from "@/components/RollOverlay";
import { ThreatSheet } from "@/components/ThreatSheet";
import { MapBoard } from "./MapBoard";
import { SheetDrawer } from "./SheetDrawer";

const DICE = [4, 6, 8, 10, 12, 20, 100];
const MAPS = [["/img/mapas/mapa-1.png", "Mapa 1"], ["/img/mapas/mapa-2.png", "Mapa 2"]];
const pill = (on: boolean) => "flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium " + (on ? "border-0 bg-gold text-bg" : "border border-line bg-bg text-text");
const seg = (on: boolean) => "min-h-9 flex-1 cursor-pointer rounded-lg text-[13px] " + (on ? "border-0 bg-gold font-semibold text-bg" : "border border-line bg-bg text-text");
const railBtn = "flex h-10 w-10 flex-none cursor-pointer items-center justify-center rounded-[10px] border border-line bg-card text-text";

export function MesaClient({ initial, mySheets }: { initial: TableView; mySheets: { id: number; label: string }[] }) {
  const [v, setV] = useState(initial);
  const { id, isMaster, me } = v;
  const [tab, setTab] = useState<"chat" | "clues" | "mesa">("chat");
  const [chan, setChan] = useState("all"); // "all" | "priv:<userId>" | "gm"
  const [unread, setUnread] = useState<Record<string, number>>({});
  const [left, setLeft] = useState(true);
  const [right, setRight] = useState(true);
  const [sel, setSel] = useState<string | null>(null);
  const [sheetOf, setSheetOf] = useState<number | null>(null); // userId da ficha aberta
  const [threatTk, setThreatTk] = useState<string | null>(null);
  const [roll, setRoll] = useState<RollResult | null>(null);
  const [last, setLast] = useState<RollResult | null>(null);
  const [hiddenRoll, setHiddenRoll] = useState(false);
  const [toast, setToast] = useState("");
  const [live, setLive] = useState(false);
  const [draft, setDraft] = useState("");
  const [expr, setExpr] = useState("");
  const chanRef = useRef(chan); chanRef.current = chan;
  const tabRef = useRef(tab); tabRef.current = tab;
  const logEnd = useRef<HTMLDivElement>(null);

  const say = useCallback((t: string) => { setToast(t); setTimeout(() => setToast((cur) => (cur === t ? "" : cur)), 4000); }, []);
  const act = useCallback(async <T = unknown,>(type: string, payload: Record<string, unknown> = {}): Promise<T | null> => {
    try { return (await call<{ result: T }>(`/api/campaigns/${id}/action`, "POST", { type, ...payload })).result; }
    catch (e) { say((e as Error).message); return null; }
  }, [id, say]);

  // ---- tempo real (SSE) ----
  useEffect(() => {
    const es = new EventSource(`/api/campaigns/${id}/events`);
    let first = true;
    const chanOf = (m: Msg) => (m.scope === "all" ? "all" : m.scope === "gm" ? "gm" : "priv:" + m.peer);
    es.addEventListener("hello", () => {
      setLive(true);
      if (!first) call<TableView>(`/api/campaigns/${id}`).then(setV).catch(() => {}); // reconectou: ressincroniza
      first = false;
    });
    es.addEventListener("state", (e) => { const state = JSON.parse((e as MessageEvent).data) as TableState; setV((c) => ({ ...c, state })); });
    es.addEventListener("members", (e) => { const members = JSON.parse((e as MessageEvent).data) as MemberView[]; setV((c) => ({ ...c, members })); });
    es.addEventListener("clues", (e) => { const d = JSON.parse((e as MessageEvent).data) as { clues: Clue[]; hiddenClues: number }; setV((c) => ({ ...c, ...d })); });
    es.addEventListener("presence", (e) => { const onlineIds = JSON.parse((e as MessageEvent).data) as number[]; setV((c) => ({ ...c, onlineIds, members: c.members.map((m) => ({ ...m, online: onlineIds.includes(m.userId) })) })); });
    es.addEventListener("msg", (e) => {
      const m = JSON.parse((e as MessageEvent).data) as Msg;
      setV((c) => (c.messages.some((x) => x.id === m.id) ? c : { ...c, messages: [...c.messages, m].slice(-400) }));
      const k = chanOf(m);
      if (m.userId !== me.id && (k !== chanRef.current || tabRef.current !== "chat")) setUnread((u) => ({ ...u, [k]: (u[k] || 0) + 1 }));
    });
    es.onerror = () => setLive(false);
    return () => es.close();
  }, [id, me.id]);

  const myMember = v.members.find((m) => m.userId === me.id);
  const myToken = v.state.tokens.find((t) => t.kind === "pc" && t.userId === me.id);
  const selTk = v.state.tokens.find((t) => t.id === sel) || null;
  const openMember = sheetOf != null ? v.members.find((m) => m.userId === sheetOf) : null;
  const threatToken = v.state.tokens.find((t) => t.id === threatTk);
  const turn = v.state.combat.active ? v.state.combat.order[v.state.combat.turn] : null;
  const myChan = isMaster ? chan : chan === "all" ? "all" : "priv:" + me.id;

  const channels = useMemo(() => {
    const list = [{ id: "all", label: "Geral", priv: false }];
    if (isMaster) { v.members.forEach((m) => list.push({ id: "priv:" + m.userId, label: m.sheet?.name || m.username, priv: true })); list.push({ id: "gm", label: "Ocultas", priv: true }); }
    else list.push({ id: "priv:" + me.id, label: "Mestre", priv: true });
    return list;
  }, [isMaster, v.members, me.id]);
  const log = v.messages.filter((m) => (myChan === "all" ? m.scope === "all" : myChan === "gm" ? m.scope === "gm" : m.scope === "priv" && "priv:" + m.peer === myChan));
  useEffect(() => { logEnd.current?.scrollIntoView({ block: "end" }); }, [log.length, tab, myChan]);
  const pickChan = (c: string) => { setChan(c); setUnread((u) => ({ ...u, [c]: 0 })); };
  const totalUnread = Object.values(unread).reduce((a, b) => a + b, 0);

  const doRoll = async (label: string, ex: string, kind: "test" | "sum", as?: string) => {
    const r = await act<RollResult>("roll", { label, expr: ex, kind, hidden: isMaster && hiddenRoll, as });
    if (r) { setRoll(r); setLast(r); }
  };
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    if (myChan === "gm") { say("O canal “Ocultas” só guarda as rolagens escondidas do mestre."); return; }
    setDraft("");
    await act("chat", myChan === "all" ? { text, channel: "geral" } : { text, channel: "priv", peer: Number(myChan.split(":")[1]) });
  };
  const moveToken = useCallback((tid: string, x: number, y: number) => {
    setV((c) => ({ ...c, state: { ...c.state, tokens: c.state.tokens.map((t) => (t.id === tid ? { ...t, x, y } : t)) } }));
    void act("token.move", { id: tid, x, y });
  }, [act]);
  const copy = async (text: string, what: string) => { try { await navigator.clipboard.writeText(text); say(what + " copiado."); } catch { say(text); } };
  const uploadMap = async (file?: File) => { if (!file) return; try { const f = await upload(file); await act("scene", { map: f.url }); } catch (e) { say((e as Error).message); } };
  const openToken = (t: Token) => { if (t.kind === "npc") { if (isMaster && t.threat) setThreatTk(t.id); } else if (t.userId != null) setSheetOf(t.userId); };
  const canOpen = (m: MemberView) => !!m.sheet?.full;

  // ---------- pedaços da tela ----------
  const Bars = ({ m }: { m: MemberView }) => m.sheet?.bars ? (
    <div className="flex gap-1" title={`PV ${m.sheet.bars.pv}/${m.sheet.bars.max.pv} · PE ${m.sheet.bars.pe}/${m.sheet.bars.max.pe} · SAN ${m.sheet.bars.san}/${m.sheet.bars.max.san}`}>
      {([["pv", "#E9C25A"], ["pe", "#D9A714"], ["san", "#F5F0E1"]] as const).map(([k, color]) => (
        <span key={k} className="h-[5px] flex-1 overflow-hidden rounded-sm bg-bg"><span className="block h-full" style={{ width: (m.sheet!.bars!.max[k] ? Math.round((m.sheet!.bars![k] / m.sheet!.bars!.max[k]) * 100) : 0) + "%", background: color }} /></span>
      ))}
    </div>
  ) : null;

  const agents = (
    <div className="flex flex-col gap-3">
      <h2 className="m-0 text-[15px] font-bold uppercase tracking-[0.08em] text-muted">Agentes</h2>
      {!v.members.length && <p className="m-0 text-sm text-muted">Nenhum jogador entrou ainda. {isMaster ? "Envie o código da mesa para o grupo." : ""}</p>}
      {v.members.map((m) => {
        const mine = m.userId === me.id;
        return (
          <div key={m.userId} className="flex gap-3 rounded-xl border bg-card p-3" style={{ borderColor: mine ? "#D9A714" : "#3A3830" }}>
            <span className="ph relative h-11 w-11 flex-none rounded-full border-2" style={{ borderColor: m.online ? "#7FB069" : "#3A3830", ...(m.sheet?.portrait ? { background: `url(/api/files/${m.sheet.portrait}) center/cover` } : {}) }} title={m.online ? "Na mesa" : "Fora da mesa"} />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="flex items-center gap-1.5 text-sm font-semibold text-title"><span className="truncate">{m.sheet?.name || m.username}</span>{mine && <span className="rounded-md bg-gold px-1.5 py-px text-[10px] tracking-wider text-bg">VOCÊ</span>}</span>
              <span className="text-xs text-muted">{m.sheet ? `${m.sheet.classe || "Sem classe"} · NEX ${m.sheet.nex}% · ${m.username}` : m.username + " · sem ficha"}</span>
              <Bars m={m} />
              {canOpen(m) && <button type="button" onClick={() => setSheetOf(m.userId)} className={"btn btn-sm mt-1 self-start " + (mine ? "btn-gold" : "btn-ghost")}>{mine ? "Minha ficha" : "Ver ficha"}</button>}
            </div>
          </div>
        );
      })}
      <p className="m-0 text-xs text-muted">Barras: PV · PE · SAN{!v.data.rules.showBars && !isMaster ? " (só as suas, por regra da mesa)" : ""}</p>
    </div>
  );

  const pickSheet = !isMaster && !myMember?.sheetId && (
    <div className="flex flex-col gap-2 rounded-xl border border-dashed border-accent p-3">
      <p className="m-0 text-sm font-semibold text-title">Escolha seu agente</p>
      {mySheets.length ? (
        <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void act("sheet.pick", { sheetId: Number(new FormData(e.currentTarget).get("sheet")) }); }}>
          <select name="sheet" className="f" aria-label="Ficha">{mySheets.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
          <button className="btn btn-gold btn-sm">Entrar com esta ficha</button>
        </form>
      ) : <p className="m-0 text-sm text-muted">Você ainda não tem fichas.</p>}
      <Link href="/?aba=fichas" className="text-sm text-accent underline">Criar uma ficha nova</Link>
    </div>
  );

  const [search, setSearch] = useState("");
  const threatList = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (q) return THREATS.filter((t) => t.name.toLowerCase().includes(q)).slice(0, 8);
    return v.threats.map((n) => findThreat(n)!).filter(Boolean);
  }, [search, v.threats]);
  const combat = isMaster && (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2"><h2 className="m-0 flex-1 text-[15px] font-bold uppercase tracking-[0.08em] text-muted">Combate{v.state.combat.active ? " · Rodada " + v.state.combat.round : ""}</h2></div>
      {v.state.combat.order.map((o, i) => {
        const t = v.state.tokens.find((x) => x.id === o.tokenId);
        const cur = i === v.state.combat.turn;
        return (
          <div key={o.tokenId} className="flex items-center gap-2 rounded-[10px] px-2.5 py-2 text-sm" style={{ background: cur ? "#3C3316" : "#1A1A16", border: "1px solid " + (cur ? "#D9A714" : "#3A3830") }}>
            <span className="w-7 text-center font-bold text-accent">{o.init}</span>
            <button onClick={() => setSel(o.tokenId)} className="min-w-0 flex-1 cursor-pointer truncate border-0 bg-transparent p-0 text-left text-sm text-title">{o.name}</button>
            {t?.kind === "npc" && t.pvMax != null && (
              <span className="flex items-center gap-1 text-xs text-muted">
                <button aria-label={"Tirar 1 PV de " + o.name} onClick={() => act("token.update", { id: t.id, patch: { pv: (t.pv ?? 0) - 1 } })} className="h-6 w-6 cursor-pointer rounded border border-line bg-bg text-text">−</button>
                <input aria-label={"PV de " + o.name} key={t.pv} defaultValue={t.pv} onBlur={(e) => Number(e.target.value) !== t.pv && act("token.update", { id: t.id, patch: { pv: Number(e.target.value) } })} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} className="w-11 rounded border border-line bg-bg text-center text-xs text-title" />/{t.pvMax}
                <button aria-label={"Dar 1 PV a " + o.name} onClick={() => act("token.update", { id: t.id, patch: { pv: (t.pv ?? 0) + 1 } })} className="h-6 w-6 cursor-pointer rounded border border-line bg-bg text-text">+</button>
              </span>
            )}
          </div>
        );
      })}
      <div className="flex flex-wrap gap-2">
        <button onClick={() => act("combat.init")} className="btn btn-gold btn-sm flex-1">{v.state.combat.active ? "Rolar de novo" : "Rolar iniciativa de todos"}</button>
        {v.state.combat.active && <><button onClick={() => act("combat.next")} className="btn btn-line btn-sm flex-1">Próximo turno</button><button onClick={() => act("combat.end")} className="btn btn-ghost btn-sm">Encerrar</button></>}
      </div>
      <h2 className="m-0 mt-2 text-[15px] font-bold uppercase tracking-[0.08em] text-muted">Ameaças</h2>
      <input className="f !min-h-9 text-sm" placeholder="Buscar no bestiário" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Buscar ameaça" />
      {threatList.map((t) => (
        <div key={t.name} className="flex items-center gap-2 text-sm">
          <ElementIcon el={t.el} style={{ color: EL_COLOR[t.el].c }} /><span className="min-w-0 flex-1 truncate">{t.name} <span className="text-xs text-muted">VD {t.vd}</span></span>
          <button onClick={() => act("token.add", { kind: "npc", threat: t.name })} className="btn btn-ghost btn-sm !min-h-8">+ Token</button>
        </div>
      ))}
      {!threatList.length && <p className="m-0 text-[13px] text-muted">{search ? "Nenhuma ameaça encontrada." : <>Nada salvo nesta campanha. Busque acima ou salve em <Link href="/ameacas" className="text-accent underline">Ameaças</Link>.</>}</p>}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; const name = String(new FormData(f).get("npc") || ""); if (name.trim()) { void act("token.add", { kind: "npc", name }); f.reset(); } }}>
        <input name="npc" className="f !min-h-9 text-sm" placeholder="Nome do NPC" aria-label="Nome do NPC" maxLength={40} /><button className="btn btn-dash btn-sm">+ NPC</button>
      </form>
    </div>
  );

  const selPanel = selTk && (() => {
    const mine = selTk.kind === "pc" && selTk.userId === me.id;
    const canEdit = isMaster || mine;
    const hasSheet = selTk.kind === "pc" ? !!v.members.find((m) => m.userId === selTk.userId)?.sheet?.full : isMaster && !!selTk.threat;
    const addRing = (t: "buff" | "debuff") => { const l = prompt(t === "buff" ? "Nome do efeito positivo (ex.: Protegido)" : "Nome da condição (ex.: Abalado)"); if (l?.trim()) void act("token.update", { id: selTk.id, patch: { rings: [...selTk.rings, { t, l: l.trim() }] } }); };
    return (
      <div className="absolute right-3 top-3 z-20 flex w-[270px] max-w-[calc(100%-24px)] flex-col gap-2.5 rounded-xl border border-accent bg-card/95 p-3 shadow-[0_12px_28px_rgba(0,0,0,.6)]">
        <div className="flex items-center gap-2"><span className="flex-1 truncate text-[15px] text-title">{selTk.name}</span><button type="button" aria-label="Fechar" onClick={() => setSel(null)} className="h-8 w-8 cursor-pointer rounded-lg border border-line bg-transparent text-text">×</button></div>
        <span className="text-[13px] text-muted">Efeitos: {selTk.rings.length ? selTk.rings.map((r) => r.l).join(", ") : "nenhum"}</span>
        {hasSheet && <button type="button" onClick={() => openToken(selTk)} className="btn btn-line btn-sm">Ver ficha</button>}
        {canEdit && (
          <>
            <div className="flex flex-col gap-1.5"><span className="text-xs text-muted">Formato</span><div className="flex gap-1">{([["circle", "Círculo"], ["square", "Quadrado"]] as const).map(([k, l]) => <button key={k} type="button" onClick={() => act("token.update", { id: selTk.id, patch: { shape: k } })} className={seg(selTk.shape === k)}>{l}</button>)}</div></div>
            <div className="flex flex-col gap-1.5"><span className="text-xs text-muted">Tamanho</span><div className="flex gap-1">{([["s", "P"], ["m", "M"], ["l", "G"], ["xl", "GG"]] as const).map(([k, l]) => <button key={k} type="button" onClick={() => act("token.update", { id: selTk.id, patch: { size: k } })} className={seg(selTk.size === k)}>{l}</button>)}</div></div>
          </>
        )}
        {isMaster && (
          <>
            <div className="flex gap-1"><button type="button" onClick={() => addRing("buff")} className="btn btn-ghost btn-sm flex-1 !border-ok">+ Buff</button><button type="button" onClick={() => addRing("debuff")} className="btn btn-ghost btn-sm flex-1 !border-err">+ Debuff</button></div>
            {selTk.rings.length > 0 && <div className="flex flex-wrap gap-1"><span className="w-full text-xs text-muted">Anéis ativos · clique para remover</span>{selTk.rings.map((r, i) => <button key={i} type="button" onClick={() => act("token.update", { id: selTk.id, patch: { rings: selTk.rings.filter((_, j) => j !== i) } })} className="cursor-pointer rounded-full bg-bg px-2 py-0.5 text-xs" style={{ border: "1px solid " + (r.t === "buff" ? "#7FB069" : "#E06A4E"), color: r.t === "buff" ? "#7FB069" : "#E06A4E" }}>{r.l} ×</button>)}</div>}
            <button type="button" onClick={() => { void act("token.remove", { id: selTk.id }); setSel(null); }} className="btn btn-ghost btn-sm">Remover token</button>
          </>
        )}
        {mine && <><button type="button" onClick={() => { void act("token.remove", { id: selTk.id }); setSel(null); }} className="btn btn-ghost btn-sm">Recolher meu token</button><span className="text-xs text-off">Arraste para mover · setas também</span></>}
        {!canEdit && <span className="text-xs text-off">Só o mestre move este token.</span>}
      </div>
    );
  })();

  const msgStyle = (m: Msg): React.CSSProperties => {
    const base: React.CSSProperties = { padding: "10px 12px", borderRadius: 10, fontSize: 14, lineHeight: 1.4, wordBreak: "break-word" };
    if (m.kind === "roll") return { ...base, background: "#0D0D0B", border: "1px dashed " + (m.scope === "gm" ? "#8FB3D9" : "#E9C25A") };
    if (m.kind === "system") return { ...base, background: "#0D0D0B", border: "1px dashed #3A3830", color: "#C9C3B0" };
    const gm = m.userId === v.ownerId;
    return { ...base, background: "#1A1A16", border: "1px solid " + (gm ? "#D9A714" : "#3A3830"), boxShadow: m.scope === "priv" ? "inset 3px 0 0 #8FB3D9" : undefined };
  };

  const chat = (
    <>
      <div className="flex flex-wrap gap-1.5 px-3 pt-3">
        {channels.map((c) => (
          <button key={c.id} type="button" onClick={() => pickChan(c.id)} className={pill(myChan === c.id)}>
            {c.priv && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>}
            {c.label}{myChan !== c.id && unread[c.id] ? <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-err px-1 text-[11px] font-bold text-bg">{unread[c.id]}</span> : null}
          </button>
        ))}
      </div>
      <p className="mx-3 mb-0 mt-2 text-xs text-muted">{myChan === "all" ? "Todos na mesa veem este canal." : myChan === "gm" ? "Rolagens ocultas: só você vê." : isMaster ? "Conversa privada com este jogador." : "Só você e o mestre veem este canal."}</p>
      <div className="flex min-h-[200px] flex-1 flex-col gap-2.5 overflow-y-auto px-4 py-3" aria-live="polite">
        {!log.length && <p className="m-0 text-sm text-off">Nenhuma mensagem ainda.</p>}
        {log.map((m) => (
          <div key={m.id} style={msgStyle(m)}>
            <span className="mb-0.5 block text-xs text-muted">{m.kind === "roll" ? "Rolagem · " + m.who : m.who}{m.scope === "priv" ? " · privado" : ""}</span>
            {m.text}
          </div>
        ))}
        <div ref={logEnd} />
      </div>
      <form onSubmit={send} className="flex gap-2 border-t border-line p-3">
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={myChan === "all" ? "Mensagem para a mesa" : "Mensagem privada"} aria-label="Mensagem" autoComplete="off" maxLength={1000} className="f !bg-card text-sm" />
        <button type="submit" className="btn btn-gold btn-sm !min-h-11">Enviar</button>
      </form>
    </>
  );

  const clueBox = (c: Clue) => {
    const priv = c.vis === "user", hid = c.vis === "gm";
    const label = c.kind === "principal" ? "Pista principal" : c.kind === "complementar" ? "Complementar" + (c.by && c.by !== "Mestre" ? " · encontrada por " + c.by : "") : "Anotação do grupo · " + (c.by || "");
    return (
      <div key={c.id} className="rounded-[10px] bg-card p-3 text-sm shadow-gold" style={{ border: "1px " + (hid ? "dashed #3A3830" : "solid " + (priv ? "#8FB3D9" : c.kind === "principal" ? "#E9C25A" : "#3A3830")), opacity: hid ? 0.75 : 1 }}>
        <span className="mb-1 block text-xs" style={{ color: priv ? "#BFD3EA" : "#C9C3B0" }}>{label}{priv ? (isMaster ? " · só para " + (v.members.find((m) => m.userId === c.peer)?.username || "jogador") : " · só você vê · revelada pelo mestre") : hid ? " · ainda não descoberta" : ""}</span>
        <span className="whitespace-pre-wrap">{c.text}</span>
        {isMaster && c.kind !== "nota" && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {c.vis !== "all" && <button onClick={() => act("clue.reveal", { id: c.id, vis: "all" })} className="btn btn-gold btn-sm !min-h-8">Revelar a todos</button>}
            {v.members.length > 0 && <select aria-label="Revelar só para" value="" onChange={(e) => e.target.value && act("clue.reveal", { id: c.id, vis: "user", peer: Number(e.target.value), by: v.members.find((m) => m.userId === Number(e.target.value))?.sheet?.name })} className="f !min-h-8 !w-auto text-[13px]"><option value="">Só para…</option>{v.members.map((m) => <option key={m.userId} value={m.userId}>{m.sheet?.name || m.username}</option>)}</select>}
            {c.vis !== "gm" && <button onClick={() => act("clue.reveal", { id: c.id, vis: "gm" })} className="btn btn-ghost btn-sm !min-h-8">Ocultar</button>}
            <button onClick={() => act("clue.remove", { id: c.id })} className="btn btn-ghost btn-sm !min-h-8">Apagar</button>
          </div>
        )}
        {c.kind === "nota" && (isMaster || c.by === (myMember?.sheet?.name || me.username)) && <button onClick={() => act("clue.remove", { id: c.id })} className="btn btn-ghost btn-sm mt-2 !min-h-8">Apagar</button>}
      </div>
    );
  };
  const clues = (
    <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto p-4">
      <p className="m-0 text-[13px] text-muted">Ficha de investigação compartilhada</p>
      {v.clues.map(clueBox)}
      {!isMaster && Array.from({ length: v.hiddenClues }, (_, i) => <div key={"h" + i} className="rounded-[10px] border border-dashed border-line p-3 text-sm text-muted">Pista ainda não descoberta</div>)}
      {!v.clues.length && !v.hiddenClues && <p className="m-0 text-sm text-off">Nenhuma pista registrada.</p>}
      <form className="mt-1 flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget, d = new FormData(f); if (String(d.get("text")).trim()) { void act("clue.add", { text: d.get("text"), kind: d.get("kind") || "nota", vis: d.get("now") ? "all" : "gm" }); f.reset(); } }}>
        <textarea name="text" className="f !min-h-[72px] !bg-card text-sm" placeholder={isMaster ? "Descrição da pista" : "Anotação para o grupo"} aria-label={isMaster ? "Nova pista" : "Nova anotação"} maxLength={1000} />
        {isMaster && <div className="flex flex-wrap items-center gap-3 text-[13px]"><select name="kind" className="f !min-h-9 !w-auto text-[13px]" aria-label="Tipo"><option value="complementar">Complementar</option><option value="principal">Principal</option><option value="nota">Anotação</option></select><label className="flex items-center gap-1.5"><input type="checkbox" name="now" />Revelar agora</label></div>}
        <button className="btn btn-dash btn-sm">{isMaster ? "+ Pista" : "+ Anotação do grupo"}</button>
      </form>
    </div>
  );

  const link = typeof window !== "undefined" ? window.location.origin + "/convite/" + v.code : "/convite/" + v.code;
  const mesaTab = isMaster && (
    <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4 text-sm">
      <div className="flex flex-col gap-2 rounded-xl border border-dashed border-accent p-3">
        <span className="text-xs uppercase tracking-wider text-muted">Convite</span>
        <span className="text-2xl font-bold tracking-[0.25em] text-title">{v.code}</span>
        <div className="flex gap-2"><button onClick={() => copy(v.code, "Código")} className="btn btn-ghost btn-sm flex-1">Copiar código</button><button onClick={() => copy(link, "Link")} className="btn btn-gold btn-sm flex-1">Copiar link</button></div>
        <span className="text-xs text-muted">{v.members.length} de {v.data.maxPlayers} jogadores</span>
      </div>
      <div className="lb">Numeração
        <div className="grid grid-cols-3 gap-2 normal-case tracking-normal">
          {([["serie", "Série"], ["missao", "Missão"], ["episodio", "Episódio"]] as const).map(([k, l]) => <label key={k} className="flex flex-col gap-1 text-xs text-muted">{l}<input key={v.state.ep[k]} type="number" min={1} defaultValue={v.state.ep[k]} onBlur={(e) => Number(e.target.value) !== v.state.ep[k] && act("episode", { [k]: Number(e.target.value) })} className="f !min-h-9" /></label>)}
        </div>
      </div>
      <div className="lb">Mapa da cena
        <div className="flex flex-wrap gap-2 normal-case tracking-normal">
          {MAPS.map(([src, l]) => <button key={src} onClick={() => act("scene", { map: src })} className={pill(v.state.scene.map === src)}>{l}</button>)}
          <button onClick={() => act("scene", { map: null })} className={pill(!v.state.scene.map)}>Sem mapa</button>
          <label className="btn btn-dash btn-sm cursor-pointer">+ Enviar mapa<input type="file" accept="image/*" className="sr-only" onChange={(e) => uploadMap(e.target.files?.[0])} /></label>
        </div>
      </div>
      <div className="lb">Presença paranormal
        <div className="flex flex-wrap gap-1.5 normal-case tracking-normal">
          <button onClick={() => act("scene", { presence: null })} className={pill(!v.state.scene.presence)}>Nenhuma</button>
          {ELEMENTS.map((e) => <button key={e} onClick={() => act("scene", { presence: e })} className={pill(v.state.scene.presence === e)}><ElementIcon el={e} size={14} style={{ color: v.state.scene.presence === e ? "#0D0D0B" : EL_COLOR[e].c }} />{e}</button>)}
        </div>
      </div>
      <label className="flex cursor-pointer items-center gap-2.5"><input type="checkbox" checked={v.state.scene.hidden} onChange={(e) => act("scene", { hidden: e.target.checked })} /><span><span className="block text-title">Ocultar cena</span><span className="text-xs text-muted">Jogadores não veem mapa nem tokens enquanto você prepara</span></span></label>
      <label className="flex cursor-pointer items-center gap-2.5"><input type="checkbox" checked={hiddenRoll} onChange={(e) => setHiddenRoll(e.target.checked)} /><span><span className="block text-title">Rolagem oculta</span><span className="text-xs text-muted">Suas rolagens vão para o canal “Ocultas” (só o mestre vê)</span></span></label>
      <button onClick={() => confirm("Encerrar o episódio " + v.state.ep.episodio + "?") && act("episode.end")} className="btn btn-line mt-auto">Encerrar episódio</button>
    </div>
  );

  const tabs = [["chat", "Chat"], ["clues", "Pistas"], ...(isMaster ? [["mesa", "Mesa"]] : [])] as ["chat" | "clues" | "mesa", string][];
  const onlineN = v.onlineIds.length;

  return (
    <div className="flex min-h-screen flex-col lg:h-screen">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-card px-4 py-2.5 md:px-6">
        <Link href="/" aria-label="Voltar para a Home" className="flex h-11 w-11 items-center justify-center rounded-[10px] border border-line"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg></Link>
        <div className="flex min-w-[min(220px,60vw)] flex-1 flex-col">
          <span className="flex items-center gap-2 text-lg font-bold text-title"><span className="truncate">{v.name}</span>{isMaster && <span className="rounded-full bg-gold px-2 py-0.5 text-[11px] font-semibold text-bg">Mestre</span>}</span>
          <span className="text-[13px] text-muted">Série {v.state.ep.serie} · Missão {v.state.ep.missao} · Episódio {v.state.ep.episodio}{isMaster ? " · Código da mesa: " : ""}{isMaster && <b className="tracking-widest text-title">{v.code}</b>}</span>
        </div>
        <span className="flex items-center gap-2 rounded-full bg-bg px-3 py-2 text-[13px]"><span className="h-2 w-2 rounded-full" style={{ background: live ? "#7FB069" : "#E06A4E" }} />{live ? `Ao vivo · ${onlineN} na mesa` : "Reconectando…"}</span>
        {isMaster ? <button onClick={() => copy(link, "Link de convite")} className="btn btn-line">Convidar jogadores</button>
          : myMember?.sheetId ? <button onClick={() => setSheetOf(me.id)} className="btn btn-line">Minha ficha</button> : null}
      </header>

      <div className="flex min-h-0 flex-1 flex-wrap lg:flex-nowrap">
        <aside className={"flex flex-col border-line bg-bg/50 max-lg:w-full max-lg:border-b lg:border-r " + (left ? "lg:w-[300px] lg:flex-none" : "items-center gap-2.5 py-3 lg:w-[60px] lg:flex-none")}>
          {left ? (
            <div className="flex flex-col gap-4 overflow-y-auto p-4">
              <button onClick={() => setLeft(false)} aria-label="Recolher painel" className={railBtn + " self-end max-lg:hidden"}>«</button>
              {pickSheet}{combat}{agents}
            </div>
          ) : <><button onClick={() => setLeft(true)} aria-label="Abrir painel de agentes" className={railBtn}>»</button><span className="text-[13px] uppercase tracking-[0.12em] text-muted max-lg:hidden" style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}>{isMaster ? "Combate e agentes" : "Agentes"}</span></>}
        </aside>

        <main className="flex min-w-0 flex-[999_1_480px] flex-col gap-3.5 p-4">
          {v.state.combat.active && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-[13px] text-muted">Iniciativa · Rodada {v.state.combat.round}</span>
              {v.state.combat.order.map((o, i) => <span key={o.tokenId} className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px]" style={i === v.state.combat.turn ? { background: "#D9A714", color: "#0D0D0B", fontWeight: 600 } : { background: "#1A1A16", border: "1px solid #3A3830" }}>{o.name}</span>)}
              {turn && myToken && turn.tokenId === myToken.id && <span className="text-[13px] font-semibold text-accent">É a sua vez!</span>}
            </div>
          )}
          {!isMaster && v.state.scene.hidden ? (
            <div className="ph flex min-h-[360px] flex-1 items-center justify-center rounded-2xl border border-line p-6 text-center text-muted">O mestre ocultou a cena. Aguarde a próxima revelação…</div>
          ) : (
            <MapBoard state={v.state} isMaster={isMaster} meId={me.id} selected={sel} turnToken={turn?.tokenId ?? null} onSelect={setSel} onMove={moveToken} onRemove={(tid) => { void act("token.remove", { id: tid }); setSel(null); }}>
              {isMaster && v.state.scene.hidden && <span className="absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded-full bg-err px-3 py-1 text-[13px] font-semibold text-bg">Cena oculta para os jogadores</span>}
              {!isMaster && !myToken && <div className="absolute bottom-3.5 left-3.5 z-20"><button type="button" onClick={() => act("token.add", { kind: "pc" })} className="btn btn-gold btn-sm">+ Colocar meu token</button></div>}
              {selPanel}
            </MapBoard>
          )}
          <section className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-card px-3 py-2.5">
            <span className="mr-1 flex items-center gap-2 text-sm text-muted"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M12 2l9 5v10l-9 5-9-5V7z" /></svg>Dados</span>
            {DICE.map((n) => <button key={n} onClick={() => doRoll("d" + n, "1d" + n, "sum")} className="min-h-11 min-w-[52px] cursor-pointer rounded-[10px] border border-line bg-bg text-[15px] font-bold text-text hover:border-gold">d{n}</button>)}
            <form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); if (expr.trim()) void doRoll("Rolagem livre", expr, "sum"); }}>
              <input value={expr} onChange={(e) => setExpr(e.target.value)} placeholder="2d6+3" aria-label="Rolagem livre" className="f !min-h-11 !w-24 text-sm" /><button className="btn btn-ghost btn-sm !min-h-11">Rolar</button>
            </form>
            {isMaster && <label className="flex cursor-pointer items-center gap-1.5 text-[13px] text-muted"><input type="checkbox" checked={hiddenRoll} onChange={(e) => setHiddenRoll(e.target.checked)} />Oculta</label>}
            <span className="flex-1" />
            <div className="flex min-h-11 items-center gap-3 rounded-xl bg-gold px-4 py-1 text-bg" aria-live="polite"><span className="text-[13px]">{last ? last.label : "Última rolagem"}</span><span className="text-[26px] font-bold">{last ? last.total : "—"}</span></div>
          </section>
        </main>

        <aside className={"flex flex-col border-line bg-bg/50 max-lg:w-full max-lg:border-t lg:border-l " + (right ? "lg:w-[350px] lg:flex-none" : "items-center gap-2.5 py-3 lg:w-[60px] lg:flex-none")}>
          {right ? (
            <>
              <div className="flex gap-1.5 border-b border-line p-3">
                {tabs.map(([tid, label]) => <button key={tid} onClick={() => { setTab(tid); if (tid === "chat") setUnread((u) => ({ ...u, [myChan]: 0 })); }} className={"min-h-11 flex-1 cursor-pointer rounded-lg border-0 text-sm font-medium " + (tab === tid ? "bg-gold text-bg" : "bg-card text-text")}>{label}{tid === "chat" && tab !== "chat" && totalUnread ? ` (${totalUnread})` : ""}</button>)}
                <button onClick={() => setRight(false)} aria-label="Recolher painel" className={railBtn + " max-lg:hidden"}>»</button>
              </div>
              {tab === "chat" ? chat : tab === "clues" ? clues : mesaTab}
            </>
          ) : <><button onClick={() => setRight(true)} aria-label="Abrir chat e pistas" className={railBtn}>«</button>{totalUnread > 0 && <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-err px-1 text-[11px] font-bold text-bg">{totalUnread}</span>}</>}
        </aside>
      </div>

      {openMember?.sheet?.full && openMember.sheetId && (
        <SheetDrawer
          sheet={openMember.sheet.full} sheetId={openMember.sheetId} own={openMember.userId === me.id} mesaId={id}
          onClose={() => setSheetOf(null)}
          onRoll={(label, ex, kind) => doRoll(label, ex, kind, openMember.userId === me.id ? undefined : openMember.sheet!.name)}
          onRes={(k, val) => act("res", { sheetId: openMember.sheetId, k, v: val })}
          onCast={async (nome, circ, el) => {
            const cost = [1, 3, 6, 10][circ - 1], pe = openMember.sheet!.bars?.pe ?? 0;
            if (pe < cost) { say("PE insuficiente para conjurar."); return; }
            await act("res", { sheetId: openMember.sheetId, k: "pe", v: pe - cost });
            await act("chat", { channel: "geral", text: `${isMaster ? openMember.sheet!.name + " conjurou" : "Conjurou"} ${nome} (${circ}º círculo${el ? " · " + el : ""}) · −${cost} PE` });
          }}
        />
      )}
      {threatToken?.threat && findThreat(threatToken.threat) && (
        <>
          <div onClick={() => setThreatTk(null)} className="fixed inset-0 z-[60] bg-black/55" />
          <div className="fixed bottom-0 right-0 top-0 z-[61] w-[min(420px,100vw)] overflow-y-auto p-3">
            <ThreatSheet t={findThreat(threatToken.threat)!} onClose={() => setThreatTk(null)} onRoll={(label, ex) => doRoll(label, ex, "test", threatToken.name)}
              pv={<span className="flex items-center gap-2"><button aria-label="Tirar 5 PV" onClick={() => act("token.update", { id: threatToken.id, patch: { pv: (threatToken.pv ?? 0) - 5 } })} className="h-8 cursor-pointer rounded-lg border border-line bg-card px-2 text-text">−5</button><button aria-label="Tirar 1 PV" onClick={() => act("token.update", { id: threatToken.id, patch: { pv: (threatToken.pv ?? 0) - 1 } })} className="h-8 w-8 cursor-pointer rounded-lg border border-line bg-card text-text">−</button><span className="text-lg text-title">{threatToken.pv} / {threatToken.pvMax}</span><button aria-label="Dar 1 PV" onClick={() => act("token.update", { id: threatToken.id, patch: { pv: (threatToken.pv ?? 0) + 1 } })} className="h-8 w-8 cursor-pointer rounded-lg border border-line bg-card text-text">+</button></span>} />
          </div>
        </>
      )}
      <RollOverlay roll={roll} onClose={() => setRoll(null)} />
      {toast && <div role="status" className="fixed bottom-5 left-1/2 z-[90] -translate-x-1/2 rounded-xl border border-accent bg-card px-4 py-2.5 text-sm shadow-[0_12px_28px_rgba(0,0,0,.6)]">{toast}</div>}
    </div>
  );
}
