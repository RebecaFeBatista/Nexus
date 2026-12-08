"use client";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { RollResult } from "@/lib/rules";

// Dados poliédricos em 3D feitos só com CSS: cada face é um SVG posicionado com matrix3d (sem WebGL).
// O espaço é o do CSS: x para a direita, y para baixo, z para quem olha.
type V = [number, number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V): V => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mean = (ps: V[]): V => [0, 1, 2].map((i) => ps.reduce((s, p) => s + p[i], 0) / ps.length) as V;

const PHI = (1 + Math.sqrt(5)) / 2;
const signs = (f: (a: number, b: number, c: number) => V[]) => [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [-1, 1].flatMap((c) => f(a, b, c))));
/** Vértices de cada sólido (qualquer escala; são normalizados depois). */
const SOLIDS: Record<number, () => V[]> = {
  4: () => [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]],
  6: () => signs((a, b, c) => [[a, b, c]]),
  8: () => [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]],
  // d10: trapezoedro pentagonal — dois polos e um anel em zigue-zague; a altura do polo é a que deixa as faces planas
  10: () => { const c = 0.105, a = (c * (1 + Math.cos(Math.PI / 5))) / (1 - Math.cos(Math.PI / 5)); return [[0, 0, a], [0, 0, -a], ...Array.from({ length: 10 }, (_, k): V => [Math.cos((k * Math.PI) / 5), Math.sin((k * Math.PI) / 5), k % 2 ? -c : c])]; },
  12: () => { const seen = new Set<string>(), out: V[] = []; for (const p of [...signs((a, b, c) => [[a, b, c]]), ...[-1, 1].flatMap((a) => [-1, 1].flatMap((b): V[] => [[0, a / PHI, b * PHI], [a / PHI, b * PHI, 0], [b * PHI, 0, a / PHI]]))]) { const k = p.join(); if (!seen.has(k)) { seen.add(k); out.push(p); } } return out; },
  20: () => [-1, 1].flatMap((a) => [-PHI, PHI].flatMap((b): V[] => [[0, a, b], [a, b, 0], [b, 0, a]])),
};
/** Uma face pronta para desenhar: base [u, v, n] (direita, baixo, para fora), centro, contorno 2D e o número. */
type Face = { u: V; v: V; n: V; c: V; pts: [number, number][]; inr: number; value: number };
const cache = new Map<number, Face[]>();
function solid(faces: number): Face[] {
  const hit = cache.get(faces);
  if (hit) return hit;
  let vs = SOLIDS[faces]();
  const R = Math.max(...vs.map(len));
  vs = vs.map((p) => [p[0] / R, p[1] / R, p[2] / R]);
  // faces = planos de apoio do sólido convexo: todo vértice fica de um lado só
  const found = new Map<string, { n: V; idx: number[] }>();
  for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) for (let k = j + 1; k < vs.length; k++) {
    let n = cross(sub(vs[j], vs[i]), sub(vs[k], vs[i]));
    if (len(n) < 1e-6) continue;
    n = unit(n);
    if (dot(n, vs[i]) < 0) n = [-n[0], -n[1], -n[2]];
    const d = dot(n, vs[i]);
    if (vs.some((p) => dot(n, p) > d + 1e-6)) continue;
    const idx = vs.map((p, q) => (Math.abs(dot(n, p) - d) < 1e-6 ? q : -1)).filter((q) => q >= 0);
    found.set(idx.join(), { n, idx });
  }
  const out: Face[] = [...found.values()].map(({ n, idx }) => {
    const ps = idx.map((q) => vs[q]), c = mean(ps);
    // "para cima" do número: o vértice mais distante do centro (a ponta do triângulo, o polo do d10); no cubo, o meio de uma aresta
    const far = ps.reduce((a, b) => (len(sub(b, c)) > len(sub(a, c)) + 1e-6 ? b : a));
    const a0 = unit(sub(ps[0], c)), b0 = cross(n, a0);
    // ângulo em [0, 2π) com uma folga, para a ordem não depender da última casa decimal
    const ang = (p: V) => (Math.atan2(dot(sub(p, c), b0), dot(sub(p, c), a0)) + 2 * Math.PI + 1e-6) % (2 * Math.PI);
    const ring = [...ps].sort((p, q) => ang(p) - ang(q));
    const top = faces === 6 ? mean([ring[0], ring[1]]) : far;
    const v = unit(sub(c, top)), u = cross(v, n);
    const pts = ring.map((p): [number, number] => [dot(sub(p, c), u), dot(sub(p, c), v)]);
    const inr = Math.min(...pts.map((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.abs(p[0] * q[1] - p[1] * q[0]) / Math.hypot(q[0] - p[0], q[1] - p[1]); }));
    return { u, v, n, c, pts, inr, value: 0 };
  });
  // numeração: faces opostas somam N+1, como nos dados de verdade (o d4 não tem faces opostas)
  let next = 1;
  for (const f of out) {
    if (f.value) continue;
    const opp = out.find((g) => g !== f && !g.value && dot(g.n, f.n) < -0.999);
    f.value = next;
    if (opp) opp.value = faces + 1 - next;
    next++;
  }
  cache.set(faces, out);
  return out;
}
const r2 = (x: number) => Math.round(x * 100) / 100;
const m3d = (cols: number[]) => `matrix3d(${cols.map((x) => +x.toFixed(5)).join(",")})`;
export const ROLL_MS = 1300;

