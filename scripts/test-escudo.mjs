import test from "node:test";
import assert from "node:assert/strict";
const { applyInput, barState } = await import("../src/lib/escudo.ts");

test("valor absoluto e ajuste relativo", () => {
  assert.equal(applyInput("12", 5, 24), 12);
  assert.equal(applyInput("-7", 18, 24), 11);
  assert.equal(applyInput("+3", 18, 24), 21);
  assert.equal(applyInput(" 7 ", 5, 24), 7);
});
test("fica dentro de 0..máximo", () => {
  assert.equal(applyInput("-99", 5, 24), 0);
  assert.equal(applyInput("+99", 5, 24), 24);
  assert.equal(applyInput("40", 5, 24), 24);
});
test("texto inválido não vira número", () => {
  for (const t of ["abc", "", "--3", "3.7", "+", "1 2"]) assert.equal(applyInput(t, 5, 24), null, t);
});
test("estado da barra", () => {
  assert.deepEqual(barState(6, 24), { pct: 25, low: true });
  assert.equal(barState(7, 24).low, false);
  assert.deepEqual(barState(0, 0), { pct: 0, low: false });
  assert.equal(barState(30, 24).pct, 100);
});
