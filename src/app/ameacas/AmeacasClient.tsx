"use client";
import { useMemo, useState } from "react";
import { call } from "@/lib/client";
import { EL_COLOR } from "@/lib/rules";
import { THREATS } from "@/lib/threats";
import { ElementBadge, ElementIcon } from "@/components/ElementIcon";
import { ThreatSheet } from "@/components/ThreatSheet";

const norm = (x: string) => x.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const chip = (on: boolean) => "flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-3.5 text-sm " + (on ? "border border-gold bg-gold text-bg" : "border border-line bg-transparent text-text");

export function AmeacasClient({ camps, initialSaved }: { camps: { id: number; name: string }[]; initialSaved: Record<string, number[]> }) {
  const [el, setEl] = useState("Todos");
  const [kind, setKind] = useState("Todos");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"nome" | "vd" | "vd-">("nome");
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [saved, setSaved] = useState(initialSaved);
  const [error, setError] = useState("");

  const list = useMemo(() => {
    const l = THREATS.filter((t) => (el === "Todos" || t.el === el) && (kind === "Todos" || t.kind.startsWith(kind)) && (!q.trim() || norm(t.name).includes(norm(q.trim()))));
    return l.sort((a, b) => (sort === "vd" ? a.vd - b.vd : sort === "vd-" ? b.vd - a.vd : 0) || a.name.localeCompare(b.name, "pt"));
  }, [el, kind, q, sort]);
  const openT = THREATS.find((t) => t.name === open);
  const savedN = Object.values(saved).filter((a) => a.length).length;

  const toggle = async (threat: string, campaignId: number) => {
    setError("");
    try {
      const r = await call<{ saved: boolean }>("/api/threats", "POST", { threat, campaignId });
      setSaved((s) => ({ ...s, [threat]: r.saved ? [...(s[threat] || []), campaignId] : (s[threat] || []).filter((c) => c !== campaignId) }));
    } catch (e) { setError((e as Error).message); }
  };
  const CampMenu = ({ name }: { name: string }) => (
    <div role="menu" className="absolute right-3 top-[calc(100%-6px)] z-10 w-60 rounded-xl border border-accent bg-card p-2 shadow-[0_12px_28px_rgba(0,0,0,.6)]">
      <p className="mx-2 mb-2 mt-1 text-xs text-muted">Salvar em qual campanha?</p>
      {camps.length === 0 && <p className="m-2 text-sm text-muted">Você ainda não é mestre de nenhuma campanha.</p>}
      {camps.map((c) => {
        const on = (saved[name] || []).includes(c.id);
        return (
          <button key={c.id} role="menuitemcheckbox" aria-checked={on} onClick={() => toggle(name, c.id)} className={"flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-lg border-0 px-2.5 text-left text-sm " + (on ? "bg-thumb text-accent" : "bg-transparent text-text")}>
            <span className="truncate">{c.name}</span><span aria-hidden="true">{on ? "✓" : ""}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <main className="mx-auto max-w-[1360px] px-5 pb-16 pt-9 md:px-10">
      <section aria-labelledby="ameacas-h" className="flex flex-col gap-[18px]">
        <div><p className="sig mb-1.5 mt-0 text-xl text-accent" aria-hidden="true">ameacas</p><h1 id="ameacas-h" className="m-0 text-[40px] text-title">Ameaças</h1></div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="m-0 text-sm text-muted">Bestiário de Ordem Paranormal · {THREATS.length} ameaças. Salve na campanha para usar como token e ficha na sessão. <a href="/acervo?aba=ameaca" className="text-accent underline">Criar ameaça personalizada</a></p>
          <span className="text-[13px] text-accent">{savedN ? savedN + (savedN === 1 ? " ameaça salva" : " ameaças salvas") + " em campanhas" : ""}</span>
        </div>
        <div role="tablist" aria-label="Filtrar por elemento" className="flex flex-wrap gap-1.5 border-b border-line pb-2.5">
          {["Todos", "Conhecimento", "Energia", "Morte", "Sangue", "Medo", "Realidade"].map((e) => (
            <button key={e} role="tab" aria-selected={el === e} onClick={() => setEl(e)} className={chip(el === e)}>
              {e !== "Todos" && <ElementIcon el={e} style={{ color: el === e ? "var(--color-bg)" : EL_COLOR[e].c }} />}{e}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex min-h-11 flex-[1_1_280px] items-center gap-2.5 rounded-[10px] border border-line bg-card px-3.5">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--color-muted)" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5" /></svg>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar ameaça" aria-label="Buscar ameaça" autoComplete="off" className="min-w-0 flex-1 border-0 bg-transparent text-[15px] text-text outline-none" />
          </label>
          <div role="radiogroup" aria-label="Tipo" className="flex flex-wrap gap-1.5">
            {["Todos", "Criatura", "Relíquia", "Pessoa", "Animal"].map((k) => <button key={k} role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={chip(kind === k)}>{k}</button>)}
          </div>
          <button onClick={() => setSort(sort === "nome" ? "vd" : sort === "vd" ? "vd-" : "nome")} className={chip(false)}>Ordenar: {{ nome: "nome", vd: "VD ↑", "vd-": "VD ↓" }[sort]}</button>
        </div>
        {error && <p role="alert" className="m-0 text-err">{error}</p>}

        <div className="grid items-start gap-6" style={{ gridTemplateColumns: openT ? "minmax(0, 1fr) min(380px, 100%)" : "minmax(0, 1fr)" }}>
          <div className={openT ? "max-lg:order-2" : ""}>
            {!list.length && <p className="my-6 text-muted">Nenhuma ameaça encontrada com esses filtros.</p>}
            <div className="grid gap-3.5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(280px, 100%), 1fr))" }}>
              {list.map((t) => {
                const inC = saved[t.name] || [];
                return (
                  <article key={t.name} className="relative flex h-[124px] items-center gap-3.5 rounded-[14px] bg-card p-3.5 shadow-gold" style={{ border: "1px solid " + (open === t.name ? "var(--color-gold)" : "var(--color-line)") }}>
                    {inC.length > 0 && <span title={"Salva em " + inC.length + " campanha(s)"} className="absolute left-2 top-2 z-[2] rounded-full bg-gold px-2 py-0.5 text-xs font-bold text-bg">✓ {inC.length}</span>}
                    {t.img ? <span role="img" aria-label={"Ilustração: " + t.name} className="h-[76px] w-16 flex-none rounded-[10px]" style={{ background: `var(--color-bg) url(${t.img}) center 20%/cover no-repeat`, border: "1px solid " + EL_COLOR[t.el].c + "99" }} /> : <ElementBadge el={t.el} size={52} round={false} />}
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="line-clamp-2 text-base font-bold leading-[1.15] text-title [overflow-wrap:anywhere]">{t.name}</span>
                      <span className="line-clamp-2 text-[13px] text-muted">VD {t.vd} · {t.kind} · {t.size}</span>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <button onClick={() => { setOpen(t.name); setAdding(null); }} aria-label={"Abrir ficha de " + t.name} className="btn btn-ghost btn-sm !min-h-[34px]">Ficha</button>
                      <button onClick={() => setAdding(adding === t.name ? null : t.name)} aria-expanded={adding === t.name} aria-label={"Salvar " + t.name + " em uma campanha"} className="btn btn-gold btn-sm !min-h-[34px]">+ Campanha</button>
                    </div>
                    {adding === t.name && <CampMenu name={t.name} />}
                  </article>
                );
              })}
            </div>
          </div>
          {openT && (
            <div className="lg:sticky lg:top-4">
              <ThreatSheet key={openT.name} t={openT} onClose={() => setOpen(null)} footer={
                <div className="relative">
                  <button onClick={() => setAdding(adding === "@" + openT.name ? null : "@" + openT.name)} className="btn btn-gold w-full">+ Salvar em uma campanha</button>
                  {adding === "@" + openT.name && <CampMenu name={openT.name} />}
                </div>
              } />
            </div>
          )}
        </div>
        <p className="m-0 text-xs text-off">Ordem Paranormal é um produto da Jambô Editora e seus criadores. Conteúdo usado aqui só como protótipo acadêmico.</p>
      </section>
    </main>
  );
}
