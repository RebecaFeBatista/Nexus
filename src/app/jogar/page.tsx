import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listCampaigns } from "@/lib/join";
import { Header } from "@/components/Header";

export const dynamic = "force-dynamic";

const FMT: Record<string, string> = { serie: "Série", missao: "Missão", avulso: "Episódio avulso" };

export default async function Jogar() {
  const user = await requireUser("/jogar");
  const games = await listCampaigns(user.id);
  return (
    <>
      <Header username={user.username} avatar={user.avatar} />
      <main className="mx-auto max-w-[1360px] px-5 pb-16 pt-9 md:px-10">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-2xl">
            <p className="sig mb-1.5 mt-0 text-[22px] text-accent" aria-hidden="true">sua próxima sessão</p>
            <h1 className="m-0 text-4xl text-title">{games.length ? "Jogar" : "Vamos jogar?"}</h1>
            <p className="mb-0 mt-2 text-base text-muted">
              {games.length ? "Retome uma das suas mesas ou encontre uma nova." : "Crie uma mesa, encontre uma sala pública ou entre com um código de convite."}
            </p>
          </div>
          {games.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <Link href="/campanhas/nova" className="btn btn-gold">Criar mesa</Link>
              <Link href="/comunidade" className="btn btn-line">Buscar salas públicas</Link>
              <Link href="/?entrar=1" className="btn btn-ghost">Entrar com código</Link>
            </div>
          )}
        </div>

        {games.length ? (
          <section aria-labelledby="recent-games-title">
            <h2 id="recent-games-title" className="h2">Suas salas recentes</h2>
            <div className="grid gap-5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 280px), 1fr))" }}>
              {games.map((game) => (
                <article key={game.id} className="flex flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-gold hover:border-accent">
                  <Link href={"/mesa/" + game.id} className="flex flex-1 flex-col">
                    <div className="ph flex h-36 items-start justify-between p-3" style={game.cover ? { background: `url(/api/files/${game.cover}) center/cover` } : undefined}>
                      <span className="rounded-full border border-line bg-bg px-2.5 py-1 text-xs font-semibold">{game.role}</span>
                      <span className="rounded-full bg-gold px-2.5 py-1 text-xs font-semibold text-bg">{game.players} {game.players === 1 ? "jogador" : "jogadores"}</span>
                    </div>
                    <div className="flex flex-1 flex-col gap-2 p-4">
                      <h3 className="m-0 text-xl font-bold text-title">{game.name}</h3>
                      <p className="m-0 text-sm text-muted">{FMT[game.format] || "Série"}</p>
                      <p className="m-0 text-sm">Próxima sessão: {game.firstDate ? game.firstDate.split("-").reverse().join("/") + (game.firstTime ? " às " + game.firstTime : "") : "sem data marcada"}</p>
                    </div>
                  </Link>
                  <Link href={"/mesa/" + game.id} className="btn btn-ghost m-3 mt-0">Entrar na mesa</Link>
                </article>
              ))}
            </div>
          </section>
        ) : (
          <section className="card flex flex-col items-center gap-3 py-10 text-center">
            <h2 className="m-0 text-2xl text-title">Você ainda não participa de nenhuma mesa</h2>
            <p className="m-0 max-w-xl text-muted">Quando criar ou entrar em uma sala, ela aparecerá aqui para você voltar a jogar com facilidade.</p>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              <Link href="/campanhas/nova" className="btn btn-gold">Criar minha primeira mesa</Link>
              <Link href="/comunidade" className="btn btn-line">Buscar salas públicas</Link>
              <Link href="/?entrar=1" className="btn btn-ghost">Tenho um código de convite</Link>
            </div>
          </section>
        )}
      </main>
    </>
  );
}
