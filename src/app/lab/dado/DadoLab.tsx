"use client";
import { useState } from "react";
import { Die } from "@/components/Die3D";

const TYPES = [4, 6, 8, 10, 12, 20, 100];
const rand = (n: number) => (crypto.getRandomValues(new Uint32Array(1))[0] % n) + 1;

function Roller({ faces, onResult }: { faces: number; onResult: (n: number) => void }) {
  const [st, setSt] = useState({ value: faces, roll: 0, busy: false });
  const go = () => { if (!st.busy) setSt((s) => ({ value: rand(faces), roll: s.roll + 1, busy: true })); };
  return (
    <section className="card flex flex-col items-center gap-3">
      <h2 className="h2 !mb-0 self-start">d{faces}</h2>
      <button type="button" onClick={go} aria-label={"Rolar d" + faces} className="cursor-pointer border-0 bg-transparent p-2">
        <Die faces={faces} value={st.value} roll={st.roll} size={132} onDone={() => { if (st.roll) { setSt((s) => ({ ...s, busy: false })); onResult(st.value); } }} />
      </button>
      <div className="flex items-center gap-3">
        <button type="button" className="btn btn-gold btn-sm" onClick={go} disabled={st.busy}>Rolar</button>
        <span aria-live="polite" className="min-w-16 text-sm text-muted">{!st.roll ? "pronto" : st.busy ? "rolando…" : <>saiu <strong className="text-lg text-title">{st.value}</strong></>}</span>
      </div>
    </section>
  );
}

export function DadoLab() {
  const [hist, setHist] = useState<string[]>([]);
  return (
    <main className="mx-auto flex max-w-[1100px] flex-col gap-5 px-5 pb-16 pt-9 md:px-10">
      <div><p className="sig mb-1.5 mt-0 text-xl text-accent" aria-hidden="true">dado</p><h1 className="m-0 text-[40px] text-title">Teste dos dados 3D</h1></div>
      <p className="m-0 text-sm text-muted">Dados em 3D feitos só com CSS. Clique no dado ou no botão. Troque o tema no menu do topo para ver como ficam em cada um.</p>
      <div className="grid gap-5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}>
        {TYPES.map((f) => <Roller key={f} faces={f} onResult={(n) => setHist((h) => [`d${f}: ${n}`, ...h].slice(0, 20))} />)}
      </div>
      <p className="m-0 text-center text-sm text-muted">{hist.length ? "Últimas rolagens: " + hist.join(" · ") : "Nenhuma rolagem ainda."}</p>
    </main>
  );
}
