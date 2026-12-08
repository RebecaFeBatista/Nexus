"use client";
import { useState } from "react";
import { EL_COLOR, ATTRS } from "@/lib/rules";
import { THREAT_SKILLS, threatExpr, type Threat } from "@/lib/threats";
import { ElementBadge } from "./ElementIcon";

/** Ficha de uma ameaça (bestiário e mesa do mestre). `onRoll` deixa as perícias clicáveis. */
export function ThreatSheet({ t, onClose, onRoll, footer, pv }: { t: Threat; onClose: () => void; onRoll?: (label: string, expr: string) => void; footer?: React.ReactNode; pv?: React.ReactNode }) {
  const [tab, setTab] = useState("status");
  const c = (EL_COLOR[t.el] || EL_COLOR.Realidade).c;
  const lists: [string, string[]][] = ([["Presença perturbadora", t.pp ? [t.pp] : []], ["Sentidos", t.sense ? [t.sense] : []], ["Imunidades", t.imun], ["Resistências", t.res], ["Vulnerabilidades", t.vul]] as [string, string[]][]).filter(([, i]) => i.length);
  return (
    <aside aria-label={t.name} className="overflow-hidden rounded-2xl border border-line bg-card shadow-gold">
      {t.img && (
        <div className="relative h-[260px] border-b border-line" style={{ background: `radial-gradient(circle at 50% 60%, ${c}33, var(--color-bg) 70%)` }}>
          <div role="img" aria-label={"Ilustração: " + t.name} className="absolute inset-3" style={{ background: `url(${t.img}) center/contain no-repeat` }} />
        </div>
      )}
      <div className="flex items-center gap-3.5 border-b border-line p-[18px]" style={{ background: `linear-gradient(135deg, ${c}2e 0%, var(--color-card) 70%)` }}>
        {!t.img && <ElementBadge el={t.el} size={64} round={false} />}
        <div className="min-w-0 flex-1">
          <p className="m-0 text-[22px] font-bold text-title">{t.name}</p>
          <p className="m-0 mt-0.5 text-sm text-muted">VD {t.vd} · {t.kind} · {t.size}</p>
          <p className="m-0 mt-0.5 text-[13px] text-accent">{t.el}{t.sec.length ? " (+ " + t.sec.join(", ") + ")" : ""}</p>
        </div>
        <button onClick={onClose} aria-label="Fechar ficha" className="h-10 w-10 cursor-pointer rounded-lg border border-line bg-transparent text-lg text-text">×</button>
      </div>
      <div className="flex flex-col gap-3.5 px-[18px] pb-[18px] pt-3.5">
        <div className="flex items-center justify-between gap-2.5 rounded-[10px] border border-line bg-bg px-3 py-2">
          <span className="text-[13px] text-muted">PV</span>{pv ?? <span className="text-lg text-title">{t.pv} / {t.pv}</span>}
        </div>
        <div role="tablist" className="flex gap-1 border-b border-line">
          {[["status", "Status"], ["combate", "Combate"], ["descricao", "Descrição"]].map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className="min-h-10 cursor-pointer border-0 bg-transparent px-3 text-sm" style={tab === id ? { color: "var(--color-accent)", borderBottom: "2px solid var(--color-gold)" } : { color: "var(--color-muted)", borderBottom: "2px solid transparent" }}>{label}</button>
          ))}
        </div>
        {tab === "status" ? (
          <>
            <div className="grid grid-cols-5 gap-1.5 text-center">
              {ATTRS.map((k, i) => {
                const expr = t.attrs[i] + "d20";
                const cell = <><span className="block text-[11px] text-muted">{k}</span><span className="text-xl text-title">{t.attrs[i]}</span></>;
                return onRoll ? <button key={k} onClick={() => onRoll(t.name + " · " + k, expr)} className="cursor-pointer rounded-[10px] border border-line bg-bg py-2 hover:border-gold">{cell}</button> : <div key={k} className="rounded-[10px] border border-line bg-bg py-2">{cell}</div>;
              })}
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-center">
              <div className="rounded-[10px] border border-line bg-bg p-2"><span className="block text-[11px] text-muted">DEFESA</span><span className="text-lg">{t.def}</span></div>
              <div className="rounded-[10px] border border-line bg-bg p-2"><span className="block text-[11px] text-muted">DESLOCAMENTO</span><span className="text-lg">{t.mov}</span></div>
            </div>
            <div>
              <p className="mb-1.5 mt-0 text-[13px] text-accent">Perícias{onRoll ? " · clique para rolar" : ""}</p>
              {THREAT_SKILLS.map((k, i) => {
                const expr = threatExpr(t.skills[i]);
                const row = <><span className="text-muted">{k}</span><span>{expr ?? "—"}</span></>;
                return onRoll && expr ? <button key={k} onClick={() => onRoll(t.name + " · " + k, expr)} className="flex w-full cursor-pointer justify-between border-0 border-b border-high bg-transparent px-0.5 py-1.5 text-sm text-text hover:bg-high">{row}</button> : <div key={k} className="flex justify-between border-b border-high px-0.5 py-1.5 text-sm">{row}</div>;
              })}
            </div>
            {lists.map(([k, items]) => (
              <div key={k}>
                <p className="mb-1.5 mt-0 text-[13px] text-accent">{k}</p>
                <div className="flex flex-wrap gap-1.5">{items.map((i) => <span key={i} className="rounded-full border border-line px-2.5 py-1 text-xs">{i}</span>)}</div>
              </div>
            ))}
          </>
        ) : (t.custom ? (tab === "combate" ? t.combat : [t.desc, t.notes && "Observações do mestre:\n" + t.notes].filter(Boolean).join("\n\n")) : "") ? (
          <p className="m-0 whitespace-pre-wrap text-sm leading-relaxed" style={{ overflowWrap: "anywhere" }}>{tab === "combate" ? t.combat : [t.desc, t.notes && "Observações do mestre:\n" + t.notes].filter(Boolean).join("\n\n")}</p>
        ) : (
          <div className="ph flex min-h-[180px] items-center justify-center rounded-xl p-4 text-center text-sm text-muted">
            {t.custom ? (tab === "combate" ? "Nenhuma ação cadastrada. Edite esta ameaça no seu acervo." : "Sem descrição. Edite esta ameaça no seu acervo.") : tab === "combate" ? "Ações, ataques e dano: texto do livro, cadastrado pelo mestre (fora do MVP)." : "Descrição e habilidades: texto do livro, cadastrado pelo mestre (fora do MVP)."}
          </div>
        )}
        {footer}
      </div>
    </aside>
  );
}
