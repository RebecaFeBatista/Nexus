# Grade, régua e ping — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** grade padrão, régua local e ping compartilhado no mapa da mesa.

**Architecture:** contas em módulo puro `src/lib/grid.ts`; grade e ping entram em `state.scene` (`grids`, `ping`) pelas ações `scene` (mestre) e `ping` (qualquer participante); `MapBoard.tsx` desenha a grade em CSS, a régua em SVG e o ping como marcador temporário.

**Tech Stack:** Next.js 16, React 19, TypeScript; `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-08-grade-regua-ping-design.md`

## Global Constraints
- Posições em % do mapa. 1 quadrado = 1,5 m. Grade: 5 a 60 quadrados na largura, padrão 20.
- Só o mestre altera a grade; qualquer participante da mesa pode dar ping.
- `npx tsc --noEmit 2>&1 | grep -v "^.next/"` sem saída.

## Review Focus
- Mapa não quadrado: quadrados da grade realmente quadrados; régua na diagonal mede certo.
- Girar o mapa: quadrado mantém o tamanho na tela.
- Ping antigo não reaparece ao abrir/recarregar a mesa; ping repetido no mesmo ponto aparece de novo.
- Entrada malformada (`n` texto, `k` 0, x/y fora de 0..100) é saneada.
- Jogador não consegue mudar a grade.

---

### Task 1: `src/lib/grid.ts`
**Files:** Create `src/lib/grid.ts`; Test `scripts/test-grid.mjs`.

**Interfaces (Produces):**
- `type Grid = { n: number; k: number }` (quadrados na largura; proporção largura/altura do mapa quando foi definida)
- `GRID_DEFAULT = 20`, `SQUARE_M = 1.5`
- `cleanGrid(raw: unknown): Grid | null` — `n` inteiro 5..60, `k` 0,2..5 (3 casas); `null` se não for objeto com números.
- `rotateGrid(g: Grid): Grid` — `n → n / k` (arredondado para 0,01, sem limitar a inteiro), `k → 1 / k`.
- `measure(ax, ay, bx, by, n, k): { q: number; m: number }` — `q` arredondado para 0,5; `m = q × 1,5`.

- [ ] testes: `measure(0,0,50,0,20,2)` → q 10, m 15; `measure(0,0,0,50,20,2)` → q 5 (altura tem 10 quadrados); diagonal 3-4-5: `measure(0,0,15,40,20,2)` → q 5; `cleanGrid({n:"x"})` null; `cleanGrid({n:999,k:0})` → `{n:60,k:0.2}`; `cleanGrid({n:20.4,k:1.3333})` → `{n:20,k:1.333}`; `rotateGrid({n:20,k:2})` → `{n:10,k:0.5}` e girar 4 vezes volta ao original.
- [ ] rodar (falha) → implementar → rodar (passa).

### Task 2: servidor (`src/lib/mesa.ts`)
- [ ] `scene.grids?: Record<string, Grid>` e `scene.ping?: { x: number; y: number; by: string; n: number }` no tipo.
- [ ] ação `scene`: `a.grid === null` apaga a grade do mapa atual; objeto → `cleanGrid`. No giro: `rotateGrid`.
- [ ] ação nova `ping` (qualquer participante): `{ x, y }` limitados a 0..100 (1 casa), `by` = nome de quem chamou, `n` = anterior + 1; grava o estado.
- [ ] `stateFor`: cena oculta remove `grids` e `ping`.

### Task 3: mapa (`MapBoard.tsx`, `MesaClient.tsx`)
- [ ] props `onGrid?: (g: Grid | null) => void`, `onPing?: (x: number, y: number) => void`.
- [ ] grade: div com dois `linear-gradient` e `background-size: calc(100cqw / n)`, mesmo `clipPath` do fundo, abaixo da névoa.
- [ ] barra: mestre → "Grade" (liga/desliga) e, ligada, `−  n  +`; todos → "Régua" (`aria-pressed`).
- [ ] régua: camada que captura o ponteiro; SVG `viewBox 0 0 100 {100/ratio}` com linha e pontas; rótulo no meio com `measure`; some ao soltar.
- [ ] ping: `onDoubleClick` no fundo (sem régua/névoa/recorte) → `onPing`; ao mudar `scene.ping.n` (ignorando o valor inicial) mostra marcador por 4 s com animação de pulso e o nome.
- [ ] `MesaClient`: `onGrid` (mestre) → `act("scene", { grid })`; `onPing` → `act("ping", { x, y })`.
- [ ] tipos limpos; navegador: grade ligada vista pelo jogador, régua com rótulo, ping do jogador visto pelo mestre.
