"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ask } from "@/components/Confirm";
import { GlideSelect } from "@/components/GlideSelect";
import { Icon, I } from "@/components/Icons";
import PulseHeart from "@/components/PulseHeart";
import type { PostCard, Sources } from "@/lib/posts";
import { useRouter } from "next/navigation";
import { call } from "@/lib/client";

type T = { id: number; name: string; code: string; master: string; players: number; max: number; format: string; cover: number | null; tags: string[]; synopsis: string; rating: string; nex: number; inside: boolean };
const FMT: Record<string, string> = { serie: "Série", missao: "Missão", avulso: "Episódio avulso" };

const TABS = [["mesas", "Mesas"], ["aventura", "Aventuras"], ["ficha", "Fichas"], ["mapa", "Mapas"], ["outros", "NPCs, ameaças e mais"]] as const;
type Tab = (typeof TABS)[number][0] | "favoritos";
const KIND: Record<string, string> = { aventura: "Aventura", ficha: "Ficha", mapa: "Mapa", npc: "NPC", ameaca: "Ameaça", item: "Item", pista: "Pista" };
const inTab = (p: PostCard, t: Exclude<Tab, "favoritos">) => (t === "outros" ? !["aventura", "ficha", "mapa"].includes(p.kind) : p.kind === t);
const norm = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Mesas públicas e o que a comunidade publicou (aventuras, fichas, mapas e outros registros do acervo). */
export function Comunidade({ tables, posts: initial, initialFavorites = [], favoritesOnly = false }: { tables: T[]; posts: PostCard[]; initialFavorites?: PostCard[]; favoritesOnly?: boolean }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(favoritesOnly ? "favoritos" : "mesas");
  const [posts, setPosts] = useState(initial);
  const [favorites, setFavorites] = useState(initialFavorites);
  const [q, setQ] = useState("");
  const [note, setNote] = useState("");
  const [favoriteBusy, setFavoriteBusy] = useState<number | null>(null);
  // formulário de publicar
  const [src, setSrc] = useState<Sources | null>(null);
  const [form, setForm] = useState<{ kind: "aventura" | "ficha" | "acervo"; source: string; desc: string } | null>(null);
  const shown = useMemo(() => {
    const source = tab === "favoritos" ? favorites : posts.filter((p) => tab !== "mesas" && inTab(p, tab));
    return source.filter((p) => !q.trim() || norm(p.name + " " + p.desc + " " + p.author + " " + p.meta).includes(norm(q.trim())));
  }, [posts, favorites, tab, q]);
  const openForm = async () => {
    setError(""); setNote("");
    try { setSrc(await call<Sources>("/api/comunidade?fontes=1")); setForm({ kind: tab === "ficha" ? "ficha" : tab === "aventura" ? "aventura" : "acervo", source: "", desc: "" }); } catch (e) { setError((e as Error).message); }
  };
  const options = !src || !form ? [] : form.kind === "ficha" ? src.sheets.map((s) => ({ value: String(s.id), label: s.name }))
    : form.kind === "aventura" ? src.camps.map((c) => ({ value: String(c.id), label: `${c.name} (${c.n} do acervo)` }))
    : src.vault.map((v) => ({ value: String(v.id), label: `${KIND[v.kind] || v.kind}: ${v.name}` }));
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form?.source) { setError("Escolha o que publicar."); return; }
    setBusy(-1); setError("");
    try {
      const p = await call<PostCard>("/api/comunidade", "POST", { kind: form.kind === "acervo" ? "acervo" : form.kind, source: Number(form.source), desc: form.desc });
      setPosts((l) => [p, ...l]); setForm(null); setNote(`“${p.name}” foi publicado.`);
      setTab(p.kind === "aventura" || p.kind === "ficha" || p.kind === "mapa" ? p.kind : "outros");
    } catch (err) { setError((err as Error).message); }
    setBusy(0);
  };
  const copy = async (p: PostCard) => {
    setBusy(p.id); setError(""); setNote("");
    try {
      const r = await call<{ href: string; note: string }>("/api/comunidade", "PUT", { id: p.id });
      if (p.kind === "ficha") { router.push(r.href); return; }
      setPosts((l) => l.map((x) => (x.id === p.id ? { ...x, copies: x.copies + 1 } : x))); setNote(`${p.name}: ${r.note}`);
    } catch (err) { setError((err as Error).message); }
    setBusy(0);
  };
  const toggleFavorite = async (p: PostCard, nextFavorite: boolean) => {
    setFavoriteBusy(p.id); setError("");
    const saved = { ...p, favorite: nextFavorite };
    setPosts((list) => list.map((item) => item.id === p.id ? saved : item));
    setFavorites((list) => nextFavorite
      ? [saved, ...list.filter((item) => item.id !== p.id)]
      : list.filter((item) => item.id !== p.id));
    try {
      if (!nextFavorite) {
        await call("/api/favoritos?id=" + p.id, "DELETE");
      } else {
        await call("/api/favoritos", "POST", { id: p.id });
      }
    } catch (err) {
      setPosts((list) => list.map((item) => item.id === p.id ? { ...item, favorite: p.favorite } : item));
      setFavorites((list) => p.favorite
        ? [{ ...p, favorite: true }, ...list.filter((item) => item.id !== p.id)]
        : list.filter((item) => item.id !== p.id));
      setError((err as Error).message);
    }
    finally { setFavoriteBusy(null); }
  };
  const remove = async (p: PostCard) => {
    if (!(await ask({ title: "Apagar publicação", text: `“${p.name}” sai da Comunidade. Quem já copiou continua com a cópia.`, ok: "Apagar", danger: true }))) return;
    try { await call("/api/comunidade?id=" + p.id, "DELETE"); setPosts((l) => l.filter((x) => x.id !== p.id)); setFavorites((l) => l.filter((x) => x.id !== p.id)); } catch (err) { setError((err as Error).message); }
  };
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(0);
  const join = async (t: T) => {
    setBusy(t.id); setError("");
    try { const { id } = await call<{ id: number }>("/api/campaigns/join", "POST", { code: t.code }); router.push("/mesa/" + id); }
    catch (e) { setError((e as Error).message); setBusy(0); }
  };
  return (
    <main style={{ maxWidth: 1360, margin: "0 auto", padding: "32px clamp(16px, 3vw, 40px) 64px" }}>
      <p className="sig" aria-hidden="true" style={{ margin: "0 0 6px", fontSize: 22, color: "var(--color-accent)" }}>comunidade</p>
      <h1 style={{ margin: 0, fontSize: 40, color: "var(--color-title)" }}>{favoritesOnly ? "Favoritos" : "Comunidade"}</h1>
      <p style={{ margin: "6px 0 20px", color: "var(--color-muted)", fontSize: 16 }}>
        {favoritesOnly ? "Publicações que você salvou para encontrar depois." : "Mesas procurando jogadores e material feito por outros mestres e jogadores: aventuras, fichas, mapas, NPCs e ameaças para copiar."}
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 20 }}>
        {favoritesOnly ? (
          <Link href="/comunidade" className="btn btn-line">Explorar Comunidade</Link>
        ) : (
          <>
            <div role="tablist" aria-label="Comunidade" style={{ display: "flex", flexWrap: "wrap", gap: 8, flex: 1 }}>
              {TABS.map(([id, label]) => { const n = id === "mesas" ? tables.length : posts.filter((p) => inTab(p, id)).length; return (
                <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => { setTab(id); setQ(""); }} className="btn" style={tab === id ? { background: "var(--color-gold)", color: "#0D0D0B", border: 0 } : { background: "transparent", color: "var(--color-text)", border: "1px solid var(--color-line)" }}>{label} <span style={{ opacity: 0.7, fontWeight: 400 }}>{n}</span></button>
              ); })}
            </div>
            <Link href="/favoritos" className="btn btn-line"><Icon d={I.heart} fill size={16} /> Favoritos</Link>
            <button type="button" className="btn btn-gold" onClick={openForm}>+ Publicar</button>
          </>
        )}
      </div>
      {note && <p role="status" style={{ color: "#7FB069" }}>{note}</p>}
      {error && <p role="alert" style={{ color: "#E06A4E" }}>{error}</p>}
      {!favoritesOnly && form && src && (
        <form onSubmit={send} className="card" style={{ display: "flex", flexDirection: "column", gap: 14, marginBottom: 24 }}>
          <h2 style={{ margin: 0, fontSize: 20, color: "var(--color-title)" }}>Publicar na Comunidade</h2>
          <div role="radiogroup" aria-label="O que publicar" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {([["aventura", "Aventura", "O acervo ligado a uma campanha sua"], ["ficha", "Ficha", "Uma das suas fichas"], ["acervo", "Do acervo", "Um mapa, NPC, ameaça, item ou pista"]] as const).map(([id, label, sub]) => (
              <button key={id} type="button" role="radio" aria-checked={form.kind === id} onClick={() => setForm({ ...form, kind: id, source: "" })} style={{ flex: "1 1 200px", minHeight: 64, padding: "8px 14px", borderRadius: 12, textAlign: "left", cursor: "pointer", fontFamily: '"Girassol", serif', color: "var(--color-text)", background: form.kind === id ? "var(--color-high)" : "var(--color-bg)", border: "1px solid " + (form.kind === id ? "var(--color-gold)" : "var(--color-line)") }}>
                <span style={{ display: "block", fontSize: 16, color: "var(--color-title)" }}>{label}</span><span style={{ fontSize: 13, color: "var(--color-muted)" }}>{sub}</span>
              </button>
            ))}
          </div>
          {options.length === 0
            ? <p style={{ margin: 0, color: "var(--color-muted)", fontSize: 14 }}>{form.kind === "ficha" ? "Você ainda não tem fichas." : form.kind === "aventura" ? "Você ainda não mestra nenhuma campanha." : "Seu acervo ainda não tem mapas, NPCs, ameaças, itens ou pistas."}</p>
            : <div className="lb"><span>{form.kind === "ficha" ? "Qual ficha" : form.kind === "aventura" ? "Qual campanha" : "Qual registro"}</span><GlideSelect label="O que publicar" placeholder="Escolha…" options={options} value={form.source} onChange={(v) => setForm({ ...form, source: v })} /></div>}
          {form.kind === "aventura" && <p className="hint" style={{ margin: 0 }}>Vai junto tudo do seu acervo que está marcado nessa campanha (mapas, NPCs, ameaças, itens e pistas), mais o nome e a sinopse dela. Músicas e sons não entram.</p>}
          <label className="lb">Descrição (opcional)<textarea className="f" maxLength={600} value={form.desc} onChange={(e) => setForm({ ...form, desc: e.target.value })} placeholder="Do que se trata, para quantos jogadores, dicas de uso…" style={{ minHeight: 80, padding: 12, resize: "vertical" }} /></label>
          <p className="hint" style={{ margin: 0 }}>Fica visível para todo mundo com conta no Nexus, com o seu nome de usuário. Publique só o que é seu ou que você pode compartilhar. É uma cópia de agora: editar o original depois não muda a publicação.</p>
          <div style={{ display: "flex", gap: 10 }}>
            <button type="submit" className="btn btn-gold" disabled={busy === -1 || !form.source}>{busy === -1 ? "Publicando…" : "Publicar"}</button>
            <button type="button" className="btn btn-ghost" onClick={() => setForm(null)}>Cancelar</button>
          </div>
        </form>
      )}
      {tab !== "mesas" && (
        <>
          <input className="f" style={{ maxWidth: 360, marginBottom: 18 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome, autor…" aria-label="Buscar publicações" />
          {shown.length === 0 && <div style={{ padding: 32, borderRadius: 16, border: "1px dashed var(--color-accent)", textAlign: "center", color: "var(--color-muted)" }}>{q.trim() ? "Nada com essa busca." : tab === "favoritos" ? "Você ainda não salvou nenhum favorito. Toque no coração de uma publicação para guardá-la aqui." : "Ninguém publicou aqui ainda. Seja o primeiro em “+ Publicar”."}</div>}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 280px), 1fr))", gap: 20 }}>
            {shown.map((p) => (
              <article key={p.id} style={{ position: "relative", background: "var(--color-card)", border: "1px solid var(--color-line)", borderRadius: 16, overflow: "hidden", boxShadow: "4px 5px 7px -4px var(--shadow-c)", display: "flex", flexDirection: "column" }}>
                {(p.kind === "aventura" || p.kind === "mapa") && <div className="ph" style={{ height: 150, ...(p.img ? { background: `#050505 url(${p.img}) center/cover` } : {}) }} />}
                <div style={{ padding: 16, paddingTop: p.kind === "aventura" || p.kind === "mapa" ? 16 : 54, display: "flex", flexDirection: "column", gap: 6, flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    {p.kind !== "aventura" && p.kind !== "mapa" && <span className="ph" style={{ width: 56, height: 56, flex: "none", borderRadius: 10, ...(p.img ? { background: `var(--color-bg) url(${p.img}) top center/cover` } : {}) }} />}
                    <div style={{ minWidth: 0 }}>
                      <span style={{ display: "block", fontSize: 18, fontWeight: 700, color: "var(--color-title)", overflowWrap: "anywhere" }}>{p.name}</span>
                      <span style={{ fontSize: 13, color: "var(--color-muted)" }}>{KIND[p.kind]} · por {p.author}</span>
                    </div>
                  </div>
                  {p.meta && <span style={{ fontSize: 13, color: "var(--color-muted)" }}>{p.meta}</span>}
                  {p.desc && <p style={{ margin: 0, fontSize: 14, display: "-webkit-box", WebkitLineClamp: 4, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{p.desc}</p>}
                  <div style={{ flex: 1 }} />
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8 }}>
                    <span style={{ flex: 1, fontSize: 13, color: "var(--color-muted)" }}>{p.copies} {p.copies === 1 ? "cópia" : "cópias"}</span>
                    {p.mine && <button type="button" className="btn btn-ghost btn-sm" onClick={() => remove(p)}>Apagar</button>}
                    <button type="button" className="btn btn-gold btn-sm" disabled={busy === p.id} onClick={() => copy(p)}>{busy === p.id ? "Copiando…" : p.kind === "ficha" ? "Usar ficha" : "Copiar para o acervo"}</button>
                  </div>
                </div>
                <PulseHeart
                  className="absolute right-3 top-3 z-10"
                  liked={p.favorite}
                  onChange={(liked) => { void toggleFavorite(p, liked); }}
                  disabled={favoriteBusy === p.id}
                  showCount={false}
                  size={20}
                  label={p.favorite ? "Remover dos favoritos" : "Adicionar aos favoritos"}
                  likedColor="var(--color-err)"
                  idleColor="var(--color-muted)"
                  pillColor="var(--color-bg)"
                />
              </article>
            ))}
          </div>
        </>
      )}
      {tab === "mesas" && tables.length === 0 && (
        <div style={{ padding: 32, borderRadius: 16, border: "1px dashed var(--color-accent)", textAlign: "center", color: "var(--color-muted)" }}>
          <p style={{ margin: "0 0 14px" }}>Nenhuma mesa pública por enquanto.</p>
          <Link href="/campanhas/nova" className="btn btn-gold" style={{ display: "inline-flex", alignItems: "center" }}>Criar mesa</Link>
        </div>
      )}
      <div style={{ display: tab === "mesas" ? "grid" : "none", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 20 }}>
        {tables.map((t) => (
          <article key={t.id} style={{ background: "var(--color-card)", border: "1px solid var(--color-line)", borderRadius: 16, overflow: "hidden", boxShadow: "4px 5px 7px -4px var(--shadow-c)", display: "flex", flexDirection: "column" }}>
            <div className="ph" style={{ height: 150, display: "flex", alignItems: "flex-start", justifyContent: "flex-end", padding: 12, ...(t.cover ? { background: `url(/api/files/${t.cover}) center/cover` } : {}) }}>
              <span style={{ fontSize: 12, padding: "4px 10px", borderRadius: 99, background: "var(--color-bg)", border: "1px solid var(--color-line)" }}>{t.rating}</span>
            </div>
            <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 6, flex: 1 }}>
              <span style={{ fontSize: 18, fontWeight: 700, color: "var(--color-title)" }}>{t.name}</span>
              <span style={{ fontSize: 14, color: "var(--color-muted)" }}>{FMT[t.format] || "Série"} · NEX {t.nex}% · Mestre: {t.master}</span>
              {t.synopsis && <p style={{ margin: 0, fontSize: 14, color: "var(--color-muted)", display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{t.synopsis}</p>}
              {t.tags.length > 0 && <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>{t.tags.slice(0, 4).map((g) => <span key={g} style={{ fontSize: 12, padding: "3px 9px", borderRadius: 99, border: "1px solid var(--color-line)", color: "var(--color-muted)" }}>{g}</span>)}</div>}
              <div style={{ flex: 1 }} />
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8 }}>
                <span style={{ flex: 1, fontSize: 14, color: "var(--color-muted)" }}>{t.players} de {t.max} jogadores</span>
                {t.inside ? <Link href={"/mesa/" + t.id} className="btn btn-line btn-sm" style={{ display: "inline-flex", alignItems: "center" }}>Abrir mesa</Link>
                  : <button type="button" className="btn btn-gold btn-sm" disabled={busy === t.id || t.players >= t.max} onClick={() => join(t)}>{t.players >= t.max ? "Mesa cheia" : "Entrar"}</button>}
              </div>
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}
