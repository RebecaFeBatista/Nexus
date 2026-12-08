import test from "node:test";
import assert from "node:assert/strict";
const { applyObjOp, objectsFor, rotateObj, hitStroke, objsInRect, COLORS, OBJ_MAX } = await import("../src/lib/objects.ts");

let seq = 0;
const id = () => "o" + ++seq;
const run = (objs, ...ops) => ops.reduce((ls, op) => applyObjOp(ls, op, id), objs);
const img = (extra = {}) => ({ t: "i", src: "/api/files/42", x: 50, y: 50, w: 20, ar: 2, k: 1.6, ...extra });
const note = (x, y, text = "pista") => ({ t: "n", x, y, text, c: COLORS[1] });
const draw = (pts = [10, 50, 90, 50], extra = {}) => ({ t: "d", pts, c: COLORS[2], w: 1, k: 1, ...extra });
const add = (obj) => ({ op: "add", obj });

test("todo objeto nasce oculto e saneado", () => {
  const ls = run([], add(img({ show: true, x: 150, w: 999, ar: 0, k: 99 })), add(note(10.04, -5, "z".repeat(200))), add(draw([1, 2, 3, 4, 5], { c: "red", w: 99, k: 0 })));
  assert.deepEqual(ls.map((o) => o.show), [false, false, false]);
  const [i, n, d] = ls;
  assert.deepEqual([i.x, i.w, i.ar, i.k, i.rot], [100, 150, 0.1, 5, 0]);
  assert.deepEqual([n.x, n.y, n.text.length, n.c], [10, 0, 80, COLORS[1]]);
  assert.deepEqual([d.pts, d.c, d.w, d.k], [[1, 2, 3, 4], COLORS[0], 5, 0.2]);
  assert.equal(new Set(ls.map((o) => o.id)).size, 3);
});
test("entrada inválida não muda nada", () => {
  const ls = run([], add(img()));
  for (const op of [null, {}, { op: "x" }, add(null), add({ t: "i", src: "https://evil/x.png", x: 1, y: 1, w: 10, ar: 1, k: 1 }), add({ t: "i", src: "/api/files/1/../2", x: 1, y: 1, w: 10, ar: 1, k: 1 }), add(note(1, 1, "   ")), add({ t: "d", pts: ["a", 1] }), add({ t: "n", x: "1", y: 1, text: "a" }),
    { op: "move", id: "nada", x: 1, y: 1 }, { op: "move", id: ls[0].id, x: "a", y: 1 }, { op: "show", id: ls[0].id, show: "sim" }, { op: "size", id: ls[0].id, w: null }, { op: "del", id: "nada" }])
    assert.equal(applyObjOp(ls, op, id), ls);
});
test("mover, redimensionar, mostrar e apagar", () => {
  let ls = run([], add(img()), add(note(10, 10)), add(draw()));
  const [i, n, d] = ls.map((o) => o.id);
  ls = run(ls, { op: "move", id: i, x: 30.26, y: 120 }, { op: "size", id: i, w: 0.1 }, { op: "move", id: n, x: 5, y: 6 }, { op: "show", id: n, show: true });
  assert.deepEqual([ls[0].x, ls[0].y, ls[0].w], [30.3, 100, 2]);
  assert.deepEqual([ls[1].x, ls[1].y, ls[1].show], [5, 6, true]);
  assert.equal(applyObjOp(ls, { op: "move", id: d, x: 1, y: 1 }, id), ls);
  assert.equal(applyObjOp(ls, { op: "size", id: n, w: 30 }, id), ls);
  ls = run(ls, { op: "del", id: i });
  assert.deepEqual(ls.map((o) => o.t), ["n", "d"]);
});
test("limite de objetos", () => {
  let ls = [];
  for (let i = 0; i < OBJ_MAX + 10; i++) ls = run(ls, add(note(1, 1)));
  assert.equal(ls.length, OBJ_MAX);
});
test("jogador só recebe o que está visível", () => {
  let ls = run([], add(img()), add(note(10, 10, "segredo")), add(note(20, 20, "aberto")));
  ls = run(ls, { op: "show", id: ls[2].id, show: true });
  assert.equal(objectsFor(ls, true), ls);
  const seen = objectsFor(ls, false);
  assert.deepEqual(seen.map((o) => o.text), ["aberto"]);
  assert.equal(JSON.stringify(seen).includes("/api/files/42"), false);
  assert.equal(JSON.stringify(seen).includes("segredo"), false);
  assert.deepEqual(objectsFor(undefined, false), []);
});
test("girar: posição acompanha e quatro giros voltam ao início", () => {
  const ls = run([], add(img({ x: 25, y: 75 })), add(note(25, 75)), add(draw([10, 20, 30, 40], { k: 1.6 })));
  const [i, n, d] = ls.map(rotateObj);
  assert.deepEqual([i.x, i.y, i.rot, i.w, i.k], [25, 25, 90, 32, 0.625]);
  assert.deepEqual([n.x, n.y], [25, 25]);
  assert.deepEqual(d.pts, [80, 10, 60, 30]);
  for (const o of ls) { let r = o; for (let j = 0; j < 4; j++) r = rotateObj(r); assert.deepEqual(r, o); }
});
test("clique acerta o traço", () => {
  const d = run([], add(draw()))[0];
  assert.equal(hitStroke(d, 50, 51, 1), true);
  assert.equal(hitStroke(d, 50, 60, 1), false);
  assert.equal(hitStroke(d, 95, 50, 1), false);
});
test("vários de uma vez: mostrar, ocultar e apagar", () => {
  let ls = run([], add(img()), add(note(10, 10)), add(draw()));
  const [i, n, d] = ls.map((o) => o.id);
  ls = run(ls, { op: "show", ids: [i, d, "nada", 7], show: true });
  assert.deepEqual(ls.map((o) => o.show), [true, false, true]);
  assert.equal(applyObjOp(ls, { op: "show", ids: [i, d], show: true }, id), ls);
  assert.equal(applyObjOp(ls, { op: "show", ids: [i], show: "sim" }, id), ls);
  assert.equal(applyObjOp(ls, { op: "del", ids: ["nada"] }, id), ls);
  assert.equal(applyObjOp(ls, { op: "move", ids: [i], x: 1, y: 1 }, id), ls);
  ls = run(ls, { op: "del", ids: [i, n] });
  assert.deepEqual(ls.map((o) => o.id), [d]);
});
test("retângulo de seleção pega o que toca", () => {
  const ls = run([], add(img({ x: 50, y: 50, w: 20, ar: 2 })), add(note(10, 10)), add(draw([80, 80, 90, 90])));
  const [i, n, d] = ls.map((o) => o.id);
  // imagem ocupa x 40..60 e, com k = 1, y 45..55
  assert.deepEqual(objsInRect(ls, 0, 0, 100, 100, 1), [i, n, d]);
  assert.deepEqual(objsInRect(ls, 58, 54, 70, 70, 1), [i]);
  assert.deepEqual(objsInRect(ls, 61, 56, 70, 70, 1), []);
  assert.deepEqual(objsInRect(ls, 15, 15, 5, 5, 1), [n]);
  assert.deepEqual(objsInRect(ls, 85, 85, 95, 95, 1), [d]);
});
