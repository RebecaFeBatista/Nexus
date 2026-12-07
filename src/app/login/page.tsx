"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { call } from "@/lib/client";

function LoginForm() {
  const router = useRouter();
  const next = useSearchParams().get("next") || "/";
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError("");
    try {
      await call("/api/auth/" + mode, "POST", { username, password });
      router.push(next.startsWith("/") ? next : "/");
      router.refresh();
    } catch (err) { setError((err as Error).message); setBusy(false); }
  };

  return (
    <main className="flex min-h-screen items-center justify-center p-5">
      <div className="card w-full max-w-md">
        <p className="sig m-0 text-xl text-accent" aria-hidden="true">nexus</p>
        <h1 className="m-0 text-4xl text-title">NEXUS</h1>
        <p className="mb-5 mt-1 text-sm text-muted">Ordem Paranormal RPG · fichas, campanhas e sessões em tempo real.</p>
        <div role="tablist" className="mb-5 flex gap-2 rounded-xl bg-bg p-1.5">
          {([["login", "Entrar"], ["register", "Criar conta"]] as const).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={mode === id} onClick={() => { setMode(id); setError(""); }} className={"min-h-11 flex-1 cursor-pointer rounded-lg border-0 text-[15px] font-medium " + (mode === id ? "bg-gold text-bg" : "bg-transparent text-text")}>{label}</button>
          ))}
        </div>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <label className="lb">Usuário<input className="f" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required minLength={3} maxLength={24} /></label>
          <label className="lb">Senha<input className="f" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={6} /></label>
          {error && <p role="alert" className="m-0 text-sm text-err">{error}</p>}
          <button className="btn btn-gold" disabled={busy}>{busy ? "Aguarde…" : mode === "login" ? "Entrar" : "Criar conta e entrar"}</button>
        </form>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}
