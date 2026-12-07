# Fidelidade aos wireframes — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fazer cada tela do app reproduzir o wireframe correspondente em `wireframes/` (layout, componentes, textos e interações), mantendo o backend real que já existe.

**Architecture:** O backend (SQLite, ações da mesa, SSE) fica. As telas são reescritas a partir do markup dos `.dc.html`; o que o wireframe mostra e o backend ainda não tem (convites, biblioteca do mestre, mídia, recorte de mapa, token "livre") ganha suporte mínimo em `src/lib/mesa.ts`.

**Tech Stack:** Next.js 16 (App Router), React 19, Tailwind 4, better-sqlite3, SSE.

**Spec:** `wireframes/*.dc.html` + `wireframes/canvas.json` (artboards 02–05, Home, componentes GlideSelect / DatePicker / TimePicker, paleta "Ouro sobre carvão").

## Global Constraints

- Paleta, raios, sombras e medidas copiados do wireframe (`#0D0D0B`, `#1A1A16`, `#3A3830`, `#D9A714`, `#E9C25A`, sombra `4px 5px 7px -4px rgba(102,80,15,.5)`), fonte Girassol, sigilos na fonte Sigilos.
- Toda lista suspensa usa GlideSelect; data usa DatePicker; hora usa TimePicker (nada de `<select>`, `type=date`, `type=time` nativos).
- Painéis laterais da mesa começam recolhidos (trilho de 60px), abrem em 280/360px (jogador) e 340/380px (mestre) e são redimensionáveis.
- Sem dependências novas. Verificação = captura lado a lado (wireframe × app, 1440px) + uso real no navegador com mestre e jogador.

## Review Focus

- Jogador não pode ver PV de ameaça, cena oculta, pista oculta nem rolagem oculta depois da troca de layout.
- Token arrastado por um cliente não pode "voltar" no outro (posição em % do mapa, igual para todos).
- Rascunho de campanha salvo e depois retomado não pode perder o código de convite já exibido.
- Mesa sem jogadores / sem combate / sem mapa precisa continuar utilizável (estados vazios).
- Música iniciada pelo mestre precisa falhar em silêncio quando o navegador bloqueia autoplay.

---

### Task 1: Base visual e componentes do wireframe

**Files:** Modify `src/app/globals.css`; Create `src/components/GlideSelect.tsx`, `DatePicker.tsx`, `TimePicker.tsx`, `Icons.tsx`.

- [x] GlideSelect / DatePicker / TimePicker controlados (`value`, `onChange`), com teclado e animação do wireframe.
- [x] `Logo`, `D20` e ícones de trilho em `Icons.tsx`; animações `d20spin/d20land/d20glow/rollIn/shIn/mePulse/springBox` no CSS.

### Task 2: Cabeçalho, convites, Jogar e Comunidade

**Files:** Modify `src/components/Header.tsx`, `src/lib/db.ts`, `src/lib/join.ts`; Create `src/app/api/invites/route.ts`, `src/app/api/users/route.ts`, `src/app/jogar/page.tsx`, `src/app/comunidade/page.tsx`.

- [x] Header: logo hexágono, Home · Jogar · Comunidade · Ameaças, sino (convites pendentes), usuário + avatar (menu com Sair).
- [x] Tabela `invites`; aceitar convite entra na mesa; Comunidade lista campanhas públicas.

### Task 3: Criar campanha

**Files:** Modify `src/app/campanhas/nova/CriarCampanha.tsx`, `src/app/api/campaigns/route.ts`.

- [x] Stepper horizontal de 4 colunas, cabeçalho com logo + "Salvar rascunho", 4 etapas com o conteúdo do wireframe, prévia e checklist de 4 itens.
- [x] Código/link de convite reservado antes de criar; convite por nome de usuário.

### Task 4: Mesa (jogador e mestre)

**Files:** Modify `src/lib/mesa.ts`, `src/app/api/files/route.ts`, `src/app/mesa/[id]/MesaClient.tsx`, `MapBoard.tsx`, `SheetDrawer.tsx`; Create `src/app/mesa/[id]/MasterPanels.tsx`, `useMedia.ts`; copiar trilhas para `public/audio/`.

- [x] Estado: `scene.crop`, `scene.maps`, `media`, token `shape: "free"`, biblioteca (NPCs/itens) com visibilidade.
- [x] Jogador: cabeçalho, trilho Agentes, iniciativa em pílulas, mapa com presença, bandeja "Dados", trilho Chat/Pistas, gaveta da ficha com rolagem interna.
- [x] Mestre: código oculto/mostrar, Convidar, Encerrar episódio, trilho Combate, "O que os jogadores veem", seletor de criatura, buffs/debuffs, recorte, "Mapa e som" (Mapa, Música, Efeitos, Atmosfera), trilho NPCs/Itens/Pistas/Chat.

### Task 5: Ficha e Ameaças

**Files:** Modify `src/app/fichas/[id]/FichaClient.tsx`, `src/app/ameacas/AmeacasClient.tsx`.

- [x] GlideSelect nos campos, coluna "Dados" e ícone d20 do wireframe, grade de ameaças em `minmax(280px, 1fr)`.

### Task 6: Verificação

- [x] `npx tsc --noEmit` e `next build` limpos.
- [x] Capturas 1440px de cada tela ao lado do wireframe.
- [x] Roteiro no navegador: criar campanha → convidar → jogador aceita, escolhe ficha, põe token → mestre inicia combate, move token, revela pista, toca música → jogador vê tudo em tempo real.
