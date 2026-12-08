"use client";
// Homebrew na ficha: copiar do acervo (seu ou do mestre da campanha) e salvar no acervo o que já está escrito.
import { useEffect, useState } from "react";
import { call } from "@/lib/client";
import { EL_COLOR, type Habilidade, type Item, type Ritual } from "@/lib/rules";
import { HB_LISTS } from "@/lib/acervo";
import { fromEntry, matches, summary, type HbKind, type HbOption } from "@/lib/homebrew";
import { Icon, I } from "@/components/Icons";

const PLURAL: Record<HbKind, string> = { habilidade: "habilidades", ritual: "rituais", equip: "equipamentos" };

/** Botão "Do acervo": abre a lista com busca e copia o registro escolhido para a ficha. */
export function HomebrewPicker({ sheetId, kind, onPick, className = "btn btn-dash" }: { sheetId: number; kind: HbKind; onPick: (o: HbOption) => void; className?: string }) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<HbOption[] | null>(null);
  const [q, setQ] = useState("");
  const [added, setAdded] = useState<Record<number, number>>({});
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    let live = true;
    setList(null); setError(""); setQ(""); setAdded({});
    call<HbOption[]>(`/api/sheets/${sheetId}/homebrew`).then((l) => { if (live) setList(l.filter((o) => o.kind === kind)); }).catch((e) => { if (live) { setError((e as Error).message); setList([]); } });
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", esc);
    return () => { live = false; window.removeEventListener("keydown", esc); };
  }, [open, sheetId, kind]);

  const shown = (list ?? []).filter((o) => matches(q, o.name, o.desc, o.el, summary(kind, o)));
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>Do acervo</button>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <div role="dialog" aria-modal="true" aria-label={"Copiar " + PLURAL[kind] + " do acervo"} className="flex max-h-[84vh] w-full max-w-[560px] flex-col gap-3 rounded-[14px] border border-line bg-card p-4 shadow-gold">
            <div className="flex items-center gap-3">
              <h2 className="h2 !mb-0 flex-1 capitalize">{PLURAL[kind]} do acervo</h2>
              <button type="button" aria-label="Fechar" onClick={() => setOpen(false)} className="h-9 w-9 cursor-pointer rounded-lg border border-line bg-bg text-text">×</button>
            </div>
            <input className="f" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={"Buscar " + PLURAL[kind]} aria-label={"Buscar " + PLURAL[kind] + " no acervo"} />
            {error && <p role="alert" className="m-0 text-sm text-err">{error}</p>}
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
              {list === null && <p className="m-0 text-sm text-muted">Carregando…</p>}
              {shown.map((o) => { const c = o.el ? EL_COLOR[o.el]?.c : null; return (
                <div key={o.id} className="flex items-start gap-3 rounded-[10px] border border-line bg-bg p-3" style={c ? { borderColor: c + "99" } : undefined}>
                  <div className="min-w-0 flex-1">
                    <p className="m-0 flex flex-wrap items-center gap-2 font-semibold text-title" style={{ overflowWrap: "anywhere" }}>{o.name}{!o.mine && <span className="rounded-full border border-gold px-2 text-[11px] font-normal text-accent">do mestre</span>}</p>
                    <p className="m-0 text-[13px] text-muted">{summary(kind, o)}</p>
                    {o.desc && <p className="m-0 mt-1 text-[13px] text-text" style={{ display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden", overflowWrap: "anywhere" }}>{o.desc}</p>}
                  </div>
                  <button type="button" className="btn btn-line btn-sm flex-none" onClick={() => { onPick(o); setAdded((a) => ({ ...a, [o.id]: (a[o.id] ?? 0) + 1 })); }}>{added[o.id] ? "Adicionado" + (added[o.id] > 1 ? " ×" + added[o.id] : "") : "Adicionar"}</button>
                </div>
              ); })}
              {list !== null && !shown.length && !error && (
                <p className="ph m-0 rounded-xl p-6 text-center text-sm text-muted">{list.length ? "Nada encontrado." : <>Ainda não há {PLURAL[kind]} no acervo. Crie em <a className="text-accent underline" href={"/acervo?aba=" + kind}>Meu acervo</a> ou use “Salvar no acervo” em algo que já está na ficha.</>}</p>
              )}
            </div>
            <button type="button" className="btn btn-gold" onClick={() => setOpen(false)}>Concluir</button>
          </div>
        </div>
      )}
    </>
  );
}

/** Guarda no acervo de quem está editando a entrada que já está na ficha. */
export function SaveHomebrew({ kind, entry, compact }: { kind: HbKind; entry: Habilidade | Ritual | Item; compact?: boolean }) {
  const [state, setState] = useState<"idle" | "busy" | "ok">("idle");
  const [error, setError] = useState("");
  const sig = JSON.stringify(entry);
  useEffect(() => { setState("idle"); setError(""); }, [sig]);
  const save = async () => {
    const r = fromEntry(kind, entry, HB_LISTS);
    if (!r.name) { setError("Dê um nome antes de salvar no acervo."); return; }
    setState("busy"); setError("");
    try { await call("/api/vault", "POST", { kind, name: r.name, data: { desc: r.desc, el: r.el, hb: r.hb } }); setState("ok"); } catch (e) { setError((e as Error).message); setState("idle"); }
  };
  const label = error || (state === "ok" ? "Salvo no acervo" : state === "busy" ? "Salvando…" : "Salvar no acervo");
  if (compact) return (
    <button type="button" aria-label={label + (entry.nome ? ": " + entry.nome : "")} title={label} disabled={state !== "idle"} onClick={() => void save()} className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-line bg-bg text-text" style={error ? { borderColor: "#E06A4E", color: "#E06A4E" } : state === "ok" ? { borderColor: "var(--color-gold)", color: "var(--color-accent)" } : undefined}>
      <Icon d={state === "ok" ? I.check : I.keep} size={16} />
    </button>
  );
  return <button type="button" disabled={state !== "idle"} onClick={() => void save()} className="btn btn-ghost btn-sm self-end" style={error ? { color: "#E06A4E", borderColor: "#E06A4E" } : undefined}>{label}</button>;
}
