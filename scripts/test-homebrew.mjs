// Testes da lógica de homebrew. Rodar: node scripts/test-homebrew.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { cleanHb, emptyHb, fromEntry, isHbKind, matches, summary, toEntry } from "../src/lib/homebrew.ts";

const L = { elements: ["Conhecimento", "Energia", "Morte", "Sangue", "Medo"], exec: ["Ação padrão", "Ação completa", "Reação"], alcance: ["Pessoal", "Toque", "Curto"], cats: ["0", "I", "II", "III", "IV"] };

test("valores inválidos caem no padrão", () => {
  const h = cleanHb({ tipo: "Inventado", circ: 9, exec: "Nunca", alcance: "Lua", cat: "X", esp: -3, alvo: "a".repeat(500) }, L);
  assert.equal(h.tipo, "Outro"); assert.equal(h.circ, 4); assert.equal(h.exec, "Ação padrão"); assert.equal(h.alcance, "Pessoal");
  assert.equal(h.cat, "0"); assert.equal(h.esp, 0); assert.equal(h.alvo.length, 200);
  assert.deepEqual(cleanHb(null, L), { ...emptyHb(L), tipo: "Outro" });
  assert.equal(cleanHb({ circ: "abc", esp: "abc" }, L).circ, 1);
  assert.equal(cleanHb({ esp: "abc" }, L).esp, 1);
});

test("habilidade vai e volta", () => {
  const e = { nome: "Golpe Sombrio", tipo: "Trilha", desc: "2 PE. Causa +1d6." };
  const r = fromEntry("habilidade", e, L);
  assert.equal(r.name, "Golpe Sombrio"); assert.equal(r.desc, "2 PE. Causa +1d6."); assert.equal(r.el, null);
  assert.deepEqual(toEntry("habilidade", r), e);
});

test("ritual vai e volta, com elemento e efeito", () => {
  const e = { nome: "Véu Rubro", el: "Sangue", circ: 2, exec: "Reação", alcance: "Curto", alvo: "1 ser", dur: "cena", resist: "Fortitude parcial", efeito: "O alvo sangra." };
  const r = fromEntry("ritual", e, L);
  assert.equal(r.el, "Sangue"); assert.equal(r.desc, "O alvo sangra.");
  assert.deepEqual(toEntry("ritual", r), e);
  assert.equal(fromEntry("ritual", { ...e, el: "Fogo" }, L).el, null);
  assert.equal(toEntry("ritual", fromEntry("ritual", { ...e, el: "Fogo" }, L)).el, "");
});

test("equipamento vai e volta", () => {
  const e = { nome: "Lâmina de Sal", cat: "II", esp: 2 };
  assert.deepEqual(toEntry("equip", fromEntry("equip", e, L)), e);
});

test("resumo de cada tipo", () => {
  assert.equal(summary("habilidade", fromEntry("habilidade", { nome: "x", tipo: "Origem", desc: "" }, L)), "Origem");
  assert.equal(summary("equip", fromEntry("equip", { nome: "x", cat: "I", esp: 1 }, L)), "Categoria I · 1 espaço");
  assert.equal(summary("ritual", fromEntry("ritual", { nome: "x", el: "Medo", circ: 3, exec: "Reação", alcance: "Toque" }, L)), "Medo · 3º círculo · Reação · Toque");
});

test("busca ignora acento e caixa; tipos", () => {
  assert.ok(matches("veu", "Véu Rubro")); assert.ok(matches("  ", "qualquer")); assert.ok(matches("sangue", "Véu", null, "Sangue"));
  assert.ok(!matches("morte", "Véu Rubro", "Sangue"));
  assert.ok(isHbKind("ritual")); assert.ok(!isHbKind("npc")); assert.ok(!isHbKind(undefined));
});
