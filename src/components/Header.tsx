"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { call } from "@/lib/client";
import { Icon, I, Logo } from "./Icons";
import { ThemePicker } from "./ThemePicker";

type Invite = { campaignId: number; name: string; master: string };
const NAV = [["/", "Home"], ["/jogar", "Jogar"], ["/comunidade", "Comunidade"], ["/ameacas", "Ameaças"], ["/acervo", "Acervo"], ["/prontas", "Prontas"]];

/** Cabeçalho do wireframe "Home": marca, navegação, sino (convites) e usuário. */
export function Header({ username, avatar = null }: { username: string; avatar?: string | null }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState<"" | "bell" | "user">("");
  const [invites, setInvites] = useState<Invite[]>([]);
  const [error, setError] = useState("");
  const [fresh, setFresh] = useState<{ username: string; following: boolean }[]>([]);
  const [online, setOnline] = useState(0);
  useEffect(() => {
    // também avisa o servidor que estou online; repete a cada minuto enquanto a página fica aberta
    const beat = () => call<{ novos: { username: string; following: boolean }[]; online: number }>("/api/amigos?novos=1").then((r) => { setFresh(r.novos); setOnline(r.online); }).catch(() => {});
    call<Invite[]>("/api/invites").then(setInvites).catch(() => {});
    void beat();
    const t = setInterval(() => { if (!document.hidden) void beat(); }, 60_000);
    return () => clearInterval(t);
  }, [path]);
  const total = invites.length + fresh.length;
  const followBack = async (name: string) => { try { await call("/api/amigos", "POST", { username: name }); setFresh((l) => l.filter((x) => x.username !== name)); } catch (e) { setError((e as Error).message); } };
  const dismiss = async () => { setFresh([]); try { await call("/api/amigos", "PUT"); } catch { /* fica para a próxima */ } };
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(""); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);
  const logout = async () => { await call("/api/auth/logout", "POST"); router.push("/login"); router.refresh(); };
  const answer = async (inv: Invite, accept: boolean) => {
    setError("");
    try {
      const { id } = await call<{ id: number | null }>("/api/invites", "PUT", { campaignId: inv.campaignId, accept });
      setInvites((l) => l.filter((x) => x.campaignId !== inv.campaignId));
      if (id) { setOpen(""); router.push("/mesa/" + id); }
    } catch (e) { setError((e as Error).message); }
  };
  const menu: React.CSSProperties = { position: "absolute", right: 0, top: "calc(100% + 8px)", zIndex: 50, background: "var(--color-card)", border: "1px solid var(--color-line)", borderRadius: 12, boxShadow: "0 12px 32px rgba(0,0,0,.5), 4px 5px 7px -4px var(--shadow-c)", padding: 12, animation: "fadeIn 150ms ease" };
  return (
    <header className="site-header" style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "12px 32px", padding: "14px clamp(16px, 3vw, 40px)", borderBottom: "1px solid var(--color-line)", background: "var(--color-card)", position: "relative", zIndex: 20 }}>
      <Link href="/" style={{ display: "flex", alignItems: "center", gap: 10, color: "var(--color-text)" }}><Logo /></Link>
      <nav className="site-nav" style={{ display: "flex", gap: 4, flex: 1, flexWrap: "wrap" }}>
        {NAV.map(([href, label]) => {
          const on = href === "/" ? path === "/" : path.startsWith(href);
          return <Link key={href} href={href} aria-current={on ? "page" : undefined} style={{ padding: "10px 14px", borderRadius: 8, fontWeight: 500, ...(on ? { background: "var(--color-gold)", color: "#0D0D0B" } : { color: "var(--color-text)" }) }}>{label}</Link>;
        })}
      </nav>
      {open && <div onClick={() => setOpen("")} style={{ position: "fixed", inset: 0, zIndex: 40 }} />}
      <div style={{ position: "relative", zIndex: open === "bell" ? 50 : undefined }}>
        <button type="button" aria-label={total ? `Notificações: ${total}` : "Notificações"} aria-expanded={open === "bell"} onClick={() => setOpen(open === "bell" ? "" : "bell")}
          style={{ position: "relative", minWidth: 44, minHeight: 44, borderRadius: 8, border: "1px solid var(--color-line)", background: "var(--color-bg)", color: "var(--color-text)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Icon d={I.bell} />
          {total > 0 && <span aria-hidden="true" style={{ position: "absolute", top: -6, right: -6, minWidth: 20, height: 20, padding: "0 5px", boxSizing: "border-box", borderRadius: 99, background: "#E06A4E", color: "#0D0D0B", fontSize: 12, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>{total}</span>}
        </button>
        {open === "bell" && (
          <div role="dialog" aria-label="Notificações" style={{ ...menu, width: 320, maxWidth: "88vw", display: "flex", flexDirection: "column", gap: 10 }}>
            <span style={{ fontSize: 13, color: "var(--color-muted)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Notificações</span>
            {total === 0 && <p style={{ margin: 0, fontSize: 14, color: "var(--color-muted)" }}>Nada novo por aqui.</p>}
            {fresh.map((p) => (
              <div key={p.username} style={{ display: "flex", alignItems: "center", gap: 8, padding: 10, borderRadius: 10, background: "var(--color-bg)", border: "1px solid var(--color-line)" }}>
                <span style={{ flex: 1, fontSize: 14 }}><strong style={{ color: "var(--color-title)" }}>{p.username}</strong> começou a seguir você{p.following ? " · vocês são amigos" : ""}</span>
                {!p.following && <button type="button" className="btn btn-gold btn-sm" onClick={() => followBack(p.username)}>Seguir de volta</button>}
              </div>
            ))}
            {fresh.length > 0 && <div style={{ display: "flex", gap: 8 }}><Link href="/amigos" onClick={() => setOpen("")} className="btn btn-ghost btn-sm" style={{ display: "flex", alignItems: "center" }}>Ver amigos</Link><button type="button" className="btn btn-ghost btn-sm" onClick={dismiss}>Marcar como visto</button></div>}
            {invites.map((inv) => (
              <div key={inv.campaignId} style={{ display: "flex", flexDirection: "column", gap: 8, padding: 10, borderRadius: 10, background: "var(--color-bg)", border: "1px solid var(--color-line)" }}>
                <span style={{ fontSize: 14 }}><strong style={{ color: "var(--color-title)" }}>{inv.master}</strong> convidou você para <strong style={{ color: "var(--color-title)" }}>{inv.name}</strong></span>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" className="btn btn-gold btn-sm" style={{ flex: 1 }} onClick={() => answer(inv, true)}>Aceitar</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => answer(inv, false)}>Recusar</button>
                </div>
              </div>
            ))}
            {error && <p role="alert" style={{ margin: 0, fontSize: 13, color: "#E06A4E" }}>{error}</p>}
          </div>
        )}
      </div>
      <div style={{ position: "relative", zIndex: open === "user" ? 50 : undefined }}>
        <button type="button" aria-haspopup="menu" aria-expanded={open === "user"} onClick={() => setOpen(open === "user" ? "" : "user")} style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 44, background: "transparent", border: 0, color: "var(--color-text)", font: "inherit", cursor: "pointer", padding: 0 }}>
          <span className="user-name" style={{ fontWeight: 500 }}>{username}</span>
          <span aria-hidden="true" className="ph" style={{ width: 36, height: 36, borderRadius: "50%", border: "2px solid var(--color-accent)", boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, color: "var(--color-accent)", ...(avatar ? { background: `url(${avatar}) center/cover no-repeat` } : {}) }}>{avatar ? "" : username.slice(0, 1).toUpperCase()}</span>
        </button>
        {open === "user" && (
          <div role="menu" style={{ ...menu, minWidth: 200, padding: 6, display: "flex", flexDirection: "column" }}>
            <Link role="menuitem" href="/?aba=fichas" onClick={() => setOpen("")} style={{ padding: "10px 12px", borderRadius: 8, color: "var(--color-text)" }}>Minhas fichas</Link>
            <Link role="menuitem" href="/favoritos" onClick={() => setOpen("")} style={{ padding: "10px 12px", borderRadius: 8, color: "var(--color-text)" }}>Favoritos</Link>
            <Link role="menuitem" href="/tokens" onClick={() => setOpen("")} style={{ padding: "10px 12px", borderRadius: 8, color: "var(--color-text)" }}>Criar token</Link>
            <Link role="menuitem" href="/amigos" onClick={() => setOpen("")} style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 12px", borderRadius: 8, color: "var(--color-text)" }}>Amigos{online > 0 && <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: "#7FB069" }}><span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: "#7FB069" }} />{online} online</span>}</Link>
            <Link role="menuitem" href="/conta" onClick={() => setOpen("")} style={{ padding: "10px 12px", borderRadius: 8, color: "var(--color-text)" }}>Minha conta</Link>
            <ThemePicker />
            <button role="menuitem" type="button" onClick={logout} style={{ padding: "10px 12px", borderRadius: 8, background: "transparent", border: 0, color: "var(--color-text)", font: "inherit", textAlign: "left", cursor: "pointer" }}>Sair</button>
          </div>
        )}
      </div>
    </header>
  );
}
