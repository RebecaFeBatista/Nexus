// Criador de tokens: catálogo de peças (public/img/tokens/manifest.json) e as regras de encaixe. Roda no navegador.
export type Slot = "molde" | "pose" | "braco" | "cara" | "cabelo" | "barba" | "cima" | "longo" | "estampa" | "baixo" | "pes" | "rosto" | "cabeca" | "joia" | "corpo" | "arma" | "equip" | "marca" | "tatuagem" | "olhos" | "sobrancelha" | "expressao" | "tras" | "costas";
/** Grupo de peças do catálogo. Cada item é [índice do arquivo, largura px, altura px, x, y, largura no palco]: onde a peça nasce, calculado por scripts/tokens/fit.mjs. */
export type Group = { set: "base" | "pe" | "caido"; cat: string; label: string; slot: Slot; dir: string; items: Item[]; /** Itens sem cor, que aceitam o tom de pele escolhido. Sem a lista, vale para todo corpo-base. */ plain?: number[]; /** Peças que vêm prontas em cada tom de pele: o tom (índice em Manifest.tones) de cada item, na ordem de `items`, em blocos de quatro. */ tone?: number[]; /** Só no cabelo do conjunto pronto: pasta do grupo com a parte que fica atrás do corpo (mesmo índice). */ back?: string; /** Grupo que não aparece no catálogo (entra junto com outro). */ hidden?: boolean };
export type Item = [number, number, number, number, number, number];
/** `tones` são as tintas que deixam o corpo cinza nos quatro tons de pele dos rostos do kit. */
export type Manifest = { cats: string[]; groups: Group[]; tones?: string[] };
/** Uma peça colocada no palco. x e y são o centro, em unidades do palco; s multiplica o tamanho natural. */
export type Layer = { id: string; src: string; name: string; slot: Slot; w: number; h: number; x: number; y: number; s: number; r: number; flip: boolean; hue: number; light: number; tint: string | null };

export const STAGE = { w: 600, h: 800 };
/** Ordem de empilhamento: quanto maior, mais na frente. */
const RANK: Record<Slot, number> = { molde: 0, pose: 8, braco: 8, tatuagem: 2, pes: 3, baixo: 4, cima: 5, estampa: 6, longo: 7, corpo: 8, joia: 8, cara: 9, marca: 10, barba: 11, rosto: 12, cabelo: 13, cabeca: 14, arma: 15, equip: 15, olhos: 10, sobrancelha: 10, expressao: 10, tras: -1, costas: -1 };
export const SLOT_NAME: Record<Slot, string> = { molde: "Corpo", pose: "Pose de braço", braco: "Braço", cara: "Rosto", cabelo: "Cabelo", barba: "Barba", cima: "Roupa de cima", longo: "Roupa longa", estampa: "Estampa", baixo: "Roupa de baixo", pes: "Calçado", rosto: "Acessório do rosto", cabeca: "Acessório da cabeça", joia: "Bijuteria", corpo: "Acessório do corpo", arma: "Arma", equip: "Equipamento", marca: "Cicatriz", tatuagem: "Tatuagem", olhos: "Olhos", sobrancelha: "Sobrancelhas", expressao: "Expressão", tras: "Cabelo (atrás)", costas: "Nas costas" };
/** L e R são os braços inteiros (L = à esquerda de quem olha); r é só o antebraço direito, para poses que aproveitam o ombro do corpo. */
export type Arm = "L" | "R" | "r";
/** Região de cada braço do corpo-base no palco (L = à esquerda de quem olha). Quando entra uma pose de braço, essa região é apagada do corpo e da roupa de cima, para o braço novo não ficar por cima do antigo. */
export const ARM: Record<Arm, [number, number][]> = {
  L: [[146, 292], [204, 284], [226, 330], [222, 400], [233, 452], [226, 520], [222, 610], [150, 610], [140, 480]],
  R: [[396, 288], [520, 292], [520, 700], [392, 700], [397, 560], [406, 480], [398, 425], [411, 360]],
  r: [[404, 478], [520, 462], [520, 700], [392, 700], [397, 560]],
};
/** Que braços cada pose substitui, pelo nome da pasta do grupo. */
const POSE_ARMS: [RegExp, Arm[]][] = [[/poses-joinha|braco-robotico/, ["L"]], [/poses-(mao-erguida|paz-e-amor)/, ["R"]], [/poses-mao-na-cintura/, ["r"]], [/poses-(punhos-erguidos|segurando-)/, ["L", "R"]]];
/** Duas poses disputam o mesmo lado do corpo? */
export const sameSide = (a: Arm[], b: Arm[]) => a.some((x) => b.some((y) => x.toUpperCase() === y.toUpperCase()));
export const armsOf = (src: string): Arm[] => POSE_ARMS.find(([r]) => r.test(src))?.[1] ?? [];
/** Braços do corpo que as poses presentes mandam esconder. */
export const cutsOf = (layers: Layer[]): Arm[] => [...new Set(layers.filter((l) => l.slot === "pose" || l.slot === "braco").flatMap((l) => armsOf(l.src)))];
/** Camadas que perdem a região do braço escondido. */
export const CUTTABLE: Slot[] = ["molde", "cima", "longo"];
/** Tons de pele para tingir o corpo-base, que vem em branco. */
export const SKIN = ["#F0C7A8", "#E0A87E", "#B07A5B", "#6B4A3B", "#3F2B23"];