// preferência do aparelho: animação dos dados ligada ou não (em Minha conta)
const PREF = "nexus_dados3d", subs = new Set<() => void>();
const readPref = () => { try { return localStorage.getItem(PREF) !== "0"; } catch { return true; } };
export function setDiceAnim(on: boolean) { try { localStorage.setItem(PREF, on ? "1" : "0"); } catch { /* sem armazenamento: vale só nesta visita */ } subs.forEach((f) => f()); }
export function useDiceAnim() {
  return useSyncExternalStore((cb) => { subs.add(cb); window.addEventListener("storage", cb); return () => { subs.delete(cb); window.removeEventListener("storage", cb); }; }, readPref, () => true);
}
/** Tipos de dado que têm modelo 3D. O d100 são dois d10. */
export const has3D = (faces: number) => faces === 100 || faces in SOLIDS;

/**
 * Um dado 3D controlado: sempre que `roll` muda, ele dá as voltas e para com `value` de frente, número em pé.
 * `ms` é quanto dura o giro; `dim` apaga o dado depois de parar (dado descartado num teste); `onDone` avisa quando ele para.
 */
type DieProps = { faces: number; value: number; roll?: number; size?: number; ms?: number; dim?: boolean; tone?: string; onDone?: () => void; kind?: "tens" | "units" };
export function Die(p: DieProps) {
  // d100 = dois d10, como na mesa de verdade: um de dezenas (00 a 90) e um de unidades (0 a 9); 00 + 0 vale 100
  if (p.faces !== 100) return <One {...p} />;
  const size = Math.round((p.size ?? 120) * 0.62);
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: Math.round(size * 0.08) }}>
      <One {...p} faces={10} kind="tens" size={size} />
      <One {...p} faces={10} kind="units" size={size} onDone={undefined} />
    </span>
  );
}
function One({ faces, value, roll = 0, size = 120, ms = ROLL_MS, dim = false, tone, onDone, kind }: DieProps) {
  const body = faces;
  const geo = useMemo(() => solid(body), [body]);
  // nos d10 do d100 a face "10" faz o papel do zero
  const digit = kind === "tens" ? Math.floor(value / 10) % 10 : value % 10;
  const frontValue = kind ? digit || 10 : Math.max(1, Math.min(body, value));
  const text = (f: Face) => (kind === "tens" ? String((f.value * 10) % 100).padStart(2, "0") : kind === "units" ? (f.value % 10) + (f.value === 6 || f.value === 9 ? "." : "") : f.value + (body > 8 && (f.value === 6 || f.value === 9) ? "." : ""));
  // começa parado em outra face e só então vai para o resultado, para a transição acontecer já na primeira vez
  const [st, setSt] = useState({ shown: frontValue === body ? 1 : body, spin: 0, settled: false });
  const done = useRef(onDone); done.current = onDone;
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const r = requestAnimationFrame(() => requestAnimationFrame(() => {
      setSt((s) => ({ shown: frontValue, spin: s.spin + 1, settled: false }));
      t = setTimeout(() => { setSt((s) => ({ ...s, settled: true })); done.current?.(); }, ms + 60);
    }));
    return () => { cancelAnimationFrame(r); clearTimeout(t); };
  }, [frontValue, roll, ms]);
  const f = geo.find((g) => g.value === st.shown) ?? geo[0];
  const s = (size / 2) * 0.94;
  const ease = `transform ${ms}ms cubic-bezier(0.2,0.8,0.25,1)`;
  const hot = tone ?? "var(--color-gold)";
  return (
    <span aria-hidden="true" style={{ display: "inline-grid", placeItems: "center", width: size, height: size, perspective: size * 5, flex: "none", opacity: dim && st.settled ? 0.38 : 1, transition: "opacity 300ms ease" }}>
      {/* fora: as voltas da rolagem (múltiplos de 360°, no fim não mudam nada); dentro: a rotação que traz a face para a frente */}
      <span style={{ display: "block", width: 0, height: 0, transformStyle: "preserve-3d", transition: ease, transform: `rotateX(${st.spin * 720}deg) rotateY(${st.spin * 1080}deg)` }}>
        <span style={{ display: "block", width: 0, height: 0, transformStyle: "preserve-3d", transition: ease, transform: m3d([f.u[0], f.v[0], f.n[0], 0, f.u[1], f.v[1], f.n[1], 0, f.u[2], f.v[2], f.n[2], 0, 0, 0, 0, 1]) }}>
          {geo.map((g) => {
            const front = g === f, on = front && st.settled && !dim;
            // arredonda tudo: servidor e navegador podem divergir na última casa decimal
            const xs = g.pts.map((p) => p[0] * s), ys = g.pts.map((p) => p[1] * s), x0 = r2(Math.min(...xs)), y0 = r2(Math.min(...ys)), w = r2(Math.max(...xs) - x0), h = r2(Math.max(...ys) - y0);
            const label = text(g), fs = r2(g.inr * s * (label.length > 2 ? 0.72 : body === 4 ? 0.95 : 1.12));
            return (
              <svg key={g.value} width={w} height={h} viewBox={`${x0} ${y0} ${w} ${h}`} style={{ position: "absolute", left: x0, top: y0, transformOrigin: `${-x0}px ${-y0}px`, backfaceVisibility: "hidden", overflow: "visible", transform: m3d([...g.u, 0, ...g.v, 0, ...g.n, 0, g.c[0] * s, g.c[1] * s, g.c[2] * s, 1]) }}>
                <polygon points={g.pts.map((p) => `${r2(p[0] * s)},${r2(p[1] * s)}`).join(" ")} fill={on ? hot : "var(--color-card)"} stroke={hot} strokeWidth={Math.max(1.2, size * 0.016)} strokeLinejoin="round" style={{ transition: "fill 200ms ease" }} />
                <polygon points={g.pts.map((p) => `${r2(p[0] * s * 0.78)},${r2(p[1] * s * 0.78)}`).join(" ")} fill="none" stroke="rgb(var(--gold-rgb) / 0.22)" strokeWidth="1" />
                <text x="0" y="0" textAnchor="middle" dominantBaseline="central" fontSize={fs} fontWeight="700" fill={on ? "#0D0D0B" : "var(--color-title)"} style={{ fontFamily: "inherit" }}>{label}</text>
              </svg>
            );
          })}
        </span>
      </span>
    </span>
  );
}

