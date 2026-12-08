# Objetos do mapa — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** imagens, notas e desenhos soltos no mapa, cada um oculto ou visível para os jogadores.

**Architecture:** `src/lib/objects.ts` (puro): tipos, redutor `applyObjOp`, filtro `objectsFor`, `rotateObj`, `hitStroke`. `mesa.ts`: `scene.objects` e ação `obj` (mestre). `MapObjects.tsx`: desenho, seleção, arrastar/redimensionar, menu e modos de criação; `MapBoard.tsx` só encaixa.

**Tech Stack:** Next.js 16, React 19, TypeScript; `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-08-objetos-do-mapa-design.md`

## Global Constraints
- Posições em % do mapa (uma casa). Largura da imagem e espessura do traço em % da largura do mapa, com `k` (proporção do mapa) guardado.
- Só o mestre altera objetos. Jogador nunca recebe objeto com `show: false`.
- Todo objeto nasce com `show: false`, mesmo que o cliente mande outra coisa.
- Imagem: só URL `/api/files/<número>`. Limite de 120 objetos por mapa; nota até 80 caracteres; traço até 240 números.
- `npx tsc --noEmit 2>&1 | grep -v "^.next/"` sem saída.

## Review Focus
- Vazamento: objeto oculto chegando ao jogador.
- Operação malformada ou com id inexistente não muda nada.
- Girar 4 vezes devolve tudo ao estado inicial.
- 121º objeto recusado.
- Mover/redimensionar traço é ignorado; redimensionar fora dos limites é limitado.

---

### Task 1: `src/lib/objects.ts`
**Files:** Create `src/lib/objects.ts`; Test `scripts/test-objects.mjs`.

**Interfaces (Produces):**
```ts
type ImgObj = { id: string; show: boolean; t: "i"; src: string; x: number; y: number; w: number; ar: number; k: number; rot: number };
type NoteObj = { id: string; show: boolean; t: "n"; x: number; y: number; text: string; c: string };
type DrawObj = { id: string; show: boolean; t: "d"; pts: number[]; c: string; w: number; k: number };
type MapObj = ImgObj | NoteObj | DrawObj;
const COLORS: string[]; const OBJ_MAX = 120;
applyObjOp(objs: MapObj[], op: unknown, newId: () => string): MapObj[]   // mesma lista se inválida
objectsFor(objs: MapObj[] | undefined, isMaster: boolean): MapObj[]
rotateObj(o: MapObj): MapObj
hitStroke(o: DrawObj, x: number, y: number, k: number): boolean
```
Operações: `add {obj}`, `move {id,x,y}`, `size {id,w}`, `show {id,show}`, `del {id}`.

- [ ] testes (ver Review Focus) → falha → implementar → passa.

### Task 2: servidor (`src/lib/mesa.ts`)
- [ ] `scene.objects?: Record<string, MapObj[]>`; ação `obj` (mestre) com `applyObjOp` e ids de `randomBytes(4)`; `stateFor` filtra com `objectsFor` (só o mapa atual; cena oculta → nada); giro com `rotateObj`.

### Task 3: interface
- [ ] `MapObjects.tsx`: `useObjTools`, `ObjectArt` (desenha; no mestre seleciona, arrasta, redimensiona e mostra o menu), `ObjectOverlay` (modos Nota e Desenho), `ObjectBar` (botão "+ Objeto" com menu, e a barrinha do modo ativo).
- [ ] `MapBoard.tsx`: prop `onObj`, encaixes, limpar seleção ao clicar no fundo. `MesaClient.tsx`: `onObj` → `act("obj", { op })`.
- [ ] tipos limpos; navegador: mestre põe imagem, nota e traço; move e redimensiona; jogador não recebe nada até "Mostrar"; depois vê.
