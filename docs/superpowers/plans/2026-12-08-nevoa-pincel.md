# Névoa com pincel e níveis — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** pincel de névoa com tamanho e força, e névoa com níveis de revelação.

**Architecture:** a lógica da névoa vira um módulo puro (`src/lib/fog.ts`) usado pelo servidor (`mesa.ts`) e pelo mapa (`MapBoard.tsx`). A passada é mais uma operação na lista existente; o desenho continua sendo uma máscara SVG, agora em tons de cinza.

**Tech Stack:** Next.js 16, React 19, TypeScript; `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-08-nevoa-pincel-design.md`

## Global Constraints

- Coordenadas em % do mapa (x da largura, y da altura), uma casa decimal.
- Operações antigas continuam válidas sem migração.
- Token de NPC visível ao jogador só com revelação > 0,5.
- Limite de 300 operações por mapa; 120 pontos por passada; raio 0,5 a 15.
- `npx tsc --noEmit 2>&1 | grep -v "^.next/"` sem saída.

## Review Focus

- Mapa não quadrado: o pincel precisa ser redondo na tela e o teste de ponto do servidor precisa concordar com o desenho.
- Girar o mapa depois de pintar: passadas acompanham e seguem redondas.
- Toque único (um ponto só) pinta um círculo.
- Entrada malformada do cliente (pts ímpar, não numérico, raio absurdo, nível fora de 0..1) não quebra nem grava lixo.
- Passada de "Cobrir" por cima de área revelada volta a esconder o NPC para o jogador.

---

### Task 1: `src/lib/fog.ts` (puro)

**Files:** Create `src/lib/fog.ts`; Test `scripts/test-fog.mjs`; Modify `src/lib/mesa.ts` (importa e reexporta).

**Interfaces (Produces):**
- `type FogOp = { x; y; w; h; hide?: boolean; s?: "c" | "p" | "b"; pts?: number[]; r?: number; k?: number; a?: number }` — para `s: "b"`: `pts` é o traço, `r` o raio em % da largura, `k` a proporção largura/altura do mapa, `a` a revelação (0..1); `x,y,w,h` é a caixa do traço já com o raio.
- `levelOf(o: FogOp): number` — `a` se houver; senão `hide ? 0 : 1`.
- `levelAt(ops: FogOp[] | undefined, x: number, y: number): number` — sem névoa 1; última operação que contém o ponto; nenhuma → 0.
- `fogShows(ops, x, y): boolean` — `levelAt > 0.5`.
- `cleanOp(raw: unknown): FogOp | null` — valida e arredonda; `null` se inválida ou menor que 0,5 × 0,5.
- `rotateOp(o: FogOp): FogOp` — 90° horário: (x, y) → (100 − y, x); para pincel `k → 1/k`, `r → r·k`.
- `FOG_MAX = 300`.

- [ ] **Step 1: testes que falham** (`scripts/test-fog.mjs`):
  - sem névoa `levelAt(undefined, 5, 5) === 1`; lista vazia → 0
  - retângulo antigo revela (1) e `hide` por cima cobre (0)
  - passada `{s:"b", pts:[10,50,90,50], r:5, k:2, a:0.5}` limpa: ponto (50,50) → 0.5; (50,59) → 0.5 (5% da largura = 10% da altura com k=2); (50,61) → 0; (95.1,50) fora do raio? (94,50) → 0.5 e (96,50) → 0
  - `fogShows` falso com a=0.5, verdadeiro com a=0.75
  - toque único `pts:[50,50]` funciona como círculo
  - `cleanOp`: pts ímpar perde o último; mais de 240 números corta; `r` 99 vira 15; `a` 0.6 vira 0.5 (passo 0,25); lixo (`null`, `{}`, pts com texto) → `null` ou valores saneados sem NaN
  - `rotateOp` numa passada com k=2: ponto que estava dentro continua dentro depois de girar o ponto junto; `k` vira 0.5 e `r` dobra
- [ ] **Step 2:** rodar → falha. **Step 3:** implementar. **Step 4:** rodar → passa.
- [ ] **Step 5:** `mesa.ts`: remover `FogOp`/`inFog`/`fogShows` locais e reexportar de `./fog`; ação `scene` usa `cleanOp`, `FOG_MAX`, `rotateOp`; novo `fog.all` (lista vira um retângulo 0,0,100,100).

### Task 2: pincel no `MapBoard.tsx`

**Files:** Modify `src/app/mesa/[id]/MapBoard.tsx`.

- [ ] **Step 1:** máscara em tons de cinza: `viewBox="0 0 100 {100/ratio}"`; formas antigas dentro de `<g transform="scale(1 {1/ratio})">`; passada = `polyline` (ou `circle` se um ponto) com `strokeWidth = 2r`, pontas redondas, y dividido por `o.k`; cor `rgb(v,v,v)` com `v = 255·(1 − levelOf(o))`.
- [ ] **Step 2:** estados `fogSize` (raio, padrão 4) e `fogForce` (padrão 1); o rascunho é uma passada; novo ponto quando a distância passa de `max(0.5, r/3)`; ao soltar envia `onFog({ add })`.
- [ ] **Step 3:** círculo do cursor (div absoluta, diâmetro `2r`% da largura da camada).
- [ ] **Step 4:** barra: tira formas; põe Tamanho (range 1–12), Força (4 botões), "Revelar tudo" (`onFog({ all: true })`); tipo de `onFog` ganha `all?: boolean`.
- [ ] **Step 5:** tipos limpos; verificação no navegador: pintar como mestre (revelar 100%, 50%, cobrir), conferir visão do jogador (penumbra visível; NPC some em ≤ 50% e aparece em 75%), desfazer, girar.
