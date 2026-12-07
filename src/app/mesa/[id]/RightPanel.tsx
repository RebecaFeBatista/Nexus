"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Clue, LibItem, Msg, TableView } from "@/lib/mesa";
import { EL_COLOR } from "@/lib/rules";
import { GlideSelect } from "@/components/GlideSelect";
import { Icon, I } from "@/components/Icons";
import { DASHED, FONT, panel, railBtn, SHADOW, useSize } from "./ui";

export type RightTab = "npcs" | "itens" | "clues" | "chat";
type Act = <T = unknown>(type: string, payload?: Record<string, unknown>) => Promise<T | null>;
type Props = {
  v: TableView; act: Act; open: boolean; setOpen: (o: boolean) => void; tab: RightTab; setTab: (t: RightTab) => void;
  chan: string; pickChan: (c: string) => void; unread: Record<string, number>;
  hiddenRoll: boolean; setHiddenRoll: (h: boolean) => void; onRoll: (expr: string) => void;
};

const Lock = () => <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>;
const TAB_META: Record<RightTab, [string, string]> = { npcs: ["NPCs", I.person], itens: ["Itens", I.bag], clues: ["Pistas", I.search], chat: ["Chat", I.chat] };
const input: React.CSSProperties = { minHeight: 44, padding: "0 12px", borderRadius: 10, border: "1px solid var(--color-line)", background: "var(--color-card)", color: "var(--color-text)", font: `14px ${FONT}`, boxShadow: SHADOW, minWidth: 0, boxSizing: "border-box" };
const clueBox = (border: string): React.CSSProperties => ({ padding: 12, borderRadius: 10, background: "var(--color-card)", border, boxShadow: SHADOW, fontSize: 14, whiteSpace: "pre-wrap", overflowWrap: "anywhere" });
const pill = (on: boolean): React.CSSProperties => ({ minHeight: 34, padding: "0 12px", borderRadius: 99, cursor: "pointer", font: `500 13px ${FONT}`, display: "flex", alignItems: "center", gap: 6, ...(on ? { background: "var(--color-gold)", color: "#0D0D0B", border: 0 } : { background: "#0D0D0B", color: "var(--color-text)", border: "1px solid var(--color-line)" }) });

