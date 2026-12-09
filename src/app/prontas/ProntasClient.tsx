"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { call } from "@/lib/client";
import PulseHeart from "@/components/PulseHeart";
import { EL_COLOR } from "@/lib/rules";
import { FAIXAS, GRUPOS, NIVEIS, type ReadySheet } from "@/lib/prontas/fichas";
import type { ReadyFavorite, ReadyFavoriteKind } from "@/lib/prontas/favorites";

type MissionCard = { slug: string; title: string; fonte: string; nex: number; players: string; synopsis: string; cover: string; counts: Record<string, number> };
const COUNT_LABEL: Record<string, [string, string]> = { mapas: ["mapa", "mapas"], npcs: ["NPC", "NPCs"], ameacas: ["ameaça", "ameaças"], pistas: ["pista", "pistas"], documentos: ["documento", "documentos"] };
const norm = (x: string) => x.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function ProntasClient({ missions, sheets, initialTab, initialFavorites }: { missions: MissionCard[]; sheets: ReadySheet[]; initialTab: "missoes" | "fichas"; initialFavorites: ReadyFavorite[] }) {
  const router = useRouter();
  const [tab, setTab] = useState(initialTab);
  const [q, setQ] = useState("");
  const [grupo, setGrupo] = useState("");
  const [faixa, setFaixa] = useState("");
  const [nivel, setNivel] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [favorites, setFavorites] = useState(initialFavorites);
  const [favoriteBusy, setFavoriteBusy] = useState("");
  const grupos = useMemo(() => GRUPOS.filter((g) => sheets.some((s) => s.grupo === g)), [sheets]);
  const list = useMemo(() => sheets.filter((s) => { const f = FAIXAS.find((x) => x[0] === faixa); return (!f || (s.nex >= f[1] && s.nex <= f[2])) && (!nivel || s.nivel === nivel); }).filter((s) => (!grupo || s.grupo === grupo) && (!q.trim() || norm([s.name, s.classe, s.trilha, s.origem, s.grupo].join(" ")).includes(norm(q.trim())))), [sheets, grupo, q, faixa, nivel]);

  const use = async (s: ReadySheet) => {
    setBusy(s.id); setError("");
    try { const { id } = await call<{ id: number }>("/api/sheets", "POST", { pronta: s.id }); router.push("/fichas/" + id); }
    catch (e) { setError((e as Error).message); setBusy(""); }
  };
  const toggleFavorite = async (kind: ReadyFavoriteKind, id: string, nextFavorite: boolean) => {
    const key = kind + ":" + id, saved = favorites.some((favorite) => favorite.kind === kind && favorite.id === id);
    setFavoriteBusy(key); setError("");
    setFavorites((list) => nextFavorite
      ? list.some((favorite) => favorite.kind === kind && favorite.id === id) ? list : [...list, { kind, id }]
      : list.filter((favorite) => favorite.kind !== kind || favorite.id !== id));
    try {
      if (nextFavorite) {
        await call("/api/favoritos", "POST", { kind, id });
      } else {
        await call("/api/favoritos?kind=" + kind + "&id=" + encodeURIComponent(id), "DELETE");
      }
    } catch (e) {
      setFavorites((list) => saved
        ? list.some((favorite) => favorite.kind === kind && favorite.id === id) ? list : [...list, { kind, id }]
        : list.filter((favorite) => favorite.kind !== kind || favorite.id !== id));
      setError((e as Error).message);
    }
    finally { setFavoriteBusy(""); }
  };
  const isFavorite = (kind: ReadyFavoriteKind, id: string) => favorites.some((favorite) => favorite.kind === kind && favorite.id === id);
  const tabBtn = (id: "missoes" | "fichas", label: string, n: number) => (
    <button type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className="btn" style={tab === id ? { background: "var(--color-gold)", color: "#0D0D0B", border: 0 } : { background: "transparent", color: "var(--color-text)", border: "1px solid var(--color-line)" }}>
      {label} <span style={{ opacity: 0.7, fontWeight: 400 }}>{n}</span>
    </button>
  );

  return (
    <main className="mx-auto flex w-full max-w-[1360px] flex-col gap-6 px-[clamp(16px,3vw,40px)] pb-16 pt-8">
      <div>
        <p className="sig m-0 mb-1.5 text-[22px] text-accent" aria-hidden="true">material pronto</p>
        <h1 className="m-0 mb-1.5 text-[40px] text-title">Prontas</h1>
        <p className="hint text-base">Missões com mapas, tokens e pistas para jogar hoje, e agentes já montados para copiar e editar.</p>
      </div>
      <div role="tablist" aria-label="Material pronto" className="flex flex-wrap gap-2">
        {tabBtn("missoes", "Missões", missions.length)}
        {tabBtn("fichas", "Fichas", sheets.length)}
      </div>
      {error && <p role="alert" className="m-0" style={{ color: "#E06A4E" }}>{error}</p>}

      {tab === "missoes" && (
        <div className="grid gap-6" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 380px), 1fr))" }}>
          {missions.map((m) => {
            const saved = isFavorite("missao", m.slug), key = "missao:" + m.slug;
            return (
              <article key={m.slug} className="relative flex flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-gold hover:border-accent">
                <Link href={"/prontas/" + m.slug} className="flex flex-1 flex-col" style={{ color: "var(--color-text)" }}>
                  <span role="img" aria-label={"Capa de " + m.title} className="block" style={{ height: 190, background: `#050505 url(${m.cover}) center/cover` }} />
                  <span className="flex flex-1 flex-col gap-2.5 p-[18px]">
                    <span className="text-xs uppercase text-muted" style={{ letterSpacing: "0.06em" }}>{m.fonte}</span>
                    <span className="text-[22px] font-bold text-title">{m.title}</span>
                    <span className="text-sm text-muted">NEX {m.nex}% · {m.players.split(/[,;]/)[0]}</span>
                    <span className="text-[15px]" style={{ display: "-webkit-box", WebkitLineClamp: 4, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{m.synopsis}</span>
                    <span className="mt-auto flex flex-wrap gap-1.5 pt-1">
                      {Object.entries(m.counts).filter(([, n]) => n > 0).map(([k, n]) => <span key={k} className="rounded-full border border-line px-2.5 py-1 text-xs text-muted">{n} {COUNT_LABEL[k][n === 1 ? 0 : 1]}</span>)}
                    </span>
                  </span>
                </Link>
                <PulseHeart
                  className="absolute right-3 top-3 z-10"
                  liked={saved}
                  onChange={(liked) => { void toggleFavorite("missao", m.slug, liked); }}
                  disabled={favoriteBusy === key}
                  showCount={false}
                  size={20}
                  label={saved ? "Remover dos favoritos" : "Adicionar aos favoritos"}
                  likedColor="var(--color-err)"
                  idleColor="var(--color-muted)"
                  pillColor="var(--color-card)"
                />
              </article>
            );
          })}
        </div>
      )}

      {tab === "fichas" && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <input className="f" style={{ flex: "1 1 240px", maxWidth: 360 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome, classe, trilha…" aria-label="Buscar ficha pronta" />
            <div role="radiogroup" aria-label="Grupo" className="flex flex-wrap gap-1.5">
              {["", ...grupos].map((g) => (
                <button key={g || "todos"} type="button" role="radio" aria-checked={grupo === g} onClick={() => setGrupo(g)} className="cursor-pointer rounded-full px-3.5 text-sm" style={{ minHeight: 36, fontFamily: '"Girassol", serif', ...(grupo === g ? { background: "var(--color-gold)", color: "#0D0D0B", border: 0 } : { background: "var(--color-bg)", color: "var(--color-text)", border: "1px solid var(--color-line)" }) }}>{g || "Todos"}</button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {([["NEX", faixa, setFaixa, FAIXAS.map((f) => f[0])], ["Dificuldade de jogar", nivel, setNivel, [...NIVEIS]]] as const).map(([label, val, setVal, opts]) => (
              <div key={label} role="radiogroup" aria-label={label} className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs uppercase text-muted" style={{ letterSpacing: "0.06em" }}>{label}</span>
                {["", ...opts].map((o) => (
                  <button key={o || "todos"} type="button" role="radio" aria-checked={val === o} onClick={() => setVal(o)} className="cursor-pointer rounded-full px-3 text-[13px]" style={{ minHeight: 32, fontFamily: '"Girassol", serif', ...(val === o ? { background: "var(--color-gold)", color: "#0D0D0B", border: 0 } : { background: "var(--color-bg)", color: "var(--color-text)", border: "1px solid var(--color-line)" }) }}>{o || "Qualquer"}</button>
                ))}
              </div>
            ))}
            <span className="text-sm text-muted">{list.length} {list.length === 1 ? "ficha" : "fichas"}</span>
          </div>
          <p className="hint m-0">Agentes da Ordo Realitas adaptados por fã (@cccoronaaa) para o sistema do livro. A cópia vira uma ficha sua: PV, PE e SAN seguem o cálculo do livro e você ajusta o que quiser.</p>
          {!list.length && <div className="card text-muted">Nenhuma ficha com esse filtro.</div>}
          <div className="grid gap-5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 300px), 1fr))" }}>
            {list.map((s) => {
              const saved = isFavorite("ficha", s.id), key = "ficha:" + s.id;
              return (
              <div key={s.id} className="relative flex flex-col gap-3 rounded-2xl border border-line bg-card p-[18px] shadow-gold" style={{ paddingTop: 54 }}>
                <div className="flex items-center gap-3.5">
                  <span className="ph h-16 w-16 flex-none rounded-xl" style={s.portrait ? { background: `var(--color-bg) url(${s.portrait}) top center/cover` } : undefined} />
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="text-lg font-bold leading-tight text-title" style={{ overflowWrap: "anywhere" }}>{s.name}</span>
                    <span className="text-sm text-muted">{s.classe}{s.trilha ? " · " + s.trilha : ""}</span>
                  </div>
                </div>
                <PulseHeart
                  className="absolute right-3 top-3 z-10"
                  liked={saved}
                  onChange={(liked) => { void toggleFavorite("ficha", s.id, liked); }}
                  disabled={favoriteBusy === key}
                  showCount={false}
                  size={20}
                  label={saved ? "Remover dos favoritos" : "Adicionar aos favoritos"}
                  likedColor="var(--color-err)"
                  idleColor="var(--color-muted)"
                  pillColor="var(--color-card)"
                />
                <div className="flex flex-wrap gap-1.5 text-xs">
                  <span className="rounded-full border border-line px-2.5 py-1 text-muted">NEX {s.nex}%</span>
                  <span className="rounded-full border border-line px-2.5 py-1 text-muted">{s.grupo}</span>
                  <span className="rounded-full border border-line px-2.5 py-1 text-muted" title="Dificuldade de jogar: quanto a ficha tem de rituais e habilidades para acompanhar">{s.nivel}</span>
                  {s.origem && <span className="rounded-full border border-line px-2.5 py-1 text-muted">{s.origem}</span>}
                  {s.afinidade && EL_COLOR[s.afinidade] && <span className="rounded-full px-2.5 py-1" style={{ border: "1px solid " + EL_COLOR[s.afinidade].c, color: "var(--color-title)" }}>{s.afinidade}</span>}
                </div>
                <div className="grid grid-cols-4 gap-2 text-center text-xs text-muted">
                  {([["PV", s.pv], ["PE", s.pe], ["SAN", s.san], ["DEF", s.def]] as const).map(([l, v]) => <span key={l} className="rounded-lg border border-line py-1.5"><b className="block text-base text-title">{v}</b>{l}</span>)}
                </div>
                {(s.ataques.length > 0 || s.rituais > 0) && <p className="m-0 text-[13px] text-muted">{[s.ataques.join(", "), s.rituais ? s.rituais + (s.rituais === 1 ? " ritual" : " rituais") : ""].filter(Boolean).join(" · ")}</p>}
                <button type="button" onClick={() => use(s)} disabled={!!busy} className="btn btn-dash mt-auto" style={{ opacity: busy && busy !== s.id ? 0.6 : 1 }}>{busy === s.id ? "Copiando…" : "Usar esta ficha"}</button>
              </div>
            );})}
          </div>
        </>
      )}
    </main>
  );
}