const uid = () => Math.random().toString(36).slice(2, 9);
export const srcOf = (g: Group, i: number) => `/img/tokens/${g.dir}/${i}.webp`;

/** Nova camada para a peça, já no lugar e tamanho em que ela encaixa no corpo. */
export function newLayer(g: Group, item: Item, skin: string | null): Layer {
  const [i, w, h, x, y, sw] = item;
  return { id: uid(), src: srcOf(g, i), name: SLOT_NAME[g.slot], slot: g.slot, w, h, x, y, s: sw / w, r: 0, flip: false, hue: 0, light: 100, tint: (g.plain ? g.plain.includes(i) : g.slot === "molde") ? skin : null };
}
/** Põe a camada na pilha na altura certa para o tipo (cabelo por cima do rosto, arma por cima de tudo…). */
export function place(layers: Layer[], l: Layer): Layer[] {
  let at = layers.length;
  while (at > 0 && RANK[layers[at - 1].slot] > RANK[l.slot]) at--;
  return [...layers.slice(0, at), l, ...layers.slice(at)];
}
/** Troca a peça `old` por `l`. A nova entra no encaixe dela, levando junto o giro, o espelho e a cor da anterior. */
export function swap(layers: Layer[], old: Layer, l: Layer): Layer[] {
  return layers.map((x) => (x === old ? { ...l, r: old.r, flip: old.flip, hue: old.hue, light: old.light, tint: l.tint ? old.tint ?? l.tint : null } : x));
}
/** Tipos de peça que só fazem sentido uma vez no token: escolher outra troca a que já está. */
export const SINGLE: Slot[] = ["molde", "cara", "cabelo", "barba", "baixo", "pes", "olhos", "sobrancelha", "expressao", "costas"];
export const filterOf = (l: Layer) => (l.hue || l.light !== 100 ? `hue-rotate(${l.hue}deg) brightness(${l.light}%)` : "none");

const imgs = new Map<string, Promise<HTMLImageElement>>();
export const loadImg = (src: string) => {
  if (!imgs.has(src)) imgs.set(src, new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error("Não foi possível carregar uma peça.")); im.src = src; }));
  return imgs.get(src)!;
};
/** A peça tingida (multiplica a cor, mantendo o traço e a transparência), como canvas. */
export function tinted(im: HTMLImageElement, color: string): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = im.naturalWidth; c.height = im.naturalHeight;
  const x = c.getContext("2d")!;
  x.drawImage(im, 0, 0); x.globalCompositeOperation = "multiply"; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = "destination-in"; x.drawImage(im, 0, 0);
  return c;
}
const alphas = new Map<string, { w: number; h: number; a: Uint8ClampedArray }>();
/** Transparência da peça numa miniatura (para saber se o clique pegou nela ou no vazio em volta). */
async function alphaOf(src: string) {
  if (!alphas.has(src)) {
    const im = await loadImg(src), k = Math.min(1, 96 / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
    const x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(im, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height).data, a = new Uint8ClampedArray(c.width * c.height);
    for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
    alphas.set(src, { w: c.width, h: c.height, a });
  }
  return alphas.get(src)!;
}
export const warmAlpha = (src: string) => void alphaOf(src).catch(() => {});
/** Camada mais à frente que tem tinta no ponto (px, py) do palco; null se o clique caiu no vazio. */
export function hit(layers: Layer[], px: number, py: number): Layer | null {
  for (let i = layers.length - 1; i >= 0; i--) {
    const l = layers[i], t = (-l.r * Math.PI) / 180, dx = px - l.x, dy = py - l.y;
    let u = (dx * Math.cos(t) - dy * Math.sin(t)) / (l.w * l.s) + 0.5; const v = (dx * Math.sin(t) + dy * Math.cos(t)) / (l.h * l.s) + 0.5;
    if (l.flip) u = 1 - u;
    if (u < 0 || u > 1 || v < 0 || v > 1) continue;
    const m = alphas.get(l.src);
    if (!m) return l;
    // um pouco de folga em volta do ponto, para peças finas (colar, cicatriz) não escaparem do clique
    const cx = Math.min(m.w - 1, Math.floor(u * m.w)), cy = Math.min(m.h - 1, Math.floor(v * m.h));
    for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) { const x = cx + ox, y = cy + oy; if (x >= 0 && y >= 0 && x < m.w && y < m.h && m.a[y * m.w + x] > 24) return l; }
  }
  return null;
}

