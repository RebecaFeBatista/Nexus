"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ATTRS, ATTR_FULL, compute, EL_COLOR, portraitUrl, RITUAL_COST, signed, type RollResult, type Sheet } from "@/lib/rules";
import { ElementIcon } from "@/components/ElementIcon";
import { D20Mini } from "@/components/Icons";
import { FONT, SHADOW } from "./ui";

const BARS = [["pv", "PV", "var(--color-accent)"], ["pe", "PE", "var(--color-gold)"], ["san", "SAN", "var(--color-text)"]] as const;
const TABS = [["status", "Status"], ["pericias", "Perícias"], ["combate", "Combate e itens"], ["rituais", "Rituais"]] as const;
const box: React.CSSProperties = { padding: 10, borderRadius: 10, background: "var(--color-bg)", border: "1px solid var(--color-line)" };
const step: React.CSSProperties = { width: 32, height: 32, borderRadius: 8, border: "1px solid var(--color-line)", background: "var(--color-bg)", color: "var(--color-text)", cursor: "pointer" };

type Props = {
  sheet: Sheet; sheetId: number; own: boolean; mesaId: number; history: RollResult[];
  onClose: () => void; onRoll: (label: string, expr: string, kind: "test" | "sum") => Promise<RollResult | null>;
  onRes: (k: "pv" | "pe" | "san", v: number) => void; onCast: (nome: string, circ: number, el: string) => void;
};

