"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { call } from "@/lib/client";

export function Header({ username }: { username: string }) {
  const path = usePathname();
  const router = useRouter();
  const nav = (href: string, label: string) => {
    const on = href === "/" ? path === "/" : path.startsWith(href);
    return (
      <Link href={href} aria-current={on ? "page" : undefined} className={"rounded-lg px-3.5 py-2.5 font-medium " + (on ? "bg-gold !text-bg" : "text-text")}>
        {label}
      </Link>
    );
  };
  const logout = async () => { await call("/api/auth/logout", "POST"); router.push("/login"); router.refresh(); };
  return (
    <header className="flex flex-wrap items-center gap-x-8 gap-y-3 border-b border-line bg-card px-5 py-3.5 md:px-10">
      <Link href="/" className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gold">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#0D0D0B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 2l9 5v10l-9 5-9-5V7z" /><path d="M12 22V12M3 7l9 5 9-5" /></svg>
        </span>
        <span className="text-xl font-bold tracking-[0.08em]">NEXUS</span>
      </Link>
      <nav className="flex flex-1 flex-wrap gap-1">
        {nav("/", "Home")}
        {nav("/ameacas", "Ameaças")}
        <span className="cursor-default rounded-lg px-3.5 py-2.5 text-off" title="Fora do MVP">Comunidade · em breve</span>
      </nav>
      <div className="flex items-center gap-3">
        <span className="font-medium">{username}</span>
        <span className="ph h-9 w-9 rounded-full border-2 border-accent" aria-hidden="true" />
        <button onClick={logout} className="btn btn-ghost btn-sm">Sair</button>
      </div>
    </header>
  );
}