/** Roupas que escondem o corpo que sobra para fora delas, e para que lados: e(squerda), d(ireita), c(ima), b(aixo). O calçado toma o lugar do pé inteiro; a calça só nas laterais, para não comer o pé descalço abaixo da barra.
 *  Em maiúscula, o lado só vale quando a sobra é o contorno de fora do personagem (o braço ao lado da manga): pele entre a roupa e o braço, como a lateral do tronco numa regata, fica. */
const HIDES: Partial<Record<Slot, string>> = { pes: "edcb", cima: "ED", longo: "ED", baixo: "ed" };
/** Roupas em que a sobra só some no lado de fora da própria peça: o vão entre as duas pernas de uma calça ou bermuda continua mostrando o corpo. */
const OUTSIDE: Slot[] = ["baixo"];
/** Até que largura (em unidades do palco) uma sobra de corpo ao lado da roupa é considerada "vazando" e some. Mais que isso é corpo à mostra de propósito (ombro numa regata, antebraço abaixo da manga). */
const LEAK = 22;
/** Sobra fina o bastante para sumir mesmo com mais corpo além dela (a lateral do tronco escapando de uma camisa justa, com o braço ao lado). */
const SLIM = 14;
/** Muda quando muda algo que afeta o corpo escondido pela roupa (as peças envolvidas e onde estão). */
export const veilKey = (layers: Layer[]) => layers.filter((l) => l.slot === "molde" || HIDES[l.slot]).map((l) => [l.src, l.x, l.y, l.s, l.r, l.flip].join(",")).join("|");
/** O que a roupa esconde do corpo: `hide` é opaco nos pontos do corpo que somem; `edge` é o traço que fecha o contorno onde o corpo foi afinado à vista (logo abaixo de uma manga, por exemplo). */
export type Veil = { hide: HTMLCanvasElement; edge: HTMLCanvasElement | null };
/** Onde o corpo vaza para fora da roupa (a beirada do braço ao lado da manga, o pé em volta do sapato). null se não há o que esconder.
 *  Regra: em cada linha e coluna, se a borda da roupa cai em cima do corpo e o corpo continua para fora dela só por um trecho curto até acabar, esse trecho some.
 *  Pele cercada pela própria roupa (um decote) nunca some; nem sobra maior que o trecho de roupa ao lado (a perna abaixo da barra arredondada de uma bermuda).
 *  Abaixo da roupa o corte não termina num degrau: vai afinando até sumir, e ganha traço. Calçado vazado (chinelo, sandália) não esconde o pé. */
