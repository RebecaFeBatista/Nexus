"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { call } from "@/lib/client";
import type { Person } from "@/lib/social";

type Table = { id: number; name: string };
type Tab = "amigos" | "seguindo" | "seguidores";
const TABS: [Tab, string, string][] = [
  ["amigos", "Amigos", "Vocês se seguem. Ninguém aqui ainda: siga alguém e, quando a pessoa seguir de volta, ela aparece."],
  ["seguindo", "Seguindo", "Você ainda não segue ninguém. Procure pelo nome de usuário ali em cima."],
  ["seguidores", "Seguidores", "Ninguém segue você ainda."],
];

export function AmigosClient({ initial, tables, open }: { initial: Person[]; tables: Table[]; open: { id: number; name: string; code: string; master: string }[] }) {
  const [people, setPeople] = useState(initial);
  const [tab, setTab] = useState<Tab>(initial.some((p) => p.following && p.follower) || !initial.length ? "amigos" : initial.some((p) => p.follower && !p.following) ? "seguidores" : "seguindo");
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Person[] | null>(null);
  const [calling, setCalling] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setFound(null); return; }
    const t = setTimeout(() => call<Person[]>("/api/amigos?q=" + encodeURIComponent(term)).then(setFound).catch(() => setFound([])), 200);
    return () => clearTimeout(t);
  }, [q]);
  // atualiza quem está online a cada 30s
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) call<Person[]>("/api/amigos").then(setPeople).catch(() => {}); }, 30_000); return () => clearInterval(t); }, []);
  // quem chegou aqui já viu os novos seguidores
  useEffect(() => { void call("/api/amigos", "PUT").catch(() => {}); }, []);

  const groups = useMemo(() => ({ amigos: people.filter((p) => p.following && p.follower).sort((a, b) => Number(b.online) - Number(a.online)), seguindo: people.filter((p) => p.following), seguidores: people.filter((p) => p.follower) }), [people]);
  /** Aplica a mudança na lista de ligações e no resultado da busca. */
  const patch = (name: string, change: Partial<Person>, base?: Person) => {
    setPeople((l) => { const cur = l.find((p) => p.username === name) ?? base; if (!cur) return l; const next = { ...cur, ...change }; const rest = l.filter((p) => p.username !== name); return next.following || next.follower ? [...rest, next].sort((a, b) => a.username.localeCompare(b.username, "pt")) : rest; });
    setFound((l) => l && l.map((p) => (p.username === name ? { ...p, ...change } : p)));
  };
  const run = async (fn: () => Promise<unknown>, ok: string) => { setError(""); setNote(""); try { await fn(); setNote(ok); } catch (e) { setError((e as Error).message); } };
  const follow = (p: Person) => run(async () => { await call("/api/amigos", "POST", { username: p.username }); patch(p.username, { following: true }, p); }, p.follower ? `Você e ${p.username} agora são amigos.` : `Você está seguindo ${p.username}.`);
  const unfollow = (p: Person) => run(async () => { await call("/api/amigos?username=" + encodeURIComponent(p.username), "DELETE"); patch(p.username, { following: false }); }, `Você deixou de seguir ${p.username}.`);
  const drop = (p: Person) => run(async () => { await call("/api/amigos?seguidor=" + encodeURIComponent(p.username), "DELETE"); patch(p.username, { follower: false }); }, `${p.username} não segue mais você.`);
  const invite = async (p: Person, t: Table) => {
    setError(""); setNote("");
    try {
      const r = await call<{ invited: { name: string; status: string }[] }>("/api/invites", "POST", { campaignId: t.id, username: p.username });
      const inside = r.invited.find((i) => i.name === p.username)?.status === "aceitou";
      setCalling(""); setNote(inside ? `${p.username} já está na mesa “${t.name}”.` : `Convite para “${t.name}” enviado a ${p.username}. Aparece no sino da pessoa.`);
    } catch (e) { setError((e as Error).message); }
  };

  const card = (p: Person) => {
    const friend = p.following && p.follower;
    return (
      <article key={p.username} className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4 shadow-gold">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="ph flex h-12 w-12 flex-none items-center justify-center rounded-full text-lg text-accent" style={{ border: "2px solid var(--color-accent)", ...(p.avatar ? { background: `url(${p.avatar}) center/cover no-repeat` } : {}) }}>{p.avatar ? "" : p.username.slice(0, 1).toUpperCase()}</span>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-lg font-bold text-title">{p.username}</span>
            <span className="flex items-center gap-1.5 text-[13px] text-muted">
              {friend && <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: "50%", background: p.online ? "#7FB069" : "transparent", border: p.online ? 0 : "1px solid var(--color-off)", boxSizing: "border-box" }} />}
              {friend ? (p.playing ? "Amigo(a) · em uma mesa agora" : p.online ? "Amigo(a) · online" : "Amigo(a) · offline") : p.following ? "Você segue" : p.follower ? "Segue você" : "Sem ligação"}
            </span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {!p.following && <button type="button" className="btn btn-gold btn-sm" onClick={() => follow(p)}>{p.follower ? "Seguir de volta" : "Seguir"}</button>}
          <button type="button" className="btn btn-dash btn-sm" aria-expanded={calling === p.username} onClick={() => setCalling(calling === p.username ? "" : p.username)}>Chamar para jogar</button>
          {p.following && <button type="button" className="btn btn-ghost btn-sm" onClick={() => unfollow(p)}>Deixar de seguir</button>}
          {p.follower && tab === "seguidores" && <button type="button" className="btn btn-ghost btn-sm" onClick={() => drop(p)}>Remover seguidor</button>}
        </div>
        {calling === p.username && (
          <div className="flex flex-col gap-1.5 rounded-xl border border-line p-2.5" style={{ background: "var(--color-bg)" }}>
            {tables.length === 0
              ? <p className="m-0 text-sm text-muted">Você ainda não mestra nenhuma mesa. <Link href="/campanhas/nova" className="text-accent">Criar campanha</Link></p>
              : <><span className="text-xs uppercase text-muted" style={{ letterSpacing: "0.06em" }}>Chamar para qual mesa?</span>
                {tables.map((t) => <button key={t.id} type="button" className="rollbtn cursor-pointer rounded-md px-3 text-left text-[15px] text-text" style={{ minHeight: 40, border: "1px solid transparent", background: "transparent", fontFamily: '"Girassol", serif' }} onClick={() => invite(p, t)}>{t.name}</button>)}</>}
          </div>
        )}
      </article>
    );
  };
  const list = groups[tab];

  return (
    <main className="mx-auto flex w-full max-w-[1360px] flex-col gap-6 px-[clamp(16px,3vw,40px)] pb-16 pt-8">
      <div>
        <p className="sig m-0 mb-1.5 text-[22px] text-accent" aria-hidden="true">amigos</p>
        <h1 className="m-0 mb-1.5 text-[40px] text-title">Amigos</h1>
        <p className="hint text-base">Siga outros jogadores e chame para as suas mesas. Quando os dois se seguem, vocês são amigos.</p>
      </div>
      <div className="flex flex-col gap-3">
        <input className="f" style={{ maxWidth: 420 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Procurar pessoas pelo nome de usuário…" aria-label="Procurar pessoas" autoComplete="off" />
        {found && (found.length
          ? <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 300px), 1fr))" }}>{found.map(card)}</div>
          : <p className="m-0 text-sm text-muted">Ninguém com esse nome de usuário.</p>)}
      </div>
      {note && <p role="status" className="m-0 text-sm" style={{ color: "#7FB069" }}>{note}</p>}
      {error && <p role="alert" className="m-0 text-sm" style={{ color: "#E06A4E" }}>{error}</p>}

      <div role="tablist" aria-label="Minhas ligações" className="flex flex-wrap gap-2 border-t border-line pt-5">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); setCalling(""); }} className="btn" style={tab === id ? { background: "var(--color-gold)", color: "#0D0D0B", border: 0 } : { background: "transparent", color: "var(--color-text)", border: "1px solid var(--color-line)" }}>
            {label} <span style={{ opacity: 0.7, fontWeight: 400 }}>{groups[id].length}</span>
          </button>
        ))}
      </div>
      {list.length
        ? <div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 300px), 1fr))" }}>{list.map(card)}</div>
        : <div className="card text-muted">{TABS.find((t) => t[0] === tab)![2]}</div>}

      {open.length > 0 && (
        <section className="flex flex-col gap-3 border-t border-line pt-5">
          <h2 className="m-0 text-[22px] text-title">Mesas abertas de quem você segue</h2>
          <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 300px), 1fr))" }}>
            {open.map((t) => (
              <Link key={t.id} href={"/convite/" + t.code} className="flex flex-col gap-1 rounded-2xl border border-line bg-card p-4 shadow-gold hover:border-accent" style={{ color: "var(--color-text)" }}>
                <span className="text-lg font-bold text-title">{t.name}</span>
                <span className="text-sm text-muted">Mestre: {t.master} · ver convite</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
