import test from "node:test";
import assert from "node:assert/strict";
const { levelAt, fogShows, cleanOp, rotateOp, levelOf } = await import("../src/lib/fog.ts");

const stroke = (extra = {}) => cleanOp({ s: "b", pts: [10, 50, 90, 50], r: 5, k: 2, a: 0.5, ...extra });

test("sem névoa tudo aparece; névoa vazia cobre tudo", () => {
  assert.equal(levelAt(undefined, 5, 5), 1);
  assert.equal(levelAt([], 5, 5), 0);
});
test("formas antigas: revela e cobre de novo", () => {
  const ops = [{ x: 10, y: 10, w: 20, h: 20 }];
  assert.equal(levelAt(ops, 15, 15), 1);
  assert.equal(levelAt(ops, 50, 50), 0);
  assert.equal(levelAt([...ops, { x: 12, y: 12, w: 5, h: 5, hide: true }], 15, 15), 0);
  assert.equal(levelOf({ x: 0, y: 0, w: 1, h: 1, hide: true }), 0);
});
test("passada de pincel respeita o raio e a proporção do mapa", () => {
  const o = stroke();
  assert.equal(levelAt([o], 50, 50), 0.5);
  assert.equal(levelAt([o], 50, 59), 0.5); // 5% da largura = 10% da altura com k = 2
  assert.equal(levelAt([o], 50, 61), 0);
  assert.equal(levelAt([o], 94, 50), 0.5);
  assert.equal(levelAt([o], 96, 50), 0);
});
test("token só aparece acima de 50%", () => {
  assert.equal(fogShows([stroke()], 50, 50), false);
  assert.equal(fogShows([stroke({ a: 0.75 })], 50, 50), true);
  assert.equal(fogShows([stroke({ a: 1 }), stroke({ a: 0 })], 50, 50), false);
});
test("toque único pinta um círculo", () => {
  const o = cleanOp({ s: "b", pts: [50, 50], r: 4, k: 1, a: 1 });
  assert.ok(o);
  assert.equal(levelAt([o], 53, 50), 1);
  assert.equal(levelAt([o], 55, 50), 0);
});
test("cleanOp saneia a entrada", () => {
  assert.equal(cleanOp(null), null);
  assert.equal(cleanOp({}), null);
  assert.equal(cleanOp({ s: "b", pts: ["a", "b"], r: 3, k: 1, a: 1 }), null);
  const odd = cleanOp({ s: "b", pts: [10, 10, 20, 20, 30], r: 3, k: 1, a: 1 });
  assert.equal(odd.pts.length, 4);
  const long = cleanOp({ s: "b", pts: Array.from({ length: 1000 }, (_, i) => i % 100), r: 99, k: 99, a: 0.6 });
  assert.equal(long.pts.length, 240);
  assert.equal(long.r, 15);
  assert.equal(long.k, 5);
  assert.equal(long.a, 0.5);
  assert.equal(cleanOp({ s: "b", pts: [10, 10], r: 3, k: 1, a: -4 }).a, 0);
  for (const v of Object.values(long)) if (typeof v === "number") assert.ok(Number.isFinite(v));
  assert.deepEqual(cleanOp({ x: 1, y: 2, w: 30, h: 40, hide: true }), { x: 1, y: 2, w: 30, h: 40, hide: true });
  assert.equal(cleanOp({ x: 1, y: 2, w: 0.1, h: 40 }), null);
  assert.equal(cleanOp({ s: "p", pts: [0, 0, 10, 0, 10, 10] }).s, "p");
});
test("girar mantém a passada no lugar e redonda", () => {
  const o = stroke(), g = rotateOp(o);
  assert.equal(g.k, 0.5);
  assert.equal(g.r, 10);
  // (x, y) → (100 − y, x)
  for (const [x, y] of [[50, 50], [50, 59], [50, 61], [94, 50], [96, 50], [20, 45]]) assert.equal(levelAt([g], 100 - y, x), levelAt([o], x, y), `${x},${y}`);
  const rect = rotateOp({ x: 10, y: 20, w: 30, h: 40 });
  assert.deepEqual(rect, { x: 40, y: 10, w: 40, h: 30 });
});