// Desligado a pedido: esconder o corpo sob a roupa deixava as peças esquisitas. Ligue aqui para voltar.
const VEIL = false;
export async function hideMask(layers: Layer[]): Promise<Veil | null> {
  if (!VEIL) return null;
  const bodies = layers.filter((l) => l.slot === "molde"), covers = layers.filter((l) => HIDES[l.slot]);
  if (!bodies.length || !covers.length) return null;
  const W = STAGE.w, H = STAGE.h, c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d", { willReadFrequently: true })!;
  const alpha = async (ls: Layer[]) => {
    x.clearRect(0, 0, W, H);
    for (const l of ls) { const im = await loadImg(l.src), w = l.w * l.s, h = l.h * l.s; x.save(); x.translate(l.x, l.y); x.rotate((l.r * Math.PI) / 180); x.scale(l.flip ? -1 : 1, 1); x.drawImage(im, -w / 2, -h / 2, w, h); x.restore(); }
    const d = x.getImageData(0, 0, W, H).data, a = new Uint8Array(W * H);
    for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
    return a;
  };
  const B = await alpha(bodies), M = new Uint8Array(W * H), worn = new Uint8Array(W * H); let any = false;
  for (const g of covers) {
    const G = await alpha([g]), sides = HIDES[g.slot]!, low = sides.toLowerCase(), outer = sides !== low, inner = OUTSIDE.includes(g.slot);
    for (let i = 0; i < G.length; i++) if (G[i] > 100) worn[i] = 1;
    if (g.slot === "pes") {
      // calçado vazado: pouca tinta dentro do próprio contorno (as tiras do chinelo em volta do pé)
      let ink = 0, span = 0;
      for (let y = 0; y < H; y++) { let last = -99, from = -1; for (let i = 0; i <= W; i++) { const on = i < W && G[y * W + i] > 100; if (on) { ink++; if (i - last > 45) { if (from >= 0) span += last - from + 1; from = i; } last = i; } } if (from >= 0) span += last - from + 1; }
      if (!span || ink / span < 0.6) continue;
    }
    // sobras escondidas nas laterais, por linha: [começo do corpo, tamanho, lado], para o corte continuar afinando abaixo da roupa
    const cuts: [number, number, number][][] = Array.from({ length: H }, () => []);
    // percorre cada linha (ou coluna) achando os trechos cobertos pela roupa e olhando o corpo logo antes e logo depois
    const pass = (n: number, lines: number, at: (line: number, i: number) => number, before: boolean, after: boolean, rows: boolean) => {
      // há mais corpo (ou mais desta roupa) daqui para fora, nesta linha?
      const more = (ln: number, from: number, step: number, of: Uint8Array, min: number) => { for (let q = from; q >= 0 && q < n; q += step) if (of[at(ln, q)] > min) return true; return false; };
      const ok = (ln: number, len: number, run: number, k: number, step: number) => len > 0 && len <= LEAK && run >= len * 1.5 && (k < 0 || k >= n || G[at(ln, k)] <= 100) && !(outer && len > SLIM && more(ln, k, step, B, 8)) && !(inner && more(ln, k, step, G, 100));
      for (let ln = 0; ln < lines; ln++) for (let i = 0; i < n; i++) {
        if (G[at(ln, i)] <= 100) continue;
        let j = i; while (j + 1 < n && G[at(ln, j + 1)] > 100) j++;
        if (before && B[at(ln, i)] > 8) { let k = i - 1; while (k >= 0 && B[at(ln, k)] > 8 && G[at(ln, k)] <= 100) k--; if (ok(ln, i - 1 - k, j - i + 1, k, -1)) { for (let q = Math.max(0, k - 1); q < Math.min(n, i + 2); q++) M[at(ln, q)] = 255; any = true; if (rows) cuts[ln].push([k + 1, i - 1 - k, -1]); } }
        if (after && B[at(ln, j)] > 8) { let k = j + 1; while (k < n && B[at(ln, k)] > 8 && G[at(ln, k)] <= 100) k++; if (ok(ln, k - 1 - j, j - i + 1, k, 1)) { for (let q = Math.max(0, j - 1); q < Math.min(n, k + 2); q++) M[at(ln, q)] = 255; any = true; if (rows) cuts[ln].push([k - 1, k - 1 - j, 1]); } }
        i = j;
      }
    };
    pass(W, H, (y, i) => y * W + i, low.includes("e"), low.includes("d"), true);
    pass(H, W, (col, i) => i * W + col, low.includes("c"), low.includes("b"), false);
    if (g.slot === "pes") continue;
    // abaixo da última linha da roupa o corte segue a borda do corpo e afina até sumir, em vez de terminar num degrau
    for (let y = 1; y < H; y++) for (const [x0, len, side] of cuts[y - 1]) {
      if (cuts[y].some((t) => t[2] === side && Math.abs(t[0] - x0) < 10)) continue;
      const left = len - 1.1; if (left < 1) continue;
      // a borda de fora do corpo nesta linha, perto de onde estava na linha de cima
      let xb = -1; for (let d = 0; d <= 6 && xb < 0; d++) for (const q of [x0 - side * d, x0 + side * d]) if (q >= 0 && q < W && B[y * W + q] > 8 && (q + side < 0 || q + side >= W || B[y * W + q + side] <= 8)) { xb = q; break; }
      if (xb < 0) continue;
      for (let q = -2; q < left; q++) { const px = xb - side * q; if (px >= 0 && px < W && !worn[y * W + px]) M[y * W + px] = 255; }
      cuts[y].push([xb, left, side]);
    }
  }
  if (!any) return null;
  const put = (a: Uint8Array, rgb: number) => { const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const cx = cv.getContext("2d")!, im = cx.createImageData(W, H); for (let i = 0; i < a.length; i++) { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = rgb; im.data[i * 4 + 3] = a[i]; } cx.putImageData(im, 0, 0); return cv; };
  // traço no corpo que sobrou encostado num corte à vista (fora de qualquer roupa)
  const E = new Uint8Array(W * H); let edged = false;
  for (let y = 1; y < H - 1; y++) for (let i = 1; i < W - 1; i++) { const p = y * W + i; if (B[p] > 128 && !M[p] && !worn[p] && ((M[p - 1] && !worn[p - 1]) || (M[p + 1] && !worn[p + 1]))) { E[p] = 230; edged = true; } }
  return { hide: put(M, 0), edge: edged ? put(E, 22) : null };
}
/** A máscara de corpo escondido invertida (opaca onde o corpo fica), como imagem para o `mask-image` do palco. */
export function keepUrl(mask: HTMLCanvasElement): string {
  const c = document.createElement("canvas"); c.width = mask.width; c.height = mask.height;
  const x = c.getContext("2d")!; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = "destination-out"; x.drawImage(mask, 0, 0);
  return c.toDataURL();
}

