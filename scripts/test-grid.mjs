import test from "node:test";
import assert from "node:assert/strict";
const { measure, cleanGrid, rotateGrid } = await import("../src/lib/grid.ts");

test("régua mede em quadrados e metros, respeitando a proporção", () => {
  assert.deepEqual(measure(0, 0, 50, 0, 20, 2), { q: 10, m: 15 });
  assert.deepEqual(measure(0, 0, 0, 50, 20, 2), { q: 5, m: 7.5 });
  assert.deepEqual(measure(0, 0, 15, 40, 20, 2), { q: 5, m: 7.5 });
  assert.deepEqual(measure(10, 10, 10, 10, 20, 1), { q: 0, m: 0 });
});
test("cleanGrid saneia", () => {
  assert.equal(cleanGrid(null), null);
  assert.equal(cleanGrid({ n: "x", k: 1 }), null);
  assert.deepEqual(cleanGrid({ n: 999, k: 0 }), { n: 60, k: 0.2 });
  assert.deepEqual(cleanGrid({ n: 1, k: 99 }), { n: 5, k: 5 });
  assert.deepEqual(cleanGrid({ n: 20.4, k: 1.3333 }), { n: 20, k: 1.333 });
});
test("girar mantém o tamanho do quadrado", () => {
  assert.deepEqual(rotateGrid({ n: 20, k: 2 }), { n: 10, k: 0.5 });
  let g = { n: 20, k: 1.6 };
  for (let i = 0; i < 4; i++) g = rotateGrid(g);
  assert.deepEqual(g, { n: 20, k: 1.6 });
});
