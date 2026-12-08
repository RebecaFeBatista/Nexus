"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { call, upload } from "@/lib/client";
import { ask } from "@/components/Confirm";
import { ARM, CUTTABLE, SINGLE, SKIN, STAGE, armsOf, cutsOf, sameSide, filterOf, hideMask, hit, keepUrl, loadImg, newLayer, place, render, srcOf, swap, tinted, veilKey, warmAlpha, type Arm, type Frame, type Group, type Item, type Layer, type Manifest, type Slot } from "@/lib/tokenKit";

const DRAFT = "nexus_token_rascunho", KIT = "nexus_token_kit";
const pct = (v: number, of: number) => (v / of) * 100 + "%";
const chip = (on: boolean): React.CSSProperties => ({ minHeight: 36, fontFamily: '"Girassol", serif', ...(on ? { background: "var(--color-gold)", color: "#0D0D0B", border: 0 } : { background: "var(--color-bg)", color: "var(--color-text)", border: "1px solid var(--color-line)" }) });
type Drag = { mode: "move" | "scale" | "rotate"; px: number; py: number; l: Layer };
type Tile = { g: Group; item: Item };
/** Um bloco do catálogo: título opcional, as peças e, se fizer sentido ficar sem nenhuma, os tipos que o "Nenhum" tira. */
type Section = { title?: string; tiles: Tile[]; none?: Slot[] };
/** Cor dos botões de cabelo. */
const HAIR: Record<string, string> = { Branco: "#D9D9D9", Castanho: "#6B4A32", Loiro: "#D8B36A", Preto: "#1E1E22", Ruivo: "#A8482A" };

/** Olhos e sobrancelhas padrão do conjunto pronto. */
const features = (m: Manifest): Layer[] => ([["base/olhos", 0], ["base/sobrancelhas", 3]] as const).flatMap(([d, n]) => { const g = m.groups.find((x) => x.dir === d), it = g?.items[n] ?? g?.items[0]; return g && it ? [newLayer(g, it, null)] : []; });
/** Token inicial: corpo e rosto do conjunto pronto no tom pedido, já com olhos e sobrancelhas. Sem o conjunto, o corpo cinza do kit. */
function starter(m: Manifest, t: number): Layer[] {
  const of = (d: string) => { const g = m.groups.find((x) => x.dir === d), n = g?.tone?.indexOf(t) ?? -1; return g && n >= 0 ? [newLayer(g, g.items[n], null)] : []; };
  const base = [...of("base/corpo"), ...of("base/rosto")];
  if (base.length) return [...base, ...features(m)];
  const body = m.groups.find((g) => g.dir === "pe/corpo/sombreado-masculino") ?? m.groups.find((g) => g.slot === "molde");
  return body ? [newLayer(body, body.items.find((i) => body.plain?.includes(i[0])) ?? body.items[0], m.tones?.[t] ?? SKIN[1])] : [];
}

/** Recorte que esconde os braços pedidos, em porcentagem do palco. */
const clipOf = (cuts: Arm[]) => "polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, " + cuts.map((a) => [...ARM[a], ARM[a][0]].map(([x, y]) => `${pct(x, STAGE.w)} ${pct(y, STAGE.h)}`).join(", ") + ", 0% 0%").join(", ") + ")";

