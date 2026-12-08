# Escudo do mestre — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** dar ao mestre um painel com PV, PE e SAN de todos os jogadores, com ajuste rápido.

**Architecture:** só cliente. O painel esquerdo do mestre (`CombatPanel`) ganha a troca Combate | Escudo; o Escudo lê `v.members[].sheet` e chama a ação existente `res`. A conta do ajuste digitado fica em um módulo puro testável.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript; testes com `node:test` (Node 24 importa `.ts` direto).

**Spec:** `docs/superpowers/specs/2026-12-08-escudo-do-mestre-design.md`

## Global Constraints

- Nenhuma mudança em `src/lib/mesa.ts` nem em rotas de API.
- Textos em português; estilos inline no padrão de `MasterPanels.tsx` (`FONT`, `SHADOW`, variáveis `--color-*`).
- Só o mestre vê o Escudo.
- Checagem de tipos: `npx tsc --noEmit 2>&1 | grep -v "^.next/"` sem saída.

## Review Focus

- Entrada inválida no campo ("abc", vazio, "--3"): nada é enviado e o valor não muda.
- Ajuste que passa do limite ("-99" com PV 5, "+99"): fica em 0 ou no máximo.
- Máximo 0 (ficha sem classe): barra vazia, sem divisão por zero, sem vermelho/“caído” enganoso além de PV 0.
- Membro sem ficha: linha apagada, sem botões.
- Jogador sem token no mapa: sem condições, sem erro.

---

### Task 1: conta do ajuste (`src/lib/escudo.ts`)

**Files:**
- Create: `src/lib/escudo.ts`
- Test: `scripts/test-escudo.mjs`

**Interfaces:**
- Produces: `applyInput(text: string, cur: number, max: number): number | null` — `null` se o texto não for número; "+n"/"-n" são relativos, "n" é absoluto; resultado inteiro limitado a `0..max`.
- Produces: `barState(cur: number, max: number): { pct: number; low: boolean }` — `pct` 0..100 (0 se `max <= 0`); `low` quando `max > 0 && cur <= max * 0.25`.

- [ ] **Step 1: teste que falha** em `scripts/test-escudo.mjs` (`node:test`, `assert/strict`, `import("../src/lib/escudo.ts")`):
  - `applyInput("12", 5, 24) === 12`; `applyInput("-7", 18, 24) === 11`; `applyInput("+3", 18, 24) === 21`
  - `applyInput("-99", 5, 24) === 0`; `applyInput("+99", 5, 24) === 24`; `applyInput("40", 5, 24) === 24`
  - `applyInput(" 7 ", 5, 24) === 7`; `applyInput("abc", 5, 24) === null`; `applyInput("", 5, 24) === null`; `applyInput("--3", 5, 24) === null`; `applyInput("3.7", 5, 24) === null`
  - `barState(6, 24)` → `{ pct: 25, low: true }`; `barState(7, 24).low === false`; `barState(0, 0)` → `{ pct: 0, low: false }`; `barState(30, 24).pct === 100`
- [ ] **Step 2:** `node scripts/test-escudo.mjs` → falha (módulo não existe).
- [ ] **Step 3:** implementar as duas funções (aceitar só `/^[+-]?\d+$/` depois de `trim`).
- [ ] **Step 4:** `node scripts/test-escudo.mjs` → todos passam.

### Task 2: painel Escudo em `MasterPanels.tsx`

**Files:**
- Modify: `src/app/mesa/[id]/MasterPanels.tsx` (componente `CombatPanel` e novo `ShieldList`)
- Modify: `src/app/mesa/[id]/MesaClient.tsx:397` (passar `onMemberSheet`)

**Interfaces:**
- Consumes: `applyInput`, `barState` (Task 1); `compute` de `@/lib/rules`; ação `act("res", { sheetId, k, v })`.
- Produces: `CombatPanel` aceita a prop nova `onMemberSheet: (userId: number) => void`.

- [ ] **Step 1:** em `CombatPanel`, estado `mode: "combate" | "escudo"` (inicial "combate"). Painel aberto: seletor `role="tablist"` "Combate | Escudo" no lugar do título; o conteúdo atual só aparece em "combate". Recolhido: botão extra na trilha, `aria-label="Abrir escudo do mestre"`, que faz `setMode("escudo"); setOpen(true)`.
- [ ] **Step 2:** `ShieldList({ v, act, onMemberSheet })`: uma linha por `v.members`; com ficha → retrato (`Avatar` + `portraitUrl`), nome clicável (`onMemberSheet(userId)`), `classe · NEX n%`, `DEF` (de `compute(sheet.full).defesa` quando `full` existe), ponto de online, três barras PV/PE/SAN com `− valor/máx +`; valor clicável vira `<input>` (Enter aplica via `applyInput`, Esc/blur cancela); vermelho (`var(--color-danger, #c0392b)`) quando `barState().low`; etiqueta "caído" se PV 0 e máx > 0; condições = `rings` do token `kind === "pc" && userId === m.userId`. Sem ficha → linha apagada "sem ficha". Lista vazia → "Nenhum jogador na mesa ainda."
- [ ] **Step 3:** em `MesaClient.tsx`, `onMemberSheet` abre a ficha do membro pelo mesmo caminho que `openToken` usa para um token de jogador (ler `openToken` na linha ~135 e reutilizar o setter que ele usa).
- [ ] **Step 4:** `npx tsc --noEmit 2>&1 | grep -v "^.next/"` → sem saída.
- [ ] **Step 5:** verificação no navegador (servidor local com o banco de teste, sessão do mestre): abrir Escudo, ver o jogador com ficha, clicar `−` em PV e conferir que o número cai 1 e persiste após recarregar; digitar "+3"; conferir que o jogador (outra sessão) não vê o Escudo.