/** Gaveta da ficha dentro da sessão: tudo é clicável para rolar e o d20 rola aqui mesmo. */
export function SheetDrawer({ sheet: s, sheetId, own, mesaId, history, onClose, onRoll, onRes, onCast }: Props) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("status");
  const [roll, setRoll] = useState<RollResult | null>(null);
  const [rolling, setRolling] = useState(false);
  const [face, setFace] = useState(20);
  const c = useMemo(() => compute(s), [s]);
  const name = s.name || "Agente sem nome";

  const doRoll = async (label: string, expr: string, kind: "test" | "sum") => {
    if (rolling) return;
    const r = await onRoll(label, expr, kind);
    if (!r) return;
    setRoll(r); setRolling(true);
  };
  // o dado "gira" por 14 faces antes de pousar no resultado
  useEffect(() => {
    if (!roll || !rolling) return;
    let n = 0;
    const iv = setInterval(() => { n++; if (n >= 14) { clearInterval(iv); setRolling(false); } else setFace(1 + Math.floor(Math.random() * roll.faces)); }, 65);
    return () => clearInterval(iv);
  }, [roll, rolling]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key !== "Escape") return; if (roll) { if (!rolling) setRoll(null); } else onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [roll, rolling, onClose]);

  const test = roll?.kind === "test";
  const keptIdx = roll && test ? roll.dice.indexOf(roll.kept!) : -1;
  const shown = roll ? (rolling ? face : test ? roll.kept : roll.total) : "";
  const tone = roll && !rolling ? (roll.crit ? "var(--color-accent)" : roll.nat1 ? "#E06A4E" : "var(--color-title)") : "var(--color-title)";

  return (
    <>
      <div onClick={onClose} aria-hidden="true" style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(0,0,0,.55)", animation: "shFade .2s ease-out" }} />
      <aside role="dialog" aria-modal="true" aria-label={(own ? "Sua ficha: " : "Ficha de ") + name} style={{ position: "fixed", top: 0, right: 0, bottom: 0, zIndex: 61, width: "min(440px, 100vw)", boxSizing: "border-box", display: "flex", flexDirection: "column", background: "var(--color-deep)", borderLeft: "1px solid var(--color-line)", boxShadow: "-24px 0 48px rgba(0,0,0,.6)", color: "var(--color-text)", animation: "shIn .28s cubic-bezier(.23,1,.32,1)" }}>
        <div style={{ display: "flex", gap: 14, alignItems: "center", padding: 18, borderBottom: "1px solid var(--color-line)", background: "linear-gradient(135deg, rgb(var(--gold-rgb) / .14), transparent 70%)" }}>
          <span aria-hidden="true" className={s.portrait ? undefined : "ph"} style={{ width: 64, height: 64, borderRadius: "50%", flex: "none", border: "2px solid var(--color-gold)", boxShadow: "0 0 0 4px var(--color-deep), 0 0 0 5px var(--color-line)", ...(portraitUrl(s.portrait) ? { background: `url(${portraitUrl(s.portrait)}) center 20%/cover` } : {}) }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ margin: "0 0 2px", fontSize: 12, letterSpacing: ".08em", textTransform: "uppercase", color: "var(--color-accent)" }}>{own ? "Sua ficha" : "Ficha do jogador"}</p>
            <p style={{ margin: 0, fontSize: 22, fontWeight: 700, color: "var(--color-title)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</p>
            <p style={{ margin: "2px 0 0", fontSize: 13, color: "var(--color-muted)" }}>{s.classe || "Sem classe"} · NEX {s.nex}%{s.origem ? " · " + s.origem : ""}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar ficha" style={{ width: 44, height: 44, flex: "none", borderRadius: 10, border: "1px solid var(--color-line)", background: "var(--color-card)", color: "var(--color-text)", cursor: "pointer", fontSize: 20 }}>×</button>
        </div>
        <div style={{ flex: 1, overflowY: "auto", padding: "16px 18px", display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {BARS.map(([k, l, color]) => {
              const max = c.max[k], v = Math.min(s.cur[k], max);
              return (
                <div key={k} style={{ display: "grid", gridTemplateColumns: "40px 1fr auto", gap: 10, alignItems: "center" }}>
                  <span style={{ fontSize: 13, color: "var(--color-muted)" }}>{l}</span>
                  <span style={{ height: 8, borderRadius: 99, background: "var(--color-high)", overflow: "hidden" }}><span style={{ display: "block", height: "100%", borderRadius: 99, width: (max ? Math.round((v / max) * 100) : 0) + "%", background: color, transition: "width .2s" }} /></span>
                  <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <button type="button" onClick={() => onRes(k, v - 1)} aria-label={"Diminuir " + l} style={step}>−</button>
                    <span style={{ minWidth: 58, textAlign: "center", fontSize: 15, color: "var(--color-title)" }}>{v} / {max}</span>
                    <button type="button" onClick={() => onRes(k, v + 1)} aria-label={"Aumentar " + l} style={step}>+</button>
                  </span>
                </div>
              );
            })}
          </div>
          <div role="tablist" aria-label="Seções da ficha" style={{ display: "flex", gap: 2, overflowX: "auto", borderBottom: "1px solid var(--color-line)", flex: "none" }}>
            {TABS.map(([id, l]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} style={{ minHeight: 40, padding: "0 12px", border: 0, background: "transparent", font: `14px ${FONT}`, cursor: "pointer", whiteSpace: "nowrap", ...(tab === id ? { color: "var(--color-accent)", borderBottom: "2px solid var(--color-gold)" } : { color: "var(--color-muted)", borderBottom: "2px solid transparent" }) }}>{l}</button>)}
          </div>
          {tab === "status" && (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6, textAlign: "center" }}>
                {ATTRS.map((a) => (
                  <button key={a} type="button" className="rollbtn" onClick={() => doRoll(ATTR_FULL[a], s.attrs[a] + "d20", "test")} aria-label={"Rolar " + ATTR_FULL[a]} title={"Rolar " + ATTR_FULL[a]} style={{ padding: "10px 0", borderRadius: 10, background: "var(--color-bg)", border: "1px solid var(--color-line)", color: "var(--color-text)", cursor: "pointer", fontFamily: FONT }}>
                    <span style={{ display: "block", fontSize: 11, color: "var(--color-muted)" }}>{a}</span><span style={{ fontSize: 22, color: "var(--color-title)" }}>{s.attrs[a]}</span>
                  </button>
                ))}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, textAlign: "center" }}>
                <div style={box}><span style={{ display: "block", fontSize: 11, color: "var(--color-muted)" }}>DEFESA</span><span style={{ fontSize: 20 }}>{c.defesa}</span></div>
                <div style={box}><span style={{ display: "block", fontSize: 11, color: "var(--color-muted)" }}>DESLOCAMENTO</span><span style={{ fontSize: 20 }}>{s.desloc}</span></div>
              </div>
              {(s.protecao || s.resist) && <p style={{ margin: 0, fontSize: 13, color: "var(--color-muted)" }}>{s.protecao && <>Proteção: <span style={{ color: "var(--color-text)" }}>{s.protecao}</span><br /></>}{s.resist && <>Resistências: <span style={{ color: "var(--color-text)" }}>{s.resist}</span></>}</p>}
            </>
          )}
          {tab === "pericias" && (
            <div>
              {c.skills.map((k) => (
                <button key={k.name} type="button" className="rollbtn" disabled={k.blocked} title={k.blocked ? "Somente treinada" : undefined} onClick={() => doRoll(k.label, k.expr, "test")} aria-label={"Rolar " + k.label + " " + k.expr}
                  style={{ width: "100%", display: "flex", alignItems: "center", gap: 10, minHeight: 44, padding: "0 10px", marginBottom: 4, borderRadius: 8, border: "1px solid var(--color-high)", background: "transparent", color: "var(--color-text)", font: `15px ${FONT}`, cursor: k.blocked ? "not-allowed" : "pointer", textAlign: "left", opacity: k.blocked ? 0.5 : 1 }}>
                  <span style={{ flex: 1, color: k.treino ? "var(--color-text)" : "var(--color-muted)" }}>{k.label}</span><span>{k.dice}d20{k.bonus ? signed(k.bonus) : ""}</span><D20Mini />
                </button>
              ))}
            </div>
          )}
          {tab === "combate" && (
            <>
              <p style={{ margin: 0, fontSize: 13, color: "var(--color-accent)" }}>Ataques</p>
              {c.attacks.map((k, i) => (
                <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr auto auto", gap: 8, alignItems: "center", padding: "8px 10px 8px 12px", borderRadius: 10, background: "var(--color-bg)", border: "1px solid var(--color-line)", fontSize: 14 }}>
                  <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>{k.nome || "Ataque"}</span>
                  <button type="button" className="rollbtn" onClick={() => doRoll((k.nome || "Ataque") + " · ataque", k.expr, "test")} style={{ minHeight: 36, padding: "0 10px", borderRadius: 8, border: "1px solid var(--color-line)", background: "var(--color-deep)", color: "var(--color-text)", font: `13px ${FONT}`, cursor: "pointer" }}>Ataque {k.expr}</button>
                  <button type="button" className="rollbtn" onClick={() => doRoll((k.nome || "Ataque") + " · dano", k.dano, "sum")} style={{ minHeight: 36, padding: "0 10px", borderRadius: 8, border: "1px solid var(--color-gold-dim)", background: "var(--color-deep)", color: "var(--color-accent)", font: `13px ${FONT}`, cursor: "pointer" }}>Dano {k.dano}</button>
                </div>
              ))}
              {!c.attacks.length && <p style={{ margin: 0, fontSize: 14, color: "var(--color-muted)" }}>Nenhum ataque cadastrado.</p>}
              <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--color-accent)" }}>Inventário</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {s.itens.length ? s.itens.map((it, i) => <span key={i} style={{ padding: "6px 12px", borderRadius: 99, border: "1px solid var(--color-line)", fontSize: 13 }}>{it.nome || "Item"}</span>) : <span style={{ fontSize: 14, color: "var(--color-muted)" }}>Inventário vazio.</span>}
              </div>
            </>
          )}
          {tab === "rituais" && (
            <>
              {!s.rituais.length && <p style={{ margin: 0, fontSize: 14, color: "var(--color-muted)" }}>Nenhum ritual conhecido.</p>}
              {s.rituais.map((r, i) => {
                const ec = EL_COLOR[r.el]?.c || "var(--color-muted)", cost = RITUAL_COST[r.circ - 1];
                const can = Math.min(s.cur.pe, c.max.pe) >= cost;
                return (
                  <button key={i} type="button" className="rollbtn" disabled={!can} onClick={() => onCast(r.nome || "um ritual", r.circ, r.el)} title={can ? "Conjurar (gasta " + cost + " PE)" : "PE insuficiente"} aria-label={`Conjurar ${r.nome || "ritual"}: ${cost} PE`}
                    style={{ display: "flex", gap: 10, alignItems: "center", padding: "10px 12px", borderRadius: 10, background: "var(--color-bg)", border: "1px solid var(--color-line)", fontSize: 14, color: "var(--color-text)", fontFamily: FONT, textAlign: "left", cursor: can ? "pointer" : "not-allowed", opacity: can ? 1 : 0.6 }}>
                    <span style={{ display: "inline-flex", color: ec, filter: `drop-shadow(0 0 4px ${ec}80)` }}><ElementIcon el={r.el || "Realidade"} size={18} /></span>
                    <span style={{ flex: 1 }}>{r.nome || "Ritual"}</span><span style={{ color: "var(--color-muted)" }}>{cost} PE</span>
                  </button>
                );
              })}
            </>
          )}
          {history.length > 0 && (
            <div style={{ marginTop: 4, paddingTop: 12, borderTop: "1px dashed var(--color-line)" }}>
              <p style={{ margin: "0 0 8px", fontSize: 13, color: "var(--color-accent)" }}>Rolagens recentes</p>
              {history.map((h, i) => <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 2px", fontSize: 13, borderBottom: "1px solid var(--color-high)" }}><span style={{ flex: 1 }}>{h.label}</span><span style={{ color: "var(--color-off)" }}>[{h.dice.join(", ")}]</span><span style={{ minWidth: 32, textAlign: "right", fontSize: 16, color: "var(--color-title)" }}>{h.total}</span></div>)}
            </div>
          )}
        </div>
        <div style={{ padding: "14px 18px", borderTop: "1px solid var(--color-line)" }}>
          <p style={{ margin: "0 0 10px", fontSize: 12, color: "var(--color-off)", textAlign: "center" }}>Clique em um atributo, perícia ou ataque para rolar</p>
          {own && <Link href={`/fichas/${sheetId}?mesa=${mesaId}`} style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 44, borderRadius: 10, background: "var(--color-gold)", color: "#0D0D0B", fontWeight: 600, boxShadow: SHADOW }}>Abrir ficha completa</Link>}
        </div>

        {roll && (
          <div onClick={() => !rolling && setRoll(null)} role="status" aria-live="polite" style={{ position: "absolute", inset: 0, zIndex: 5, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, padding: 24, background: "rgb(var(--bg-rgb) / .88)", backdropFilter: "blur(2px)", cursor: "pointer", textAlign: "center" }}>
            <p style={{ margin: 0, fontSize: 13, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--color-muted)" }}>{roll.label} · {roll.expr}</p>
            <div style={{ position: "relative", width: 132, height: 132, perspective: 600 }}>
              <div key={rolling ? "spin" : "land"} className={rolling ? "d20-spin" : "d20-land"} style={{ position: "absolute", inset: 0, transformStyle: "preserve-3d" }}>
                <svg viewBox="0 0 100 100" width="132" height="132" aria-hidden="true" style={{ overflow: "visible" }}>
                  <polygon points="50,4 90,27 90,73 50,96 10,73 10,27" fill="var(--color-card)" stroke="var(--color-gold)" strokeWidth="3" strokeLinejoin="round" />
                  <polygon points="50,24 75,66 25,66" fill="var(--color-gold-deep)" stroke="var(--color-gold)" strokeWidth="2.2" strokeLinejoin="round" />
                  <path d="M50 24L10 27M50 24L90 27M50 24L50 4M75 66L90 27M75 66L90 73M75 66L50 96M25 66L10 27M25 66L10 73M25 66L50 96" stroke="var(--color-gold-dim)" strokeWidth="1.6" fill="none" />
                </svg>
              </div>
              <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", paddingTop: 6, font: `700 30px ${FONT}`, color: tone, textShadow: "0 2px 6px rgba(0,0,0,.8)" }}>{shown}</span>
            </div>
            {!rolling && (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, animation: "rollIn .3s ease-out" }}>
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 6 }}>
                  {roll.dice.map((v, i) => { const kept = !test || i === keptIdx; return <span key={i} style={{ minWidth: 34, height: 34, padding: "0 6px", boxSizing: "border-box", borderRadius: 8, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 15, ...(kept ? { background: "var(--color-gold)", color: "#0D0D0B", fontWeight: 700 } : { background: "var(--color-card)", color: "var(--color-off)", border: "1px solid var(--color-line)", textDecoration: "line-through" }) }}>{v}</span>; })}
                  {roll.bonus !== 0 && <span style={{ alignSelf: "center", fontSize: 18, color: "var(--color-muted)" }}>{roll.bonus > 0 ? "+ " : "− "}{Math.abs(roll.bonus)}</span>}
                </div>
                <p style={{ margin: 0, fontSize: 46, lineHeight: 1, fontWeight: 700, color: "var(--color-title)" }}>{roll.total}</p>
                <p style={{ margin: 0, fontSize: 13, letterSpacing: ".08em", textTransform: "uppercase", color: roll.crit ? "var(--color-accent)" : roll.nat1 ? "#E06A4E" : "var(--color-muted)" }}>{roll.crit ? "20 natural!" : roll.nat1 ? "1 natural…" : test ? "Teste" : "Dano"}</p>
                <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--color-off)" }}>Clique para fechar</p>
              </div>
            )}
          </div>
        )}
      </aside>
    </>
  );
}
