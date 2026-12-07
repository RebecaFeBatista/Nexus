"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ATTRS, ATTR_FULL, compute, EL_COLOR, RITUAL_COST, signed, type Sheet } from "@/lib/rules";
import { ElementIcon } from "@/components/ElementIcon";

const BARS = [["pv", "PV", "#E9C25A"], ["pe", "PE", "#D9A714"], ["san", "SAN", "#F5F0E1"]] as const;
const TABS = [["status", "Status"], ["pericias", "Perícias"], ["combate", "Combate e itens"], ["rituais", "Rituais"]] as const;

type Props = {
  sheet: Sheet; sheetId: number; own: boolean; mesaId: number;
  onClose: () => void; onRoll: (label: string, expr: string, kind: "test" | "sum") => void;
  onRes: (k: "pv" | "pe" | "san", v: number) => void; onCast: (nome: string, circ: number, el: string) => void;
};

/** Ficha resumida dentro da sessão: tudo aqui é clicável para rolar. */
export function SheetDrawer({ sheet: s, sheetId, own, mesaId, onClose, onRoll, onRes, onCast }: Props) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("status");
  const c = useMemo(() => compute(s), [s]);
  const name = s.name || "Agente sem nome";
  return (
    <>
      <div onClick={onClose} className="fixed inset-0 z-[60] bg-black/55" style={{ animation: "fadeIn .2s ease-out" }} />
      <aside role="dialog" aria-label={(own ? "Sua ficha: " : "Ficha de ") + name} className="fixed bottom-0 right-0 top-0 z-[61] flex w-[min(440px,100vw)] flex-col border-l border-line bg-[#141410] shadow-[-18px_0_44px_rgba(0,0,0,.6)]" style={{ animation: "slideIn .2s ease-out" }}>
        <div className="flex items-center gap-3.5 border-b border-line p-[18px]" style={{ background: "linear-gradient(135deg, rgba(217,167,20,.14) 0%, #1A1A16 70%)" }}>
          <span className="ph h-16 w-16 flex-none rounded-full border-2 border-gold" style={s.portrait ? { background: `url(/api/files/${s.portrait}) center/cover` } : undefined} />
          <div className="min-w-0 flex-1">
            <p className="m-0 mb-0.5 text-xs uppercase tracking-[.08em] text-accent">{own ? "Sua ficha" : "Ficha do jogador"}</p>
            <p className="m-0 truncate text-[22px] font-bold text-title">{name}</p>
            <p className="m-0 mt-0.5 text-[13px] text-muted">{s.classe || "Sem classe"} · NEX {s.nex}%{s.origem ? " · " + s.origem : ""}</p>
          </div>
          <button onClick={onClose} aria-label="Fechar ficha" className="h-10 w-10 cursor-pointer rounded-lg border border-line bg-transparent text-lg text-text">×</button>
        </div>
        <div className="flex flex-col gap-2.5 border-b border-line px-[18px] py-3.5">
          {BARS.map(([k, l, color]) => {
            const max = c.max[k], v = Math.min(s.cur[k], max);
            return (
              <div key={k} className="flex items-center gap-2.5">
                <span className="w-9 text-sm font-bold text-title">{l}</span>
                <button aria-label={"Diminuir " + l} onClick={() => onRes(k, v - 1)} className="h-8 w-8 cursor-pointer rounded-lg border border-line bg-bg text-text">−</button>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-bg"><div className="h-full rounded-full transition-[width]" style={{ width: (max ? Math.round((v / max) * 100) : 0) + "%", background: color }} /></div>
                <button aria-label={"Aumentar " + l} onClick={() => onRes(k, v + 1)} className="h-8 w-8 cursor-pointer rounded-lg border border-line bg-bg text-text">+</button>
                <span className="w-[62px] text-right text-sm text-title">{v} / {max}</span>
              </div>
            );
          })}
        </div>
        <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-line px-3">
          {TABS.map(([id, l]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className="min-h-10 cursor-pointer whitespace-nowrap border-0 bg-transparent px-3 text-sm" style={tab === id ? { color: "#E9C25A", borderBottom: "2px solid #D9A714" } : { color: "#C9C3B0", borderBottom: "2px solid transparent" }}>{l}</button>)}
        </div>
        <div className="flex flex-1 flex-col gap-3.5 overflow-y-auto p-[18px]">
          {tab === "status" && (
            <>
              <div className="grid grid-cols-5 gap-1.5 text-center">
                {ATTRS.map((a) => (
                  <button key={a} onClick={() => onRoll(ATTR_FULL[a], s.attrs[a] + "d20", "test")} aria-label={"Rolar " + ATTR_FULL[a]} className="cursor-pointer rounded-[10px] border border-line bg-bg py-2 text-text hover:border-gold">
                    <span className="block text-[11px] text-muted">{a}</span><span className="text-xl text-title">{s.attrs[a]}</span>
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="rounded-[10px] border border-line bg-bg p-2"><span className="block text-[11px] text-muted">DEFESA</span><span className="text-lg">{c.defesa}</span></div>
                <div className="rounded-[10px] border border-line bg-bg p-2"><span className="block text-[11px] text-muted">DESLOCAMENTO</span><span className="text-lg">{s.desloc}</span></div>
                <div className="rounded-[10px] border border-line bg-bg p-2"><span className="block text-[11px] text-muted">PE / RODADA</span><span className="text-lg">{c.peRodada}</span></div>
              </div>
              {(s.protecao || s.resist) && <p className="m-0 text-sm text-muted">{s.protecao && <>Proteção: <span className="text-text">{s.protecao}</span><br /></>}{s.resist && <>Resistências: <span className="text-text">{s.resist}</span></>}</p>}
              {s.habs.length > 0 && <div><p className="mb-1.5 mt-0 text-[13px] text-accent">Habilidades</p>{s.habs.map((h, i) => <div key={i} className="mb-1.5 rounded-[10px] border border-line bg-bg p-2.5 text-sm"><span className="font-semibold text-title">{h.nome || "Habilidade"}</span> <span className="text-xs text-muted">· {h.tipo}</span>{h.desc && <p className="m-0 mt-1 text-[13px] text-muted">{h.desc}</p>}</div>)}</div>}
              <p className="m-0 text-xs text-off">Clique em um atributo, perícia ou ataque para rolar. O resultado vai para o chat da mesa.</p>
            </>
          )}
          {tab === "pericias" && (
            <div>
              {c.skills.map((k) => (
                <button key={k.name} disabled={k.blocked} title={k.blocked ? "Somente treinada" : undefined} onClick={() => onRoll(k.label, k.expr, "test")} className="flex w-full cursor-pointer items-center justify-between gap-2 border-0 border-b border-[#26251F] px-1 py-2 text-left text-sm text-text hover:bg-high" style={{ background: k.treino ? "rgba(217,167,20,.1)" : "transparent" }}>
                  <span>{k.label}<span className="font-bold text-accent"> {k.mark}</span></span>
                  <span className="text-muted">{k.dice}d20 <b className="text-title">{signed(k.bonus)}</b></span>
                </button>
              ))}
            </div>
          )}
          {tab === "combate" && (
            <>
              <p className="m-0 text-[13px] text-accent">Ataques</p>
              {c.attacks.map((k, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2 rounded-[10px] border border-line bg-bg p-2.5">
                  <div className="min-w-0 flex-1"><p className="m-0 truncate font-semibold text-title">{k.nome || "Ataque"}</p><p className="m-0 text-xs text-muted">Ataque {k.expr} · Dano {k.dano}{k.crit ? " · " + k.crit : ""}{k.alcance ? " · " + k.alcance : ""}</p></div>
                  <button onClick={() => onRoll((k.nome || "Ataque") + " · ataque", k.expr, "test")} className="btn btn-gold btn-sm">Atacar</button>
                  <button onClick={() => onRoll((k.nome || "Ataque") + " · dano", k.dano, "sum")} className="btn btn-line btn-sm">Dano</button>
                </div>
              ))}
              {!c.attacks.length && <p className="m-0 text-sm text-muted">Nenhum ataque cadastrado.</p>}
              <p className="m-0 mt-2 text-[13px] text-accent">Inventário · carga {c.carga}/{c.cargaMax}</p>
              {s.itens.length ? s.itens.map((it, i) => <div key={i} className="flex justify-between border-b border-[#26251F] px-1 py-1.5 text-sm"><span>{it.nome || "Item"}</span><span className="text-muted">cat. {it.cat} · {it.esp} esp.</span></div>) : <p className="m-0 text-sm text-muted">Inventário vazio.</p>}
            </>
          )}
          {tab === "rituais" && (
            <>
              <p className="m-0 text-sm text-muted">DT dos rituais: <b className="text-title">{c.dtRitual}</b></p>
              {s.rituais.length ? s.rituais.map((r, i) => {
                const ec = EL_COLOR[r.el]?.c || "#C9C3B0", cost = RITUAL_COST[r.circ - 1];
                return (
                  <div key={i} className="flex flex-col gap-1.5 rounded-[10px] bg-bg p-2.5" style={{ border: "1px solid " + ec + "99" }}>
                    <div className="flex items-center gap-2">
                      {r.el && <ElementIcon el={r.el} size={18} style={{ color: ec }} />}
                      <span className="flex-1 font-semibold text-title">{r.nome || "Ritual"}</span>
                      <span className="text-xs text-muted">{r.circ}º círculo · {cost} PE</span>
                    </div>
                    <span className="sig text-lg" aria-hidden="true" style={{ color: ec }}>{r.nome || "ritual"}</span>
                    {r.efeito && <p className="m-0 text-[13px] text-muted">{r.efeito}</p>}
                    <button disabled={Math.min(s.cur.pe, c.max.pe) < cost} onClick={() => onCast(r.nome || "um ritual", r.circ, r.el)} className="btn btn-gold btn-sm self-start">Conjurar (−{cost} PE)</button>
                  </div>
                );
              }) : <p className="m-0 text-sm text-muted">Nenhum ritual conhecido.</p>}
            </>
          )}
        </div>
        {own && <div className="border-t border-line p-3.5"><Link href={`/fichas/${sheetId}?mesa=${mesaId}`} className="btn btn-line w-full">Abrir ficha completa</Link></div>}
      </aside>
    </>
  );
}