export type Frame = "busto" | "inteiro";
/** Desenha o token e devolve um PNG com fundo transparente. "busto" pega um quadrado do peito para cima (retrato e token de mapa); "inteiro" recorta no conteúdo, e `square` centraliza num quadrado. */
export async function render(layers: Layer[], frame: Frame, square: boolean, scale = 1.5): Promise<Blob> {
  const c = document.createElement("canvas"); c.width = STAGE.w * scale; c.height = STAGE.h * scale;
  const main = c.getContext("2d")!, cuts = cutsOf(layers), veil = await hideMask(layers);
  for (const l of layers) {
    const im = await loadImg(l.src), pic = l.tint ? tinted(im, l.tint) : im;
    // camada com braço escondido é desenhada à parte, perde a região do braço e só então entra no token
    const cut = cuts.length > 0 && CUTTABLE.includes(l.slot), hid = !!veil && l.slot === "molde", off = cut || hid, tmp = off ? document.createElement("canvas") : c;
    if (off) { tmp.width = c.width; tmp.height = c.height; }
    const x = off ? tmp.getContext("2d")! : main;
    x.save(); x.translate(l.x * scale, l.y * scale); x.rotate((l.r * Math.PI) / 180); x.scale(l.flip ? -1 : 1, 1);
    x.filter = filterOf(l);
    const w = l.w * l.s * scale, h = l.h * l.s * scale;
    x.drawImage(pic, -w / 2, -h / 2, w, h); x.restore();
    if (off) {
      x.globalCompositeOperation = "destination-out";
      // corpo que vaza para fora da roupa
      if (hid) x.drawImage(veil!.hide, 0, 0, c.width, c.height);
      if (cut) for (const a of cuts) { x.beginPath(); ARM[a].forEach(([px, py], n) => (n ? x.lineTo(px * scale, py * scale) : x.moveTo(px * scale, py * scale))); x.closePath(); x.fill(); }
      main.drawImage(tmp, 0, 0);
      if (hid && veil!.edge) main.drawImage(veil!.edge, 0, 0, c.width, c.height);
    }
  }
  const x = main;
  const d = x.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let py = 0; py < c.height; py++) for (let px = 0; px < c.width; px++) if (d[(py * c.width + px) * 4 + 3] > 8) { if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; }
  if (x1 < 0) throw new Error("O token está vazio. Coloque pelo menos uma peça.");
  const pad = 8, bw = x1 - x0 + 1, bh = y1 - y0 + 1, o = document.createElement("canvas");
  let sx = x0 - pad, sy = y0 - pad;
  if (frame === "busto") {
    // centraliza na cabeça (rosto, ou o corpo se não houver rosto), não no conjunto: uma arma na mão não pode puxar o retrato para o lado
    const head = layers.find((l) => l.slot === "cara") ?? layers.find((l) => l.slot === "molde");
    const side = Math.round(bh * 0.44) + pad; o.width = o.height = side; sx = Math.round((head ? head.x * scale : (x0 + x1) / 2) - side / 2);
  }
  else if (square) { const side = Math.max(bw, bh) + pad * 2; o.width = o.height = side; sx = Math.round((x0 + x1) / 2 - side / 2); sy = Math.round((y0 + y1) / 2 - side / 2); }
  else { o.width = bw + pad * 2; o.height = bh + pad * 2; }
  o.getContext("2d")!.drawImage(c, -sx, -sy);
  return await new Promise((ok, no) => o.toBlob((b) => (b ? ok(b) : no(new Error("Não foi possível gerar a imagem."))), "image/png"));
}
