// Encaixe das peças do criador de tokens. Lê o catálogo (public/img/tokens/manifest.json), a posição original
// de cada peça no quadro do artista (meta.json) e as âncoras por tipo/grupo (fit.json), e grava no catálogo onde
// cada peça nasce no palco de 600x800: item = [arquivo, largura px, altura px, x, y, largura no palco].
// Uso: node scripts/tokens/fit.mjs [fit.json alternativo]
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const here = path.dirname(fileURLToPath(import.meta.url)), file = path.join(here, "../../public/img/tokens/manifest.json");
const man = JSON.parse(fs.readFileSync(file)), meta = JSON.parse(fs.readFileSync(path.join(here, "meta.json"))), fit = JSON.parse(fs.readFileSync(process.argv[2] ?? path.join(here, "fit.json")));
const median = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
// quadros quadrados grandes são o enquadramento padrão do kit; os demais contam cada um como um enquadramento à parte
const frame = ([W, H]) => (W === H && W >= 1000 ? "padrão" : Math.round(W / 20) * 20 + "x" + Math.round(H / 20) * 20);
for (const g of man.groups) {
  if (g.set === "base") continue; // conjunto pronto: já vem com a posição do app de origem
  const f = fit.dirs.find(([r]) => new RegExp(r).test(g.dir))?.[1] ?? fit.slots[g.slot];
  // posição de cada peça no próprio quadro, em frações da largura do quadro
  const at = g.items.map(([i]) => { const [W, H, l, t, tw, th] = meta[g.dir][i]; return { k: frame([W, H]), fx: (l + tw / 2 - W / 2) / W, fy: (t + th / 2 - H / 2) / W, fw: tw / W }; });
  const count = {}; for (const a of at) count[a.k] = (count[a.k] ?? 0) + 1;
  const main = Object.keys(count).sort((a, b) => count[b] - count[a])[0], ref = at.filter((a) => a.k === main);
  const m = { fx: median(ref.map((a) => a.fx)), fy: median(ref.map((a) => a.fy)), fw: median(ref.map((a) => a.fw)) };
  // a âncora diz onde fica e que largura tem a peça mediana; as outras do mesmo enquadramento mantêm tamanho e desvio relativos a ela
  // âncora "quadro": os moldes sombreados, as poses e os rostos foram desenhados no mesmo enquadramento, então basta
  // dizer onde o centro do quadro cai no palco (x, y) e quanto vale a largura dele (s) para tudo encaixar junto
  // `frames` dá a mesma âncora para peças do grupo que vieram em outro enquadramento (recortes menores, por exemplo)
  if (f.s) { g.items = g.items.map(([i, w, h], n) => { const o = at[n].k === main ? f : f.frames?.[at[n].k], a = o ? at[n] : m, q = o ?? f; return [i, w, h, Math.round(q.x + a.fx * q.s), Math.round(q.y + a.fy * q.s), Math.round(a.fw * q.s)]; }); continue; }
  const s = f.w / m.fw;
  g.items = g.items.map(([i, w, h], n) => { const a = at[n].k === main ? at[n] : m; return [i, w, h, Math.round(f.cx + (a.fx - m.fx) * s), Math.round(f.cy + (a.fy - m.fy) * s), Math.round(a.fw * s)]; });
}

// Tons de pele. O corpo sombreado vem em cinza e em quatro tons; a razão entre a cor média de cada tom e a do cinza
// é a tinta que, multiplicada sobre o cinza, reproduz aquele tom. Cada rosto ganha o índice do tom mais parecido,
// para o editor pintar o corpo sozinho quando o rosto é escolhido.
const { createRequire } = await import("node:module"); const sharp = createRequire(import.meta.url)("sharp");
const mean = async (g, i, part) => { const { data, info } = await sharp(path.join(here, "../../public/img/tokens", g.dir, i + ".webp")).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); const c = [0, 0, 0]; let n = 0;
  const [y0, y1] = part === "corpo" ? [info.height * 0.45, info.height * 0.8] : [info.height * 0.25, info.height * 0.9];
  for (let y = Math.floor(y0); y < y1; y++) for (let x = 0; x < info.width; x++) { const k = (y * info.width + x) * 4, lum = data[k] + data[k + 1] + data[k + 2]; if (data[k + 3] > 200 && lum > 90) { c[0] += data[k]; c[1] += data[k + 1]; c[2] += data[k + 2]; n++; } }
  return c.map((v) => v / n); };
const body = man.groups.find((g) => g.dir === "pe/corpo/sombreado-masculino");
if (body) {
  const grey = await mean(body, body.plain[0], "corpo"), cols = [];
  for (const [i] of body.items.slice(body.plain[0] + 1, body.plain[0] + 5)) cols.push(await mean(body, i, "corpo"));
  cols.sort((a, b) => b[0] + b[1] + b[2] - (a[0] + a[1] + a[2]));
  man.tones = cols.map((c) => "#" + c.map((v, k) => Math.min(255, Math.round((v / grey[k]) * 255)).toString(16).padStart(2, "0")).join(""));
  for (const g of man.groups.filter((g) => g.slot === "cara" && g.set !== "base")) {
    delete g.tone;
    // os rostos vêm em blocos de quatro (o mesmo rosto nos quatro tons): dentro do bloco, do mais claro ao mais escuro
    if (g.set !== "pe" || g.items.length % 4) continue;
    const lum = []; for (const [i] of g.items) { const m = await mean(g, i, "rosto"); lum.push(m[0] + m[1] + m[2]); }
    g.tone = lum.map((v, n) => { const blk = lum.slice(n - (n % 4), n - (n % 4) + 4); return blk.filter((o) => o > v).length; });
    console.log(g.dir, "tons:", g.tone.join(""));
  }
  console.log("tintas:", man.tones.join(" "));
}
fs.writeFileSync(file, JSON.stringify(man));
console.log(man.groups.length, "grupos encaixados");