/** Painel da direita: Chat e Pistas (jogador) ou NPCs, Itens, Pistas e Chat (mestre). */
export function RightPanel({ v, act, open, setOpen, tab, setTab, chan, pickChan, unread, hiddenRoll, setHiddenRoll, onRoll }: Props) {
  const { isMaster, me } = v;
  const sz = useSize(isMaster ? 380 : 360, 260, 600);
  const tabs: RightTab[] = isMaster ? ["npcs", "itens", "clues", "chat"] : ["chat", "clues"];
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [openCard, setOpenCard] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: "", meta: "", kind: "complementar" });
  const logEnd = useRef<HTMLDivElement>(null);
  const totalUnread = Object.values(unread).reduce((a, b) => a + b, 0);
  const nameOf = (uid: number | null) => { const m = v.members.find((x) => x.userId === uid); return m?.sheet?.name || m?.username || "jogador"; };

  const channels = useMemo(() => {
    const list = [{ id: "all", label: "Geral", priv: false }];
    if (isMaster) v.members.forEach((m) => list.push({ id: "priv:" + m.userId, label: m.sheet?.name || m.username, priv: true }));
    else list.push({ id: "priv:" + me.id, label: "Mestre", priv: true });
    return list;
  }, [isMaster, v.members, me.id]);
  const cur = channels.some((c) => c.id === chan) ? chan : "all";
  const peer = cur === "all" ? null : Number(cur.split(":")[1]);
  const log = v.messages.filter((m) => (cur === "all" ? m.scope !== "priv" : m.scope === "priv" && m.peer === peer));
  useEffect(() => { logEnd.current?.scrollIntoView({ block: "end" }); }, [log.length, tab, cur, open]);
  useEffect(() => { setAdding(false); setOpenCard(null); setQuery(""); }, [tab]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    const r = /^\/r(?:oll)?\s+(.+)$/i.exec(text);
    if (r) { onRoll(r[1]); return; }
    await act("chat", cur === "all" ? { text, channel: "geral" } : { text, channel: "priv", peer });
  };
  const msgView = (m: Msg) => {
    const base: React.CSSProperties = { padding: "10px 12px", borderRadius: 10, fontSize: 14, lineHeight: 1.4, overflowWrap: "anywhere" };
    const priv = m.scope === "priv", mine = m.userId === me.id, gm = m.userId === v.ownerId;
    let style: React.CSSProperties, who = m.who, sig: { text: string; c: string } | null = null;
    if (m.who.startsWith("Ritual · ")) {
      const c = EL_COLOR[m.who.slice(9)]?.c || "var(--color-muted)";
      style = { ...base, background: "#0D0D0B", border: "1px solid " + c, boxShadow: `0 0 14px ${c}40` };
      const nm = /conjurou (.+?) \(/.exec(m.text); if (nm) sig = { text: nm[1], c };
    } else if (m.scope === "gm") { style = { ...base, background: "#0D0D0B", border: "1px dashed var(--color-off)", color: "var(--color-muted)" }; who = "Rolagem oculta · só você vê"; }
    else if (m.kind === "roll") { style = { ...base, background: "#0D0D0B", border: "1px dashed var(--color-accent)" }; who = (mine ? "Você" : m.who) + " · rolagem"; }
    else if (m.kind === "system") style = { ...base, background: "#0D0D0B", border: "1px dashed " + (priv ? "#8FB3D9" : "var(--color-accent)") };
    else {
      style = { ...base, background: priv && mine ? "#0D0D0B" : "var(--color-card)", border: "1px solid " + (gm ? "var(--color-gold)" : "var(--color-line)"), boxShadow: priv ? "inset 3px 0 0 #8FB3D9" : undefined };
      who = mine ? (priv ? "Você → " + (isMaster ? nameOf(m.peer) : "Mestre") : isMaster ? "Mestre" : "Você") : m.who + (priv ? " · privado" : "");
    }
    return (
      <div key={m.id} style={style}>
        <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--color-muted)", marginBottom: 3 }}>{priv && <Lock />}{who}</span>
        {m.text}
        {sig && <span className="sig" aria-hidden="true" style={{ display: "block", marginTop: 6, fontSize: 20, color: sig.c, textShadow: `0 0 10px ${sig.c}80` }}>{sig.text.toLowerCase()}</span>}
      </div>
    );
  };

  const chat = (
    <>
      <div role="tablist" aria-label="Canais do chat" style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "12px 12px 0" }}>
        {channels.map((c) => (
          <button key={c.id} type="button" role="tab" aria-selected={cur === c.id} onClick={() => pickChan(c.id)} style={pill(cur === c.id)}>
            {c.priv && <Lock />}{c.label}
            {cur !== c.id && unread[c.id] ? <span style={{ minWidth: 18, height: 18, padding: "0 5px", boxSizing: "border-box", borderRadius: 99, background: "#E06A4E", color: "#0D0D0B", fontSize: 11, fontWeight: 700, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>{unread[c.id]}</span> : null}
          </button>
        ))}
      </div>
      <p style={{ margin: "8px 12px 0", fontSize: 12, color: "var(--color-muted)" }}>{cur === "all" ? (isMaster ? "Todos os jogadores veem as mensagens deste canal." : "Todos da mesa veem as mensagens deste canal.") : isMaster ? `Conversa privada: só você e ${nameOf(peer)} veem.` : "Conversa privada: só você e o mestre veem."}</p>
      <div aria-live="polite" style={{ flex: 1, minHeight: 160, padding: "12px 16px", display: "flex", flexDirection: "column", gap: 10, overflowY: "auto" }}>
        {!log.length && <p style={{ margin: 0, fontSize: 14, color: "var(--color-off)" }}>Nenhuma mensagem ainda.</p>}
        {log.map(msgView)}
        <div ref={logEnd} />
      </div>
      <form onSubmit={send} style={{ display: "flex", flexWrap: "wrap", gap: 8, padding: 12, borderTop: "1px solid var(--color-line)" }}>
        <label htmlFor="msg" className="sr-only">Mensagem</label>
        <input id="msg" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={1000} autoComplete="off" style={{ ...input, flex: "1 1 160px" }}
          placeholder={cur === "all" ? (isMaster ? "Narrar, falar como NPC ou /r 2d20" : "Mensagem ou /r 2d20+5") : isMaster ? "Mensagem privada para " + nameOf(peer) : "Mensagem privada para o mestre"} />
        <button type="submit" style={{ minHeight: 44, padding: "0 14px", borderRadius: 10, border: 0, background: "var(--color-gold)", color: "#0D0D0B", font: `600 14px ${FONT}`, cursor: "pointer", boxShadow: SHADOW }}>Enviar</button>
        {isMaster && <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--color-muted)", width: "100%", cursor: "pointer" }}><input type="checkbox" checked={hiddenRoll} onChange={(e) => setHiddenRoll(e.target.checked)} style={{ width: 16, height: 16 }} />Rolagem oculta (só o mestre vê)</label>}
      </form>
    </>
  );

  // ----- Pistas (jogador) -----
  const myName = v.members.find((m) => m.userId === me.id)?.sheet?.name || me.username;
  const addNote = (e: React.FormEvent) => { e.preventDefault(); if (!form.name.trim()) return; void act("clue.add", { text: form.name, kind: "nota" }); setForm({ ...form, name: "" }); setAdding(false); };
  const playerClues = (
    <div style={{ flex: 1, padding: 16, display: "flex", flexDirection: "column", gap: 10, overflowY: "auto" }}>
      <p style={{ margin: 0, fontSize: 13, color: "var(--color-muted)" }}>Ficha de investigação compartilhada</p>
      {v.clues.map((c) => {
        const priv = c.vis === "user";
        const label = c.kind === "principal" ? "Pista principal" : c.kind === "complementar" ? "Complementar" + (c.by && c.by !== "Mestre" ? " · encontrada por " + c.by : "") : "Anotação do grupo · " + (c.by || "");
        return (
          <div key={c.id} style={clueBox("1px solid " + (priv ? "#8FB3D9" : c.kind === "principal" ? "var(--color-accent)" : "var(--color-line)"))}>
            <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: priv ? "#BFD3EA" : "var(--color-muted)", marginBottom: 4 }}>{priv ? <><Lock />Só você vê · revelada pelo mestre</> : label}</span>
            {c.text}
            {c.kind === "nota" && c.by === myName && <button type="button" onClick={() => act("clue.remove", { id: c.id })} style={{ display: "block", marginTop: 8, minHeight: 30, padding: "0 10px", borderRadius: 8, border: "1px solid var(--color-line)", background: "#0D0D0B", color: "var(--color-muted)", font: `12px ${FONT}`, cursor: "pointer" }}>Apagar</button>}
          </div>
        );
      })}
      {Array.from({ length: v.hiddenClues }, (_, i) => <div key={"h" + i} style={{ padding: 12, borderRadius: 10, border: "1px dashed var(--color-line)", color: "var(--color-muted)", fontSize: 14 }}>Pista ainda não descoberta</div>)}
      {adding ? (
        <form onSubmit={addNote} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <textarea autoFocus aria-label="Anotação do grupo" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={1000} placeholder="O que o grupo descobriu?" style={{ ...input, minHeight: 80, padding: 12, resize: "vertical" }} />
          <div style={{ display: "flex", gap: 8 }}><button type="submit" style={{ ...DASHED, flex: 1, borderStyle: "solid", background: "var(--color-gold)", color: "#0D0D0B", border: 0, fontWeight: 600 }}>Salvar anotação</button><button type="button" onClick={() => setAdding(false)} style={{ ...DASHED, border: "1px solid var(--color-line)" }}>Cancelar</button></div>
        </form>
      ) : <button type="button" onClick={() => setAdding(true)} style={DASHED}>+ Anotação do grupo</button>}
    </div>
  );

  // ----- Biblioteca do mestre (NPCs, Itens, Pistas) -----
  type Card = { key: string; name: string; meta: string; vis: "gm" | "all" | "user"; peer: number | null; el?: string | null; show: (vis: string, peer?: number) => void; remove: () => void };
  const cards: Card[] = tab === "clues"
    ? v.clues.map((c: Clue) => ({ key: "c" + c.id, name: c.text, meta: c.kind === "principal" ? "Pista principal" : c.kind === "complementar" ? "Pista complementar" : "Anotação do grupo · " + (c.by || ""), vis: c.kind === "nota" ? "all" : c.vis, peer: c.peer,
        show: (vis, p) => void act("clue.reveal", { id: c.id, vis, peer: p, by: p ? nameOf(p) : undefined }), remove: () => void act("clue.remove", { id: c.id }) }))
    : v.library.filter((l: LibItem) => l.tab === tab).map((l) => ({ key: "l" + l.id, name: l.name, meta: l.meta, vis: l.vis, peer: l.peer, el: l.el, show: (vis, p) => void act("lib.show", { id: l.id, vis, peer: p }), remove: () => void act("lib.remove", { id: l.id }) }));
  const q = query.trim().toLowerCase();
  const shown = q ? cards.filter((c) => (c.name + " " + c.meta + " " + (c.el || "")).toLowerCase().includes(q)) : cards;
  const cta = tab === "npcs" ? "Mostrar" : tab === "itens" ? "Entregar" : "Revelar";
  const addLib = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    if (tab === "clues") void act("clue.add", { text: form.name, kind: form.kind, vis: "gm" });
    else void act("lib.add", { tab, name: form.name, meta: form.meta });
    setForm({ name: "", meta: "", kind: form.kind }); setAdding(false);
  };
  const library = (
    <div style={{ flex: 1, padding: 16, display: "flex", flexDirection: "column", gap: 10, overflowY: "auto" }}>
      <label htmlFor="busca" style={{ fontSize: 13, color: "var(--color-muted)" }}>Buscar</label>
      <input id="busca" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nome, elemento, tag…" style={{ ...input, flex: "none" }} />
      {!shown.length && <p style={{ margin: 0, fontSize: 14, color: "var(--color-off)" }}>{q ? "Nada encontrado." : tab === "npcs" ? "Nenhum NPC cadastrado nesta campanha." : tab === "itens" ? "Nenhum item cadastrado nesta campanha." : "Nenhuma pista cadastrada."}</p>}
      {shown.map((c) => {
        const isOpen = openCard === c.key, note = c.meta.startsWith("Anotação");
        const chip = c.vis === "all" ? { t: "Visível para todos", c: "#7FB069" } : c.vis === "user" ? { t: "Só " + nameOf(c.peer) + " vê", c: "#8FB3D9" } : { t: "Oculto dos jogadores", c: "var(--color-muted)" };
        return (
          <div key={c.key} style={{ padding: 12, borderRadius: 12, background: "var(--color-card)", border: "1px solid " + (isOpen ? "var(--color-gold)" : "var(--color-line)"), boxShadow: SHADOW, display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <span style={{ width: 44, height: 44, flex: "none", borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", background: "#0D0D0B", border: "1px solid var(--color-line)", color: "var(--color-accent)" }}><Icon d={TAB_META[tab][1]} size={20} /></span>
              <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                <span style={{ fontWeight: 600, color: "var(--color-title)", fontSize: 14, overflowWrap: "anywhere", display: "-webkit-box", WebkitLineClamp: isOpen ? 20 : 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{c.name}</span>
                {c.meta && <span style={{ fontSize: 12, color: "var(--color-muted)" }}>{c.meta}</span>}
                <span style={{ fontSize: 11, alignSelf: "flex-start", padding: "1px 8px", borderRadius: 99, border: "1px solid " + chip.c, color: chip.c }}>{chip.t}</span>
              </div>
              <button type="button" aria-expanded={isOpen} onClick={() => setOpenCard(isOpen ? null : c.key)} style={{ minHeight: 44, padding: "0 12px", borderRadius: 8, border: 0, background: "var(--color-gold)", color: "#0D0D0B", font: `600 13px ${FONT}`, cursor: "pointer", boxShadow: SHADOW }}>{note ? "Opções" : cta}</button>
            </div>
            {isOpen && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", paddingTop: 8, borderTop: "1px solid var(--color-line)" }}>
                {!note && <span style={{ fontSize: 12, color: "var(--color-muted)", width: "100%" }}>{cta} para:</span>}
                {!note && <button type="button" onClick={() => { c.show("all"); setOpenCard(null); }} style={pill(c.vis === "all")}>Todos</button>}
                {!note && v.members.map((m) => <button key={m.userId} type="button" onClick={() => { c.show("user", m.userId); setOpenCard(null); }} style={pill(c.vis === "user" && c.peer === m.userId)}>{m.sheet?.name || m.username}</button>)}
                {!note && c.vis !== "gm" && <button type="button" onClick={() => { c.show("gm"); setOpenCard(null); }} style={{ ...pill(false), borderStyle: "dashed" }}>Ocultar de novo</button>}
                <button type="button" onClick={() => { c.remove(); setOpenCard(null); }} style={{ ...pill(false), borderColor: "#E06A4E", color: "#E06A4E" }}>Apagar</button>
              </div>
            )}
          </div>
        );
      })}
      {adding ? (
        <form onSubmit={addLib} style={{ display: "flex", flexDirection: "column", gap: 8, padding: 12, borderRadius: 12, border: "1px dashed var(--color-accent)" }}>
          {tab === "clues" ? (
            <>
              <textarea autoFocus aria-label="Descrição da pista" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={1000} placeholder="Descrição da pista" style={{ ...input, minHeight: 80, padding: 12, resize: "vertical" }} />
              <GlideSelect label="Tipo de pista" bg="var(--color-card)" options={[{ value: "principal", label: "Pista principal" }, { value: "complementar", label: "Pista complementar" }]} value={form.kind} onChange={(k) => setForm({ ...form, kind: k })} />
            </>
          ) : (
            <>
              <input autoFocus aria-label="Nome" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={60} placeholder={tab === "npcs" ? "Nome do NPC" : "Nome do item"} style={input} />
              <input aria-label="Descrição curta" value={form.meta} onChange={(e) => setForm({ ...form, meta: e.target.value })} maxLength={200} placeholder={tab === "npcs" ? "Quem é, onde aparece…" : "Categoria, efeito…"} style={input} />
            </>
          )}
          <div style={{ display: "flex", gap: 8 }}><button type="submit" style={{ flex: 1, minHeight: 44, borderRadius: 10, border: 0, background: "var(--color-gold)", color: "#0D0D0B", font: `600 14px ${FONT}`, cursor: "pointer" }}>Salvar</button><button type="button" onClick={() => setAdding(false)} style={{ ...DASHED, border: "1px solid var(--color-line)" }}>Cancelar</button></div>
        </form>
      ) : <button type="button" onClick={() => setAdding(true)} style={DASHED}>+ Novo</button>}
    </div>
  );

  return (
    <aside aria-label={isMaster ? "NPCs, itens, pistas e chat" : "Chat e pistas"} className="mesa-side" data-open={open} style={panel(open, "r", sz.size, sz.dragging)}>
      {!open ? (
        <>
          <button type="button" aria-label="Expandir painel" onClick={() => setOpen(true)} style={railBtn()}><Icon d={I.left} /></button>
          {tabs.map((t) => (
            <button key={t} type="button" aria-label={TAB_META[t][0]} title={TAB_META[t][0]} onClick={() => { setTab(t); setOpen(true); }} style={{ ...railBtn(tab === t), position: "relative" }}>
              <Icon d={TAB_META[t][1]} />
              {t === "chat" && totalUnread > 0 && <span aria-label={totalUnread + " mensagens novas"} style={{ position: "absolute", top: -6, right: -6, minWidth: 18, height: 18, padding: "0 5px", boxSizing: "border-box", borderRadius: 99, background: "#E06A4E", color: "#0D0D0B", fontSize: 11, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>{totalUnread}</span>}
            </button>
          ))}
        </>
      ) : (
        <>
          <div {...sz.handle("x", -1, "Redimensionar painel da direita")} />
          <div role="tablist" style={{ display: "flex", gap: 6, padding: 12, borderBottom: "1px solid var(--color-line)" }}>
            {tabs.map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} style={{ flex: 1, minHeight: 44, minWidth: 0, borderRadius: 8, border: 0, cursor: "pointer", font: `500 14px ${FONT}`, ...(tab === t ? { background: "var(--color-gold)", color: "#0D0D0B" } : { background: "var(--color-card)", color: "var(--color-text)" }) }}>{TAB_META[t][0]}{t === "chat" && tab !== "chat" && totalUnread ? ` (${totalUnread})` : ""}</button>)}
            <button type="button" aria-label="Minimizar painel" onClick={() => setOpen(false)} style={{ ...railBtn(), background: "var(--color-card)" }}><Icon d={I.right} /></button>
          </div>
          {tab === "chat" ? chat : tab === "clues" && !isMaster ? playerClues : library}
        </>
      )}
    </aside>
  );
}
