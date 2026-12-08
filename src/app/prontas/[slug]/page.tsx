import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { Header } from "@/components/Header";
import { EL_COLOR } from "@/lib/rules";
import { THREAT_SKILLS } from "@/lib/threats";
import { findMission } from "@/lib/prontas/missoes";
import { AddMission } from "./AddMission";
import { missionInVault } from "@/lib/prontas/importar";

export const dynamic = "force-dynamic";

const H2 = "m-0 text-[22px] font-bold text-title";
const thumb = (img: string | null, size = 64): React.CSSProperties => ({ width: size, height: size, flex: "none", borderRadius: 10, border: "1px solid var(--color-line)", background: img ? `var(--color-bg) url(${img}) top center/cover` : "var(--color-bg)" });

export default async function Missao({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await requireUser("/prontas/" + slug);
  const m = findMission(slug);
  if (!m) notFound();
  const extras = m.entries.filter((e) => e.kind === "npc" && !m.npcs.some((n) => n.name === e.name));
  return (
    <>
      <Header username={user.username} avatar={user.avatar} />
      <main className="mx-auto flex w-full max-w-[1100px] flex-col gap-6 px-[clamp(16px,3vw,40px)] pb-16 pt-8">
        <Link href="/prontas" className="text-sm text-muted">← Missões prontas</Link>
        <section className="card flex flex-col gap-4 !p-0" style={{ overflow: "hidden" }}>
          <div role="img" aria-label={"Capa de " + m.title} style={{ height: "clamp(160px, 28vw, 300px)", background: `#050505 url(${m.dir}${m.cover ?? m.maps[0][0]}.webp) center/cover` }} />
          <div className="flex flex-col gap-3 p-6 pt-2">
            <span className="text-xs uppercase text-muted" style={{ letterSpacing: "0.06em" }}>{m.fonte}</span>
            <h1 className="m-0 text-[36px] text-title">{m.title}</h1>
            <p className="m-0 text-sm text-muted">NEX {m.nex}% · {m.players}</p>
            <p className="m-0 text-base">{m.synopsis}</p>
            <AddMission slug={m.slug} total={m.entries.length} have={await missionInVault(user.id, m)} />
          </div>
        </section>

        <section className="card flex flex-col gap-4">
          <h2 className={H2}>Mapas</h2>
          <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 300px), 1fr))" }}>
            {m.maps.map(([f, name]) => (
              <a key={f} href={m.dir + f + ".webp"} target="_blank" rel="noreferrer" className="flex flex-col gap-2" style={{ color: "var(--color-text)" }}>
                <span role="img" aria-label={name} className="block rounded-lg border border-line" style={{ aspectRatio: "3/2", background: `#050505 url(${m.dir}${f}.webp) center/contain no-repeat` }} />
                <span className="text-sm">{name}</span>
              </a>
            ))}
          </div>
        </section>

        <details className="card">
          <summary className={H2 + " cursor-pointer"}>Roteiro do mestre <span className="text-sm font-normal text-muted">· contém spoilers · {m.roteiro.length} partes</span></summary>
          <p className="hint mb-0 mt-3">Resumo para conduzir a mesa. O texto completo, com as descrições para ler em voz alta, está no PDF da missão.</p>
          <ol className="m-0 mt-4 flex list-none flex-col gap-4 p-0">
            {m.roteiro.map((r, i) => (
              <li key={i} className="flex flex-col gap-1 border-l-2 pl-4" style={{ borderColor: "var(--color-accent)" }}>
                <span className="text-[17px] font-bold text-title">{r.titulo}</span>
                <span className="text-[15px]" style={{ whiteSpace: "pre-line" }}>{r.texto}</span>
              </li>
            ))}
          </ol>
          {m.locais.length > 0 && (
            <>
              <h3 className="mb-2 mt-6 text-lg text-title">Locais</h3>
              <dl className="m-0 grid gap-x-6 gap-y-2" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))" }}>
                {m.locais.map((l) => <div key={l.name}><dt className="font-bold text-title">{l.name}</dt><dd className="m-0 text-sm text-muted">{l.desc}</dd></div>)}
              </dl>
            </>
          )}
        </details>

        {m.ameacas.length > 0 && (
          <details className="card">
            <summary className={H2 + " cursor-pointer"}>Ameaças <span className="text-sm font-normal text-muted">· {m.ameacas.length}</span></summary>
            <div className="mt-4 flex flex-col gap-5">
              {m.ameacas.map((a) => (
                <article key={a.name} className="flex flex-wrap gap-4 rounded-xl border border-line p-4" style={{ background: "var(--color-bg)" }}>
                  <span style={{ ...thumb(m.img(a.name), 120), backgroundSize: "contain", backgroundRepeat: "no-repeat", backgroundPosition: "center" }} />
                  <div className="flex min-w-0 flex-col gap-2" style={{ flex: "1 1 320px" }}>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="m-0 text-xl text-title">{a.name}</h3>
                      {a.el && EL_COLOR[a.el] && <span className="rounded-full px-2.5 py-0.5 text-xs" style={{ background: EL_COLOR[a.el].c, color: EL_COLOR[a.el].t }}>{a.el}</span>}
                      <span className="text-sm text-muted">VD {a.stats.vd} · {a.stats.kind} · {a.stats.size}</span>
                    </div>
                    <p className="m-0 text-[15px]">{a.desc}</p>
                    <p className="m-0 text-sm text-muted">PV {a.stats.pv} · Defesa {a.stats.def} · {a.stats.mov}m · AGI {a.stats.attrs[0]} FOR {a.stats.attrs[1]} INT {a.stats.attrs[2]} PRE {a.stats.attrs[3]} VIG {a.stats.attrs[4]}</p>
                    <p className="m-0 text-sm text-muted">{THREAT_SKILLS.map((k, i) => `${k} ${a.stats.skills[i]?.[0] ?? 0}d20+${a.stats.skills[i]?.[1] ?? 0}`).join(" · ")}</p>
                    {a.stats.pp && <p className="m-0 text-sm text-muted">Presença perturbadora: {a.stats.pp}</p>}
                    {(a.stats.res || a.stats.vul || a.stats.imun) && <p className="m-0 text-sm text-muted">{[a.stats.imun && "Imune: " + a.stats.imun, a.stats.res && "Resiste: " + a.stats.res, a.stats.vul && "Vulnerável: " + a.stats.vul].filter(Boolean).join(" · ")}</p>}
                    <p className="m-0 text-sm" style={{ whiteSpace: "pre-line" }}>{a.stats.combat}</p>
                  </div>
                </article>
              ))}
            </div>
          </details>
        )}

        <details className="card">
          <summary className={H2 + " cursor-pointer"}>NPCs <span className="text-sm font-normal text-muted">· {m.npcs.length + extras.length}</span></summary>
          <div className="mt-4 grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 320px), 1fr))" }}>
            {m.npcs.map((n) => (
              <div key={n.name} className="flex gap-3">
                <span style={thumb(m.img(n.name))} />
                <div className="min-w-0"><b className="text-title">{n.name}</b><p className="m-0 text-sm">{n.desc}</p><p className="m-0 mt-1 text-[13px] text-muted">{n.notes}</p></div>
              </div>
            ))}
            {extras.map((e) => <div key={e.name} className="flex items-center gap-3"><span style={thumb(e.data.img ?? null)} /><b className="text-title">{e.name}</b></div>)}
          </div>
        </details>

        <details className="card">
          <summary className={H2 + " cursor-pointer"}>Pistas e documentos <span className="text-sm font-normal text-muted">· {m.pistas.length + m.handouts.length}</span></summary>
          {m.handouts.length > 0 && (
            <div className="mt-4 grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 200px), 1fr))" }}>
              {m.handouts.map(([f, name]) => (
                <a key={f} href={m.dir + f + ".webp"} target="_blank" rel="noreferrer" className="flex flex-col gap-2" style={{ color: "var(--color-text)" }}>
                  <span role="img" aria-label={name} className="block rounded-lg border border-line" style={{ aspectRatio: "4/3", background: `var(--color-bg) url(${m.dir}${f}.webp) center/contain no-repeat` }} />
                  <span className="text-sm">{name}</span>
                </a>
              ))}
            </div>
          )}
          <ul className="m-0 mt-4 flex list-none flex-col gap-3 p-0">
            {m.pistas.map((p) => (
              <li key={p.name}><b className="text-title">{p.name}</b> <span className="rounded-full border border-line px-2 py-0.5 text-xs text-muted">{p.clue === "principal" ? "principal" : "complementar"}</span><p className="m-0 text-sm">{p.desc}</p></li>
            ))}
          </ul>
        </details>
      </main>
    </>
  );
}
