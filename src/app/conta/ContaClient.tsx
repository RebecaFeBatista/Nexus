"use client";
import { useState } from "react";
import { setDiceAnim, useDiceAnim } from "@/components/Die3D";
import { useRouter } from "next/navigation";
import { call, upload } from "@/lib/client";
import { ask } from "@/components/Confirm";

type Me = { id: number; username: string; avatar: string | null };

export function ContaClient({ user, counts }: { user: Me; counts: { camps: number; sheets: number; vault: number } }) {
  const router = useRouter();
  const [me, setMe] = useState(user);
  const [name, setName] = useState(user.username);
  const [pass, setPass] = useState({ current: "", next: "", again: "" });
  const [del, setDel] = useState("");
  const [busy, setBusy] = useState("");
  const diceAnim = useDiceAnim();
  const [msg, setMsg] = useState<{ where: string; ok: boolean; text: string } | null>(null);

  /** Roda uma ação da conta mostrando o resultado no bloco em que ela foi disparada. */
  const run = async (where: string, ok: string, fn: () => Promise<void>) => {
    setBusy(where); setMsg(null);
    try { await fn(); if (ok) setMsg({ where, ok: true, text: ok }); } catch (e) { setMsg({ where, ok: false, text: (e as Error).message }); }
    setBusy("");
  };
  const put = async (patch: Record<string, unknown>) => { const out = await call<Me>("/api/account", "PUT", patch); setMe(out); router.refresh(); };
  const note = (where: string) => msg?.where === where && <p role={msg.ok ? "status" : "alert"} className="m-0 text-sm" style={{ color: msg.ok ? "var(--color-accent)" : "var(--color-err)" }}>{msg.text}</p>;
  const photo = (f?: File) => f && run("foto", "Foto de perfil atualizada.", async () => { if (!f.type.startsWith("image/")) throw new Error("Use uma imagem (JPG, PNG, WEBP ou GIF)."); await put({ avatar: (await upload(f)).url }); });
  const remove = async () => {
    const lost = [counts.camps && `${counts.camps} campanha(s) que você mestra`, counts.sheets && `${counts.sheets} ficha(s)`, counts.vault && `${counts.vault} registro(s) do acervo`].filter(Boolean).join(", ");
    if (!await ask({ title: "Apagar sua conta?", text: (lost ? "Você perde " + lost + ". As campanhas somem também para os jogadores. " : "") + "Não dá para desfazer.", ok: "Apagar conta", danger: true })) return;
    await run("apagar", "", async () => { await call("/api/account", "DELETE", { password: del }); router.push("/login"); router.refresh(); });
  };

  return (
    <main className="mx-auto flex max-w-[760px] flex-col gap-5 px-5 pb-16 pt-9 md:px-10">
      <div><p className="sig mb-1.5 mt-0 text-xl text-accent" aria-hidden="true">conta</p><h1 className="m-0 text-[40px] text-title">Minha conta</h1></div>

      <section className="card flex flex-wrap items-center gap-5" aria-labelledby="c-foto">
        <span className="ph flex h-24 w-24 flex-none items-center justify-center rounded-full border-2 border-accent text-3xl text-accent" style={me.avatar ? { background: `url(${me.avatar}) center/cover no-repeat` } : undefined}>{me.avatar ? "" : me.username.slice(0, 1).toUpperCase()}</span>
        <div className="flex min-w-[220px] flex-1 flex-col gap-2.5">
          <h2 id="c-foto" className="h2 !mb-0">Foto de perfil</h2>
          <div className="flex flex-wrap gap-2">
            <label className="btn btn-dash btn-sm flex cursor-pointer items-center" style={{ opacity: busy === "foto" ? 0.6 : 1 }}>{busy === "foto" ? "Enviando…" : me.avatar ? "Trocar foto" : "Enviar foto"}
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="sr-only" disabled={!!busy} onChange={(e) => { void photo(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            {me.avatar && <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => run("foto", "Foto removida.", () => put({ avatar: null }))}>Tirar foto</button>}
          </div>
          <p className="hint">JPG, PNG, WEBP ou GIF · até 4 MB. Aparece no menu do topo.</p>
          {note("foto")}
        </div>
      </section>

      <form className="card flex flex-col gap-3" aria-labelledby="c-nome" onSubmit={(e) => { e.preventDefault(); void run("nome", "Nome de usuário alterado.", () => put({ username: name })); }}>
        <h2 id="c-nome" className="h2 !mb-0">Nome de usuário</h2>
        <label className="lb">Usuário<input className="f" value={name} onChange={(e) => setName(e.target.value)} maxLength={24} autoComplete="username" /></label>
        <p className="hint">3 a 24 caracteres: letras, números, _ . - · É com ele que você entra e que o mestre te convida.</p>
        {note("nome")}
        <button className="btn btn-gold self-start" disabled={!!busy || name.trim() === me.username || name.trim().length < 3}>Salvar nome</button>
      </form>

      <form className="card flex flex-col gap-3" aria-labelledby="c-senha" onSubmit={(e) => { e.preventDefault(); void run("senha", "Senha alterada.", async () => { if (pass.next !== pass.again) throw new Error("A confirmação não bate com a senha nova."); await put({ password: pass.next, current: pass.current }); setPass({ current: "", next: "", again: "" }); }); }}>
        <h2 id="c-senha" className="h2 !mb-0">Senha</h2>
        <label className="lb">Senha atual<input className="f" type="password" value={pass.current} onChange={(e) => setPass({ ...pass, current: e.target.value })} autoComplete="current-password" /></label>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="lb">Senha nova<input className="f" type="password" value={pass.next} onChange={(e) => setPass({ ...pass, next: e.target.value })} autoComplete="new-password" /></label>
          <label className="lb">Repita a senha nova<input className="f" type="password" value={pass.again} onChange={(e) => setPass({ ...pass, again: e.target.value })} autoComplete="new-password" /></label>
        </div>
        {note("senha")}
        <button className="btn btn-gold self-start" disabled={!!busy || !pass.current || pass.next.length < 6 || !pass.again}>Trocar senha</button>
      </form>

      <section className="card flex flex-col gap-3" aria-labelledby="c-pref">
        <h2 id="c-pref" className="h2 !mb-0">Preferências</h2>
        <label className="flex cursor-pointer items-center gap-3 text-sm">
          <input type="checkbox" checked={diceAnim} onChange={(e) => setDiceAnim(e.target.checked)} className="h-5 w-5" style={{ accentColor: "var(--color-gold)" }} />
          <span>Animação dos dados 3D nas rolagens<span className="block text-muted">Desligada, o resultado aparece direto. Vale só para este aparelho.</span></span>
        </label>
      </section>

      <section className="card flex flex-col gap-3" style={{ borderColor: "var(--color-err)" }} aria-labelledby="c-apagar">
        <h2 id="c-apagar" className="h2 !mb-0" style={{ color: "var(--color-err)" }}>Apagar conta</h2>
        <p className="hint">Apaga para sempre sua conta, as campanhas que você mestra (para todos os jogadores), suas fichas, seu acervo e seus arquivos.</p>
        <label className="lb">Digite sua senha para confirmar<input className="f" type="password" value={del} onChange={(e) => setDel(e.target.value)} autoComplete="current-password" /></label>
        {note("apagar")}
        <button type="button" className="btn btn-ghost self-start !border-err !text-err" disabled={!!busy || !del} onClick={() => void remove()}>Apagar minha conta</button>
      </section>
    </main>
  );
}
