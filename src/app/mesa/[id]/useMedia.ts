"use client";
import { useEffect, useRef, useState } from "react";
import type { Media, Sound } from "@/lib/mesa";
import { ambKey } from "@/lib/acervo";

export const BASE_TRACKS: (Sound & { dur: number })[] = [
  { name: "Introdução", url: "/audio/introducao.mp4", dur: 71.35 },
  { name: "Noite do Despertar", url: "/audio/noite-do-despertar.mp4", dur: 287.6 },
  { name: "Finalização", url: "/audio/finalizacao.mp4", dur: 17.3 },
];
export const AMBS: [string, string, number][] = [["chuva", "Chuva", 60], ["vento", "Vento", 35], ["estatica", "Estática", 20], ["batimentos", "Batimentos", 45], ["sussurros", "Sussurros", 25], ["gotejar", "Gotejar", 30]];
export const tracksOf = (m: Media) => [...BASE_TRACKS, ...m.tracks.map((t) => ({ ...t, dur: 0 }))];

type Layer = { gain: GainNode; stop: () => void };

/** Camadas de atmosfera geradas no navegador (ruído filtrado e pulsos), sem arquivos. */
function ambLayer(ctx: AudioContext, id: string, out: AudioNode): Layer {
  const gain = ctx.createGain(); gain.gain.value = 0; gain.connect(out);
  const stops: (() => void)[] = [];
  const noise = () => {
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.start(); stops.push(() => src.stop());
    return src;
  };
  const filter = (type: BiquadFilterType, freq: number, q = 1) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; return f; };
  const lfo = (rate: number, depth: number, target: AudioParam) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g); g.connect(target); o.start(); stops.push(() => o.stop()); };
  const pulse = (every: number, fn: (t: number) => void) => { const iv = setInterval(() => { if (ctx.state === "running") fn(ctx.currentTime); }, every); stops.push(() => clearInterval(iv)); };
  const blip = (t: number, freq: number, dur: number, vol: number, type: OscillatorType = "sine") => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * 0.6), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(gain); o.start(t); o.stop(t + dur + 0.05);
  };
  if (id === "chuva") { const f = filter("highpass", 900); noise().connect(f); const lp = filter("lowpass", 7000); f.connect(lp); const g = ctx.createGain(); g.gain.value = 0.5; lp.connect(g); g.connect(gain); }
  else if (id === "vento") { const f = filter("bandpass", 420, 0.7); noise().connect(f); const g = ctx.createGain(); g.gain.value = 0.9; f.connect(g); g.connect(gain); lfo(0.13, 240, f.frequency); lfo(0.21, 0.35, g.gain); }
  else if (id === "estatica") { const f = filter("bandpass", 3200, 0.5); noise().connect(f); const g = ctx.createGain(); g.gain.value = 0.25; f.connect(g); g.connect(gain); lfo(9, 0.12, g.gain); }
  else if (id === "sussurros") { const f = filter("bandpass", 1600, 6); noise().connect(f); const g = ctx.createGain(); g.gain.value = 0.6; f.connect(g); g.connect(gain); lfo(0.7, 700, f.frequency); lfo(3.1, 0.5, g.gain); }
  else if (id === "batimentos") pulse(1000, (t) => { blip(t, 62, 0.22, 0.9); blip(t + 0.28, 52, 0.26, 0.7); });
  else if (id === "gotejar") pulse(1700, (t) => blip(t + Math.random() * 0.6, 1300 + Math.random() * 600, 0.09, 0.35));
  return { gain, stop: () => { stops.forEach((s) => { try { s(); } catch { /* já parou */ } }); gain.disconnect(); } };
}

/**
 * Toca o som da mesa neste navegador conforme o estado enviado pelo mestre.
 * `onEnded` só é usado pelo mestre (é ele quem avança a playlist para todo mundo).
 */
