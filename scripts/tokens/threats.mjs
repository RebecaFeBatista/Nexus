// node threats.mjs <pasta tokens extraída> <projeto>: converte os tokens novos das ameaças para webp (altura 640)
import fs from "fs"; import path from "path"; import { createRequire } from "module";
const [src, P] = process.argv.slice(2); const sharp = createRequire(P + "/package.json")("sharp");
const slug = n => n.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const ALIAS = { "dama-de-carnoe": "dama-de-sangue", "diabo": "o-diabo", "deus-da-morte": "o-deus-da-morte", "kerberus": "kerberos", "ciborgue-por-andrew": "ciborgue", "telopsia-com-espirais": "telopsia", "miniatura-enpap-x-transformado-em-desconjura3fo": "enpap-x", "carente-png": "carente" };
const files = []; const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else files.push(p); } }; walk(src);
const pick = new Map(), skipped = [];
for (const f of files.sort()) { let s = slug(path.basename(f).replace(/\.[a-z]+$/i, "")); s = ALIAS[s] || s;
  if (/-\d$/.test(s) || /^degolificada-/.test(s)) { skipped.push(path.basename(f)); continue; }
  if (pick.has(s) && !/\.png$/i.test(f)) continue; pick.set(s, f); }
const out = P + "/public/img/ameacas/"; const done = [];
// Fundo chapado (branco ou preto): apaga a partir das bordas, só o que está ligado à borda e perto da cor do fundo.
async function cut(f) { const { data, info } = await sharp(f).rotate().ensureAlpha().raw().toBuffer({ resolveWithObject: true }); const W = info.width, H = info.height, N = W * H;
  const edge = []; for (let x = 0; x < W; x++) edge.push(x, (H - 1) * W + x); for (let y = 0; y < H; y++) edge.push(y * W, y * W + W - 1);
  if (edge.filter(i => data[i * 4 + 3] > 250).length < edge.length * 0.9) return null;
  const med = c => { const v = edge.map(i => data[i * 4 + c]).sort((a, b) => a - b); return v[v.length >> 1]; }; const bg = [med(0), med(1), med(2)];
  const lum = (bg[0] + bg[1] + bg[2]) / 3; if (lum > 40 && lum < 215) return null;
  const dist = i => Math.max(Math.abs(data[i * 4] - bg[0]), Math.abs(data[i * 4 + 1] - bg[1]), Math.abs(data[i * 4 + 2] - bg[2]));
  if (edge.filter(i => dist(i) <= 12).length < edge.length * 0.85) return null;
  const T = +(process.env.T || (lum > 128 ? 26 : 12)), gone = new Uint8Array(N), st = [];
  for (const i of edge) if (!gone[i] && dist(i) <= T) { gone[i] = 1; st.push(i); }
  while (st.length) { const i = st.pop(), x = i % W, y = (i - x) / W; for (const n of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) if (n >= 0 && !gone[n] && dist(n) <= T) { gone[n] = 1; st.push(n); } }
  // fundo branco preso entre braços e pernas: ilhas grandes de branco quase puro também saem
  if (lum > 128) { const seen = new Uint8Array(N), min = Math.max(150, N * 0.0004);
    for (let i0 = 0; i0 < N; i0++) { if (seen[i0] || gone[i0] || dist(i0) > 8) continue; const q = [i0], comp = [i0]; seen[i0] = 1;
      while (q.length) { const i = q.pop(), x = i % W, y = (i - x) / W; for (const n of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) if (n >= 0 && !seen[n] && !gone[n] && dist(n) <= 8) { seen[n] = 1; q.push(n); comp.push(n); } }
      if (comp.length >= min) for (const i of comp) gone[i] = 1; } }
  // borda: os pixels vizinhos do recorte ficam meio transparentes conforme se parecem com o fundo
  const soft = new Uint8Array(N).fill(255);
  for (let i = 0; i < N; i++) { if (gone[i]) { soft[i] = 0; continue; } const x = i % W, y = (i - x) / W; let near = false;
    for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && gone[ny * W + nx]) { near = true; break; } }
    if (near) soft[i] = Math.max(0, Math.min(255, Math.round((dist(i) - T) / (T * 3) * 255))); }
  for (let i = 0; i < N; i++) data[i * 4 + 3] = Math.min(data[i * 4 + 3], soft[i]);
  return sharp(data, { raw: info }).png().toBuffer(); }
// Fumaça escura sobre branco: o branco vira transparência proporcional (sem halo)
async function fade(f) { const { data, info } = await sharp(f).rotate().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let k = 0; k < data.length; k += 4) { const a = 1 - Math.min(data[k], data[k + 1], data[k + 2]) / 255; if (a < 0.02) { data[k + 3] = 0; continue; }
    for (let c = 0; c < 3; c++) data[k + c] = Math.max(0, Math.min(255, Math.round((data[k + c] - 255 * (1 - a)) / a))); data[k + 3] = Math.round(Math.min(1, a * 1.15) * 255); }
  return sharp(data, { raw: info }).png().toBuffer(); }
const FADE = new Set(["silhueta"]);
const cutList = [];
for (const [s, f] of pick) { const c = FADE.has(s) ? await fade(f) : await cut(f); if (c) cutList.push(s); const b = await sharp(c || f).rotate().trim().resize({ height: 640, withoutEnlargement: true }).webp({ quality: 84 }).toBuffer(); fs.writeFileSync(out + s + ".webp", b); const m = await sharp(b).metadata(); done.push(s + " " + m.width + "x" + m.height + " " + Math.round(b.length / 1024) + "K"); }
console.log(done.join("\n")); console.log("fundo removido:", cutList.length, cutList.join(", ")); console.log("ignorados:", skipped.join(", "));
