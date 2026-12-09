"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import PulseHeart from "@/components/PulseHeart";
import { call } from "@/lib/client";
import type { ReadySheet } from "@/lib/prontas/fichas";
import type { ReadyFavorite } from "@/lib/prontas/favorites";

type Mission = { slug: string; title: string; fonte: string; nex: number; players: string; synopsis: string; cover: string };

export function ReadyFavorites({ missions: initialMissions, sheets: initialSheets }: { missions: Mission[]; sheets: ReadySheet[] }) {
  const router = useRouter();
  const [missions, setMissions] = useState(initialMissions);
  const [sheets, setSheets] = useState(initialSheets);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const remove = async (favorite: ReadyFavorite) => {
    const key = favorite.kind + ":" + favorite.id;
    setBusy(key); setError("");
    try {
      await call("/api/favoritos?kind=" + favorite.kind + "&id=" + encodeURIComponent(favorite.id), "DELETE");
      if (favorite.kind === "missao") setMissions((list) => list.filter((mission) => mission.slug !== favorite.id));
      else setSheets((list) => list.filter((sheet) => sheet.id !== favorite.id));
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(""); }
  };
  const useSheet = async (sheet: ReadySheet) => {
    const key = "use:" + sheet.id;
    setBusy(key); setError("");
    try {
      const { id } = await call<{ id: number }>("/api/sheets", "POST", { pronta: sheet.id });
      router.push("/fichas/" + id);
    } catch (e) { setError((e as Error).message); setBusy(""); }
  };

  return (
    <section className="mx-auto max-w-[1360px] px-5 pb-16 md:px-10" aria-labelledby="ready-favorites-title">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 id="ready-favorites-title" className="h2 !mb-0">Fichas e aventuras prontas</h2>
        <Link href="/prontas" className="btn btn-line">Ver catálogo</Link>
      </div>
      {error && <p role="alert" className="text-err">{error}</p>}
      {!missions.length && !sheets.length ? (
        <p className="card text-muted">Você ainda não favoritou fichas ou aventuras prontas. Use o coração nos cards do catálogo para salvá-los aqui.</p>
      ) : (
        <div className="grid gap-5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 300px), 1fr))" }}>
          {missions.map((mission) => {
            const key = "missao:" + mission.slug;
            return (
              <article key={mission.slug} className="relative flex flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-gold">
                <Link href={"/prontas/" + mission.slug} className="flex flex-1 flex-col text-text">
                  <span role="img" aria-label={"Capa de " + mission.title} className="block" style={{ height: 170, background: `#050505 url(${mission.cover}) center/cover` }} />
                  <span className="flex flex-1 flex-col gap-2 p-4">
                    <span className="text-xs uppercase text-muted">{mission.fonte}</span>
                    <span className="text-xl font-bold text-title">{mission.title}</span>
                    <span className="text-sm text-muted">NEX {mission.nex}% · {mission.players.split(/[,;]/)[0]}</span>
                    <span className="text-sm text-muted">{mission.synopsis}</span>
                  </span>
                </Link>
                <PulseHeart
                  className="absolute right-3 top-3 z-10"
                  liked
                  onChange={(liked) => { if (!liked) void remove({ kind: "missao", id: mission.slug }); }}
                  disabled={busy === key}
                  showCount={false}
                  size={20}
                  label="Remover dos favoritos"
                  likedColor="var(--color-err)"
                  idleColor="var(--color-muted)"
                  pillColor="var(--color-card)"
                />
              </article>
            );
          })}
          {sheets.map((sheet) => {
            const key = "ficha:" + sheet.id;
            return (
              <article key={sheet.id} className="relative flex flex-col gap-3 rounded-2xl border border-line bg-card p-[18px] shadow-gold" style={{ paddingTop: 54 }}>
                <div className="flex items-center gap-3">
                  <span className="ph h-16 w-16 flex-none rounded-xl" style={sheet.portrait ? { background: `var(--color-bg) url(${sheet.portrait}) top center/cover` } : undefined} />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="text-lg font-bold leading-tight text-title">{sheet.name}</span>
                    <span className="text-sm text-muted">{sheet.classe}{sheet.trilha ? " · " + sheet.trilha : ""}</span>
                  </div>
                </div>
                <PulseHeart
                  className="absolute right-3 top-3 z-10"
                  liked
                  onChange={(liked) => { if (!liked) void remove({ kind: "ficha", id: sheet.id }); }}
                  disabled={busy === key}
                  showCount={false}
                  size={20}
                  label="Remover dos favoritos"
                  likedColor="var(--color-err)"
                  idleColor="var(--color-muted)"
                  pillColor="var(--color-bg)"
                />
                <div className="flex flex-wrap gap-1.5 text-xs">
                  <span className="rounded-full border border-line px-2.5 py-1 text-muted">NEX {sheet.nex}%</span>
                  <span className="rounded-full border border-line px-2.5 py-1 text-muted">{sheet.grupo}</span>
                  <span className="rounded-full border border-line px-2.5 py-1 text-muted">{sheet.nivel}</span>
                  {sheet.origem && <span className="rounded-full border border-line px-2.5 py-1 text-muted">{sheet.origem}</span>}
                </div>
                <div className="grid grid-cols-4 gap-2 text-center text-xs text-muted">
                  {([["PV", sheet.pv], ["PE", sheet.pe], ["SAN", sheet.san], ["DEF", sheet.def]] as const).map(([label, value]) => <span key={label} className="rounded-lg border border-line py-1.5"><b className="block text-base text-title">{value}</b>{label}</span>)}
                </div>
                <button type="button" onClick={() => { void useSheet(sheet); }} disabled={!!busy} className="btn btn-dash mt-auto" style={{ opacity: busy && busy !== "use:" + sheet.id ? 0.6 : 1 }}>
                  {busy === "use:" + sheet.id ? "Copiando…" : "Usar esta ficha"}
                </button>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