export function useMedia(media: Media, sfxSignal: { url: string; n: number } | null, onEnded?: () => void) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const ctx = useRef<AudioContext | null>(null);
  const layers = useRef<Record<string, Layer>>({});
  const loops = useRef<Record<string, HTMLAudioElement>>({});
  const [blocked, setBlocked] = useState(false);
  const [pos, setPos] = useState(0);
  const [dur, setDur] = useState(0);
  const [unlocked, setUnlocked] = useState(0);
  const ended = useRef(onEnded); ended.current = onEnded;
  const vol = media.vol / 100;

  // primeiro clique/tecla: libera o áudio (navegadores bloqueiam som antes de uma interação)
  useEffect(() => {
    const go = () => { ctx.current?.resume().catch(() => {}); setUnlocked((n) => n + 1); };
    window.addEventListener("pointerdown", go); window.addEventListener("keydown", go);
    return () => { window.removeEventListener("pointerdown", go); window.removeEventListener("keydown", go); };
  }, []);

  // música
  const list = tracksOf(media);
  const src = list[media.track]?.url || "";
  useEffect(() => {
    const a = (audio.current ??= new Audio());
    a.preload = "auto";
    const tick = () => { setPos(a.currentTime || 0); setDur(Number.isFinite(a.duration) ? a.duration : 0); };
    const end = () => ended.current?.();
    a.addEventListener("timeupdate", tick); a.addEventListener("loadedmetadata", tick); a.addEventListener("ended", end);
    return () => { a.removeEventListener("timeupdate", tick); a.removeEventListener("loadedmetadata", tick); a.removeEventListener("ended", end); };
  }, []);
  useEffect(() => () => { audio.current?.pause(); Object.values(layers.current).forEach((l) => l.stop()); layers.current = {}; Object.values(loops.current).forEach((a) => a.pause()); loops.current = {}; ctx.current?.close().catch(() => {}); }, []);
  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    a.volume = vol;
    if (!src) { a.pause(); return; }
    const abs = new URL(src, window.location.href).href;
    const changed = a.src !== abs;
    if (changed) a.src = abs;
    if (!media.on) { a.pause(); if (changed || Math.abs(a.currentTime - media.pos) > 1.5) { try { a.currentTime = media.pos; } catch { /* ainda sem metadados */ } setPos(media.pos); } return; }
    const target = media.pos + Math.max(0, (Date.now() - media.at) / 1000);
    const seek = () => { if (changed || Math.abs(a.currentTime - target) > 2.5) { try { a.currentTime = target; } catch { /* ainda sem metadados */ } } };
    if (a.readyState >= 1) seek(); else a.addEventListener("loadedmetadata", seek, { once: true });
    a.play().then(() => setBlocked(false)).catch((e: Error) => { if (e.name === "NotAllowedError") setBlocked(true); });
  }, [src, media.on, media.at, media.pos, vol, unlocked]);

  // atmosfera
  const ambState = JSON.stringify(media.amb);
  useEffect(() => {
    const anyOn = Object.values(media.amb).some((x) => x.on);
    if (!anyOn && !ctx.current) return;
    try { ctx.current ??= new AudioContext(); } catch { return; }
    const c = ctx.current!;
    if (c.state === "suspended") c.resume().catch(() => {});
    for (const [id] of AMBS) {
      const st = media.amb[id];
      if (st?.on) {
        const l = (layers.current[id] ??= ambLayer(c, id, c.destination));
        l.gain.gain.setTargetAtTime((st.vol / 100) * vol * 0.5, c.currentTime, 0.3);
      } else if (layers.current[id]) {
        const l = layers.current[id]; delete layers.current[id];
        l.gain.gain.setTargetAtTime(0, c.currentTime, 0.2); setTimeout(() => l.stop(), 900);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ambState, vol, unlocked]);

  // atmosferas enviadas pelo mestre: arquivos de áudio em loop, cada um com o seu volume
  const ambsKey = JSON.stringify(media.ambs ?? []);
  useEffect(() => {
    const want = new Map((media.ambs ?? []).map((s) => [ambKey(s.url), s.url]));
    for (const [id, a] of Object.entries(loops.current)) if (!want.has(id) || !media.amb[id]?.on) { a.pause(); delete loops.current[id]; }
    for (const [id, url] of want) {
      const st = media.amb[id];
      if (!st?.on) continue;
      const a = (loops.current[id] ??= Object.assign(new Audio(url), { loop: true }));
      a.volume = Math.max(0, Math.min(1, (st.vol / 100) * vol));
      if (a.paused) a.play().then(() => setBlocked(false)).catch((e: Error) => { if (e.name === "NotAllowedError") setBlocked(true); });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ambState, ambsKey, vol, unlocked]);

  // efeitos: tocam uma vez por cima de tudo
  useEffect(() => {
    if (!sfxSignal) return;
    const a = new Audio(sfxSignal.url); a.volume = vol; a.play().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sfxSignal]);

  return { blocked, pos, dur, current: () => audio.current?.currentTime || 0 };
}