const tints = new Map<string, string>();
/** Uma peça no palco. A que tem cor de pele é tingida num canvas e mostrada a partir dele. */
function Piece({ l, cuts, veil }: { l: Layer; cuts: Arm[]; veil: { keep: string; edge: string } | null }) {
  const key = l.tint ? l.src + l.tint : "";
  const [url, setUrl] = useState(key ? tints.get(key) ?? "" : l.src);
  useEffect(() => {
    if (!key) { setUrl(l.src); return; }
    if (tints.has(key)) { setUrl(tints.get(key)!); return; }
    let on = true;
    void loadImg(l.src).then((im) => { const u = tinted(im, l.tint!).toDataURL(); tints.set(key, u); if (on) setUrl(u); }).catch(() => {});
    return () => { on = false; };
  }, [key, l.src, l.tint]);
  const w = l.w * l.s, h = l.h * l.s;
  if (!url) return null;
  // eslint-disable-next-line @next/next/no-img-element
  const img = <img src={url} alt="" draggable={false} style={{ position: "absolute", left: pct(l.x - w / 2, STAGE.w), top: pct(l.y - h / 2, STAGE.h), width: pct(w, STAGE.w), height: pct(h, STAGE.h), transform: `rotate(${l.r}deg) scaleX(${l.flip ? -1 : 1})`, filter: filterOf(l), pointerEvents: "none", userSelect: "none" }} />;
  const cut = cuts.length && CUTTABLE.includes(l.slot) ? <div style={{ position: "absolute", inset: 0, clipPath: clipOf(cuts), pointerEvents: "none" }}>{img}</div> : img;
  // o corpo perde o que vazaria para fora da roupa (beirada do braço ao lado da manga, pé em volta do sapato)
  if (!veil || l.slot !== "molde") return cut;
  return <>
    <div style={{ position: "absolute", inset: 0, maskImage: `url(${veil.keep})`, WebkitMaskImage: `url(${veil.keep})`, maskSize: "100% 100%", WebkitMaskSize: "100% 100%", pointerEvents: "none" }}>{cut}</div>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {veil.edge && <img src={veil.edge} alt="" draggable={false} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", userSelect: "none" }} />}
  </>;
}

export function TokenMaker({ sheets, forSheet }: { sheets: { id: number; name: string }[]; forSheet: number | null }) {
  const [man, setMan] = useState<Manifest | null>(null);
  const [layers, setLayers] = useState<Layer[]>([]);
  const [sel, setSel] = useState("");
  const [tone, setTone] = useState(1);
  const [cat, setCat] = useState("Corpo");
  const [pick, setPick] = useState<Record<string, string>>({});
  const [name, setName] = useState("");
  const [frame, setFrame] = useState<Frame>("busto");
  const [sheetId, setSheetId] = useState(forSheet && sheets.some((s) => s.id === forSheet) ? forSheet : sheets[0]?.id ?? 0);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<React.ReactNode>("");
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  /** Mostrar também as peças avulsas do kit (não foram feitas para o corpo do conjunto pronto: pedem ajuste à mão). */
  const [kit, setKit] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const cur = useRef(layers); cur.current = layers;
  const past = useRef<Layer[][]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const tones = man?.tones ?? SKIN.slice(0, 4);
  const skin = tones[tone] ?? tones[0];

  /** Guarda o estado atual para o Desfazer. */
  const snap = () => { past.current = [...past.current.slice(-49), cur.current]; setCanUndo(true); };
  const change = (next: Layer[]) => { snap(); setLayers(withBack(next)); };
  const undo = () => { const p = past.current.pop(); if (p) { setLayers(p); setCanUndo(past.current.length > 0); } };
  const one = layers.find((l) => l.id === sel) ?? null;
  const edit = (patch: Partial<Layer>) => { if (one) setLayers(withBack(cur.current.map((l) => (l.id === one.id ? { ...l, ...patch } : l)))); };
  const cuts = useMemo(() => cutsOf(layers), [layers]);
  const [veil, setVeil] = useState<{ keep: string; edge: string } | null>(null);
  const vkey = veilKey(layers);
  useEffect(() => {
    let on = true;
    const id = requestAnimationFrame(() => void hideMask(cur.current).then((m) => { if (on) setVeil(m ? { keep: keepUrl(m.hide), edge: m.edge?.toDataURL() ?? "" } : null); }).catch(() => {}));
    return () => { on = false; cancelAnimationFrame(id); };
  }, [vkey]);

  useEffect(() => {
    try { setKit(localStorage.getItem(KIT) === "1"); } catch { /* sem acesso ao armazenamento: começa desligado */ }
    let draft: { layers?: Layer[]; tone?: number; name?: string } = {};
    try { draft = JSON.parse(localStorage.getItem(DRAFT) || "{}"); } catch { /* rascunho ilegível: começa do zero */ }
    void fetch("/img/tokens/manifest.json").then((r) => r.json()).then((m: Manifest) => {
      setMan(m);
      const valid = new Set(m.groups.filter((g) => g.set !== "caido").flatMap((g) => g.items.map((i) => srcOf(g, i[0]))));
      const kept = (Array.isArray(draft.layers) ? draft.layers : []).filter((l) => valid.has(l.src));
      const t = Number.isInteger(draft.tone) && draft.tone! >= 0 && draft.tone! < 4 ? draft.tone! : 1;
      setTone(t);
      if (draft.name) setName(draft.name);
      const start = kept.length ? kept : starter(m, t);
      start.forEach((l) => warmAlpha(l.src));
      setLayers(start); setReady(true);
    }).catch(() => setError("Não foi possível carregar as peças. Recarregue a página."));
  }, []);
  useEffect(() => { if (ready) try { localStorage.setItem(DRAFT, JSON.stringify({ layers, tone, name })); } catch { /* sem espaço: segue sem rascunho */ } }, [layers, tone, name, ready]);

  // só a pose em pé por enquanto: as peças do agente caído estão no catálogo, mas ainda sem encaixe revisado.
  // O conjunto pronto ("base") vem primeiro; as peças avulsas do kit ("pe") ficam como extras.
  const every = useMemo(() => (man?.groups ?? []).filter((g) => g.set !== "caido"), [man]);
  const groups = useMemo(() => every.filter((g) => !g.hidden && (kit || g.set !== "pe")), [every, kit]);
  const toggleKit = (on: boolean) => { setKit(on); try { localStorage.setItem(KIT, on ? "1" : "0"); } catch { /* segue sem lembrar a escolha */ } };
  const cats = useMemo(() => (man?.cats ?? []).filter((c) => groups.some((g) => g.cat === c)), [man, groups]);
  // categoria que só tinha peças do kit some quando ele é desligado: volta para a primeira
  useEffect(() => { if (cats.length && !cats.includes(cat)) setCat(cats[0]); }, [cats, cat]);
  const groupOf = (src: string) => every.find((g) => src.startsWith(`/img/tokens/${g.dir}/`));
  /** Mantém atrás do corpo a parte de trás do cabelo escolhido (os cabelos prontos vêm em duas camadas), na mesma cor. */
  const withBack = (ls: Layer[]): Layer[] => {
    const hair = ls.find((l) => l.slot === "cabelo"), g = hair && groupOf(hair.src), bg = g?.back ? every.find((x) => x.dir === g.back) : undefined;
    const item = bg && hair ? bg.items.find((it) => srcOf(bg, it[0]).endsWith("/" + hair.src.split("/").pop())) : undefined;
    const want = bg && item ? srcOf(bg, item[0]) : "", has = ls.find((l) => l.slot === "tras");
    if ((has?.src ?? "") === want) return has && hair && (has.hue !== hair.hue || has.light !== hair.light) ? ls.map((l) => (l === has ? { ...l, hue: hair.hue, light: hair.light } : l)) : ls;
    const rest = ls.filter((l) => l.slot !== "tras");
    return bg && item && hair ? place(rest, { ...newLayer(bg, item, null), hue: hair.hue, light: hair.light }) : rest;
  };
  /** Peças de um grupo que aparecem no catálogo: das que vêm em vários tons de pele, só a versão cinza (tingida) ou a do tom escolhido. */
  const tilesOf = (g: Group): Tile[] => g.items.filter((it, n) => (g.tone ? g.tone[n] === tone : g.plain ? g.plain.includes(it[0]) : true)).map((item) => ({ g, item }));
  const labelOf = (g: Group) => (g.set === "pe" ? "Kit · " : "") + g.label.replace(/^Acessórios /, "");
  /** O que a categoria aberta mostra: os botões de filtro (se houver) e as seções com as peças. */
  const view = useMemo((): { chips: [string, string][]; on: string; sections: Section[] } => {
    const mine = groups.filter((g) => g.cat === cat);
    if (cat === "Corpo") {
      return { chips: [], on: "", sections: [
        { title: "Corpo", tiles: mine.filter((g) => g.set === "base").flatMap(tilesOf) },
        { title: "Corpos do kit", tiles: mine.filter((g) => g.dir.includes("sombreado")).flatMap(tilesOf) },
        { title: "Braços do kit · feitos para os corpos do kit", tiles: mine.filter((g) => g.slot === "pose" || g.slot === "braco").flatMap(tilesOf), none: ["pose", "braco"] },
      ].filter((s) => s.tiles.length) as Section[] };
    }
    if (cat === "Cabelo") {
      const colors = [...new Set(mine.map((g) => g.label.split(" › ")[0]))], on = colors.includes(pick[cat]) ? pick[cat] : colors.includes("Castanho") ? "Castanho" : colors[0];
      return { chips: colors.map((c) => [c, c]), on, sections: mine.filter((g) => g.label.startsWith(on + " › ")).map((g, n) => ({ title: (g.set === "pe" ? "Kit · " : "") + g.label.split(" › ")[1], tiles: tilesOf(g), none: n ? undefined : ["cabelo", "tras"] })) };
    }
    const on = mine.some((g) => g.dir === pick[cat]) ? pick[cat] : mine[0]?.dir ?? "", g = mine.find((x) => x.dir === on);
    return { chips: mine.length > 1 ? mine.map((x) => [x.dir, labelOf(x)]) : [], on, sections: g ? [{ tiles: tilesOf(g), none: g.slot === "molde" || g.slot === "cara" ? undefined : [g.slot] }] : [] };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups, cat, pick, tone]);

  const add = ({ g, item }: Tile) => {
    const src = srcOf(g, item[0]), had = layers.find((x) => x.src === src);
    setNote(""); setError("");
    // clicar de novo na peça que já está tira ela (menos corpo e rosto, que sempre têm um)
    if (had) { if (g.slot !== "molde" && g.slot !== "cara") { change(layers.filter((x) => x !== had)); setSel(""); } else setSel(had.id); return; }
    // rosto do kit já vem com olhos e boca; o do conjunto pronto é só o formato e precisa deles
    const face = g.slot === "cara", parts: Slot[] = ["olhos", "sobrancelha", "expressao"];
    const from = face && g.set === "pe" ? layers.filter((x) => !parts.includes(x.slot)) : face && man && !layers.some((x) => x.slot === "olhos") ? features(man).reduce(place, layers) : layers;
    const l = newLayer(g, item, skin); warmAlpha(l.src);
    // um braço novo toma o lugar do que ocupava o mesmo lado
    const arms = armsOf(l.src), base = arms.length ? from.filter((x) => !(x.slot === "pose" || x.slot === "braco") || !sameSide(armsOf(x.src), arms)) : from;
    const old = SINGLE.includes(g.slot) ? base.find((x) => x.slot === g.slot) : !arms.length && one && one.slot === g.slot && base.includes(one) ? one : undefined;
    change(old ? swap(base, old, l) : place(base, l));
    setSel(l.id);
  };
  /** Troca o tom de pele: tinge as peças cinza e passa as que vêm prontas em cada tom (corpo, rosto, queimadura) para a versão do tom novo. */
  const paint = (t: number) => {
    setTone(t);
    change(layers.map((l) => {
      if (l.tint) return { ...l, tint: tones[t] };
      const g = groupOf(l.src), n = g?.tone ? g.items.findIndex((i) => srcOf(g, i[0]) === l.src) : -1;
      if (!g || n < 0) return l;
      const twin = g.items.find((_, k) => k - (k % 4) === n - (n % 4) && g.tone![k] === t);
      return twin ? { ...newLayer(g, twin, null), id: l.id, r: l.r, flip: l.flip, hue: l.hue, light: l.light } : l;
    }));
  };
  const remove = () => { if (one) { change(layers.filter((l) => l.id !== one.id)); setSel(""); } };
  const move = (by: number) => {
    if (!one) return;
    const i = layers.indexOf(one), j = i + by;
    if (j < 0 || j >= layers.length) return;
    const next = [...layers]; next[i] = layers[j]; next[j] = one; change(next);
  };
  const copy = () => { if (one) { const l = { ...one, id: Math.random().toString(36).slice(2, 9), x: one.x + 24, y: one.y + 12 }; change([...layers.slice(0, layers.indexOf(one) + 1), l, ...layers.slice(layers.indexOf(one) + 1)]); setSel(l.id); } };
  const clear = async () => { if (await ask({ title: "Começar do zero?", text: "As peças colocadas saem do palco. O corpo fica.", ok: "Limpar", danger: true })) { change(layers.filter((l) => l.slot === "molde")); setSel(""); } };

  const point = (e: React.PointerEvent) => { const r = stage.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * STAGE.w, y: ((e.clientY - r.top) / r.height) * STAGE.h }; };
  const down = (e: React.PointerEvent) => {
    const p = point(e), mode = (e.target as HTMLElement).dataset.h as "scale" | "rotate" | undefined;
    const l = mode ? one : hit(layers, p.x, p.y);
    setSel(l?.id ?? "");
    if (!l) return;
    snap(); drag.current = { mode: mode ?? "move", px: p.x, py: p.y, l };
    stage.current!.setPointerCapture(e.pointerId);
  };
  const drive = (e: React.PointerEvent) => {
    const d = drag.current; if (!d) return;
    const p = point(e), l = d.l;
    const patch: Partial<Layer> = d.mode === "move" ? { x: l.x + p.x - d.px, y: l.y + p.y - d.py }
      : d.mode === "scale" ? { s: Math.min(4, Math.max(0.03, (l.s * Math.hypot(p.x - l.x, p.y - l.y)) / Math.max(1, Math.hypot(d.px - l.x, d.py - l.y)))) }
      : { r: Math.round(l.r + ((Math.atan2(p.y - l.y, p.x - l.x) - Math.atan2(d.py - l.y, d.px - l.x)) * 180) / Math.PI) };
    setLayers(cur.current.map((x) => (x.id === l.id ? { ...x, ...patch } : x)));
  };
  const keys = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); undo(); return; }
    if (!one) return;
    const step = e.shiftKey ? 10 : 2, by: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (by[e.key]) { e.preventDefault(); snap(); edit({ x: one.x + by[e.key][0], y: one.y + by[e.key][1] }); }
    else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(); }
  };

  const file = async (f: Frame, square: boolean) => new File([await render(layers, f, square)], (name.trim() || "token") + ".png", { type: "image/png" });
  const run = async (id: string, fn: () => Promise<React.ReactNode>) => { setBusy(id); setError(""); setNote(""); try { setNote(await fn()); } catch (e) { setError((e as Error).message); } setBusy(""); };
  const download = () => run("baixar", async () => {
    const f = await file(frame, false), a = document.createElement("a");
    a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return "Imagem baixada, com fundo transparente.";
  });
  const toSheet = () => run("ficha", async () => {
    const up = await upload(await file(frame, true));
    const { data } = await call<{ data: Record<string, unknown> }>("/api/sheets/" + sheetId);
    await call("/api/sheets/" + sheetId, "PUT", { data: { ...data, portrait: up.id } });
    return <>Token salvo como retrato de {sheets.find((s) => s.id === sheetId)?.name}. <Link href={"/fichas/" + sheetId} className="text-accent">Abrir a ficha</Link></>;
  });
  const toVault = () => run("acervo", async () => {
    if (!name.trim()) throw new Error("Dê um nome ao token para salvar no acervo.");
    const up = await upload(await file(frame, true));
    await call("/api/vault", "POST", { kind: "npc", name: name.trim(), data: { img: up.url } });
    return <>“{name.trim()}” entrou no seu acervo como NPC. <Link href="/acervo" className="text-accent">Abrir o acervo</Link></>;
  });

  const range = (label: string, value: number, min: number, max: number, step: number, set: (v: number) => void, show: string) => (
    <label className="lb" style={{ flex: "1 1 150px" }}>{label} <span className="text-muted">{show}</span>
      <input type="range" min={min} max={max} step={step} value={value} onPointerDown={snap} onKeyDown={snap} onChange={(e) => set(Number(e.target.value))} style={{ width: "100%", accentColor: "var(--color-gold)" }} />
    </label>
  );
  const bw = one ? one.w * one.s : 0, bh = one ? one.h * one.s : 0;
  const tileBox: React.CSSProperties = { aspectRatio: "1", padding: 6, background: "#34343a", borderRadius: 10, cursor: "pointer" };

  return (
    <main className="mx-auto flex w-full max-w-[1360px] flex-col gap-5 px-[clamp(16px,3vw,40px)] pb-16 pt-8">
      <div>
        <p className="sig m-0 mb-1.5 text-[22px] text-accent" aria-hidden="true">criador</p>
        <h1 className="m-0 mb-1.5 text-[40px] text-title">Criar token</h1>
        <p className="hint text-base">Escolha as peças e o token se monta sozinho. Clicar de novo numa peça tira ela.</p>
      </div>
      {error && <p role="alert" className="m-0" style={{ color: "#E06A4E" }}>{error}</p>}

      <div className="flex flex-wrap items-start gap-6">
        <section className="flex flex-col gap-3 md:sticky md:top-4" style={{ flex: "1 1 320px", maxWidth: 470 }}>
          <div ref={stage} tabIndex={0} role="application" aria-label="Palco do token. Setas movem a peça selecionada, Delete remove." onPointerDown={down} onPointerMove={drive} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} onKeyDown={keys}
            className="rounded-2xl border border-line" style={{ position: "relative", width: "100%", aspectRatio: `${STAGE.w} / ${STAGE.h}`, overflow: "hidden", touchAction: "none", background: "#34343a repeating-conic-gradient(#3b3b42 0% 25%, transparent 0% 50%) 0 0 / 28px 28px" }}>
            {layers.map((l) => <Piece key={l.id} l={l} cuts={cuts} veil={veil} />)}
            {one && (
              <div style={{ position: "absolute", left: pct(one.x - bw / 2, STAGE.w), top: pct(one.y - bh / 2, STAGE.h), width: pct(bw, STAGE.w), height: pct(bh, STAGE.h), transform: `rotate(${one.r}deg)`, border: "1.5px dashed rgba(var(--gold-rgb), 0.7)", borderRadius: 4, pointerEvents: "none" }}>
                <span data-h="rotate" title="Girar" style={{ position: "absolute", left: "50%", top: -30, width: 20, height: 20, marginLeft: -10, borderRadius: "50%", background: "var(--color-gold)", border: "2px solid #0D0D0B", pointerEvents: "auto", cursor: "grab" }} />
                <span data-h="scale" title="Aumentar ou diminuir" style={{ position: "absolute", right: -10, bottom: -10, width: 20, height: 20, borderRadius: 5, background: "var(--color-gold)", border: "2px solid #0D0D0B", pointerEvents: "auto", cursor: "nwse-resize" }} />
              </div>
            )}
            {!ready && !error && <span className="text-muted" style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>Carregando peças…</span>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs uppercase text-muted" style={{ letterSpacing: "0.06em" }}>Pele</span>
            {tones.map((c, t) => <button key={c} type="button" aria-label={"Tom de pele " + (t + 1)} aria-pressed={tone === t} onClick={() => paint(t)} style={{ width: 34, height: 34, borderRadius: "50%", background: c, cursor: "pointer", border: tone === t ? "3px solid var(--color-gold)" : "1px solid var(--color-line)" }} />)}
            <span style={{ flex: 1 }} />
            <button type="button" className="btn btn-line btn-sm" onClick={undo} disabled={!canUndo} style={{ opacity: canUndo ? 1 : 0.5 }}>Desfazer</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={clear}>Limpar</button>
          </div>

          <details className="card" style={{ padding: "12px 16px" }}>
            <summary className="cursor-pointer text-title">Ajuste fino{one ? ` · ${one.name}` : ""}</summary>
            <div className="mt-3 flex flex-col gap-3">
              <p className="hint m-0">Normalmente não precisa. Se quiser mexer: clique numa peça do palco e arraste, ou use os controles.</p>
              {layers.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {[...layers].reverse().map((l) => (
                    <button key={l.id} type="button" aria-pressed={sel === l.id} onClick={() => setSel(l.id)} className="flex cursor-pointer items-center gap-1.5 rounded-lg px-2 text-[13px]" style={{ minHeight: 38, fontFamily: '"Girassol", serif', color: "var(--color-text)", background: "var(--color-bg)", border: sel === l.id ? "1.5px solid var(--color-gold)" : "1px solid var(--color-line)" }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={l.src} alt="" width={24} height={24} style={{ objectFit: "contain", background: "#34343a", borderRadius: 4 }} />{l.name}
                    </button>
                  ))}
                </div>
              )}
              {one && (
                <>
                  <div className="flex flex-wrap gap-3">
                    {range("Tamanho", one.s, 0.03, 2.5, 0.005, (s) => edit({ s }), Math.round(one.w * one.s) + " px")}
                    {range("Giro", one.r, -180, 180, 1, (r) => edit({ r }), one.r + "°")}
                    {range("Cor", one.hue, 0, 360, 2, (hue) => edit({ hue }), one.hue ? one.hue + "°" : "original")}
                    {range("Brilho", one.light, 30, 170, 1, (light) => edit({ light }), one.light + "%")}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="btn btn-line btn-sm" onClick={() => { snap(); edit({ flip: !one.flip }); }}>Espelhar</button>
                    <button type="button" className="btn btn-line btn-sm" onClick={() => move(1)}>Para frente</button>
                    <button type="button" className="btn btn-line btn-sm" onClick={() => move(-1)}>Para trás</button>
                    <button type="button" className="btn btn-line btn-sm" onClick={copy}>Duplicar</button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={remove} style={{ color: "#E06A4E" }}>Remover</button>
                  </div>
                </>
              )}
            </div>
          </details>
        </section>

        <section className="flex min-w-0 flex-col gap-4" style={{ flex: "2 1 420px" }}>
          <div className="card flex flex-col gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-sm" style={{ minHeight: 32 }}>
              <input type="checkbox" checked={kit} onChange={(e) => toggleKit(e.target.checked)} style={{ width: 18, height: 18, accentColor: "var(--color-gold)" }} />
              Mostrar também as peças avulsas do kit
            </label>
            {kit && <p role="note" className="m-0 rounded-lg px-3 py-2 text-[13px]" style={{ border: "1px solid var(--color-gold)", color: "var(--color-text)", background: "var(--color-bg)" }}>As peças marcadas com “Kit” não foram desenhadas para este corpo. Elas entram num lugar aproximado e você precisa acertar o tamanho e a posição à mão: arraste a peça no palco ou use o “Ajuste fino”.</p>}
            <div role="tablist" aria-label="Tipo de peça" className="flex flex-wrap gap-1.5">
              {cats.map((c) => <button key={c} type="button" role="tab" aria-selected={cat === c} onClick={() => setCat(c)} className="cursor-pointer rounded-full px-3.5 text-sm" style={chip(cat === c)}>{c}</button>)}
            </div>
            {view.chips.length > 0 && (cat === "Cabelo"
              ? <div role="radiogroup" aria-label="Cor do cabelo" className="flex flex-wrap items-center gap-2">
                  <span className="text-xs uppercase text-muted" style={{ letterSpacing: "0.06em" }}>Cor</span>
                  {view.chips.map(([id, label]) => <button key={id} type="button" role="radio" aria-checked={view.on === id} aria-label={label} title={label} onClick={() => setPick({ ...pick, [cat]: id })} style={{ width: 34, height: 34, borderRadius: "50%", background: HAIR[id] ?? "#888", cursor: "pointer", border: view.on === id ? "3px solid var(--color-gold)" : "1px solid var(--color-line)" }} />)}
                </div>
              : view.chips.length <= 7
                ? <div role="radiogroup" aria-label="Grupo" className="flex flex-wrap gap-1.5">{view.chips.map(([id, label]) => <button key={id} type="button" role="radio" aria-checked={view.on === id} onClick={() => setPick({ ...pick, [cat]: id })} className="cursor-pointer rounded-full px-3 text-[13px]" style={{ ...chip(view.on === id), minHeight: 32 }}>{label}</button>)}</div>
                : <select className="f" aria-label="Grupo" value={view.on} onChange={(e) => setPick({ ...pick, [cat]: e.target.value })} style={{ maxWidth: 420 }}>{view.chips.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>)}
            <div className="flex flex-col gap-3" style={{ maxHeight: "68vh", overflowY: "auto", paddingRight: 4 }}>
              {view.sections.map((sec, n) => (
                <div key={sec.title ?? n} className="flex flex-col gap-2">
                  {sec.title && <span className="text-xs uppercase text-muted" style={{ letterSpacing: "0.06em" }}>{sec.title}</span>}
                  <div className="grid gap-2" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(88px, 1fr))" }}>
                    {sec.none && (
                      <button type="button" data-none="1" onClick={() => { change(layers.filter((l) => !sec.none!.includes(l.slot))); setSel(""); }} className="text-[13px] text-muted hover:border-accent" style={{ ...tileBox, fontFamily: '"Girassol", serif', border: layers.some((l) => sec.none!.includes(l.slot)) ? "1px solid var(--color-line)" : "2px solid var(--color-gold)" }}>Nenhum</button>
                    )}
                    {sec.tiles.map((t) => {
                      const src = srcOf(t.g, t.item[0]);
                      return (
                        <button key={src} type="button" aria-label={`${t.g.label} ${t.item[0] + 1}`} aria-pressed={layers.some((l) => l.src === src)} onClick={() => add(t)} className="hover:border-accent" style={{ ...tileBox, border: layers.some((l) => l.src === src) ? "2px solid var(--color-gold)" : "1px solid var(--color-line)" }}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={src} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              {ready && !view.sections.some((s) => s.tiles.length) && <p className="m-0 text-muted">Nada nesta categoria.</p>}
            </div>
          </div>

          <div className="card flex flex-col gap-3">
            <h2 className="m-0 text-[22px] text-title">Salvar</h2>
            <div className="flex flex-wrap items-end gap-3">
              <label className="lb" style={{ flex: "1 1 220px" }}>Nome<input className="f" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Ex.: Segurança do necrotério" /></label>
              <div role="radiogroup" aria-label="Enquadramento" className="flex gap-1.5">
                {([["busto", "Retrato"], ["inteiro", "Corpo inteiro"]] as const).map(([id, label]) => <button key={id} type="button" role="radio" aria-checked={frame === id} onClick={() => setFrame(id)} className="cursor-pointer rounded-full px-3.5 text-sm" style={chip(frame === id)}>{label}</button>)}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="btn btn-gold" style={{ border: 0, opacity: busy ? 0.6 : 1 }} disabled={!!busy || !layers.length} onClick={toVault}>{busy === "acervo" ? "Salvando…" : "Salvar como NPC no acervo"}</button>
              <button type="button" className="btn btn-dash" style={{ opacity: busy ? 0.6 : 1 }} disabled={!!busy || !layers.length} onClick={download}>{busy === "baixar" ? "Gerando…" : "Baixar PNG"}</button>
            </div>
            {sheets.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                <select className="f" aria-label="Ficha que recebe o token" value={sheetId} onChange={(e) => setSheetId(Number(e.target.value))} style={{ flex: "1 1 200px", maxWidth: 320 }}>{sheets.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
                <button type="button" className="btn btn-dash" style={{ opacity: busy ? 0.6 : 1 }} disabled={!!busy || !layers.length} onClick={toSheet}>{busy === "ficha" ? "Salvando…" : "Usar como retrato desta ficha"}</button>
              </div>
            ) : <p className="hint m-0">Você ainda não tem fichas. Quando criar uma, dá para pôr o token como retrato dela por aqui.</p>}
            {note && <p role="status" className="m-0 text-sm" style={{ color: "#7FB069" }}>{note}</p>}
            <span className="hint">O NPC do acervo aparece na mesa em NPCs → “Do meu acervo”, e dali vai para o mapa. O rascunho fica guardado neste navegador. Conjunto pronto: peças do app Token Maker – Ordem Paranormal. Kit avulso, moldes e poses: arte de @PantufaYT.</span>
          </div>
        </section>
      </div>
    </main>
  );
}