/** Os dados de uma rolagem, lado a lado. Num teste, só o dado que valeu fica aceso. Sem modelo 3D para o tipo de dado, ou com a animação desligada, não desenha nada. */
export function DiceRow({ roll, onDone }: { roll: RollResult; onDone?: () => void }) {
  const anim = useDiceAnim();
  const ok = anim && has3D(roll.faces), list = roll.dice.slice(0, 8);
  const done = useRef(onDone); done.current = onDone;
  useEffect(() => { if (!ok) { const t = setTimeout(() => done.current?.(), 250); return () => clearTimeout(t); } }, [ok, roll]);
  if (!ok) return null;
  const test = roll.kind === "test", keptIdx = test ? roll.dice.indexOf(roll.kept!) : -1;
  const size = list.length === 1 ? 128 : list.length <= 3 ? 96 : list.length <= 6 ? 72 : 60;
  const tone = roll.crit ? "var(--color-gold-glow)" : roll.nat1 ? "#E0475A" : undefined;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: Math.round(size * 0.12) }}>
      {list.map((v, i) => <Die key={i} faces={roll.faces} value={v} size={size} dim={test && i !== keptIdx} tone={!test || i === keptIdx ? tone : undefined} onDone={i === 0 ? () => done.current?.() : undefined} />)}
      {roll.dice.length > list.length && <span style={{ fontSize: 14, color: "var(--color-muted)" }}>+{roll.dice.length - list.length}</span>}
    </div>
  );
}
