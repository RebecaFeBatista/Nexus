# Migração para Vercel + Turso — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fazer o Nexus rodar na Vercel (plano Hobby) com o banco no Turso (plano Free), sem perder nenhuma função que existe hoje.

**Architecture:** O SQLite em arquivo (`better-sqlite3`, síncrono) vira libSQL (`@libsql/client`, assíncrono): em produção aponta para o Turso, em desenvolvimento continua num arquivo local. O tempo real por SSE com barramento em memória sai; entra um número de revisão por campanha (`campaigns.rev`) que o navegador consulta a cada 2 s e só baixa a mesa de novo quando a revisão muda. Imagens e áudios continuam dentro do banco, com teto de 4 MB.

**Tech Stack:** Next.js 16.5.1 (App Router, runtime Node), React 19, `@libsql/client`, Turso, Vercel.

**Spec:** não há documento de spec; este plano parte do código atual (`src/lib/db.ts`, `src/lib/mesa.ts`, `src/lib/bus.ts`, `src/app/api/**`) e das decisões da conversa de 2026-12-07 (Vercel + Turso, consulta periódica no lugar do SSE, custo zero).

## Global Constraints

- `AGENTS.md`: este Next.js tem mudanças que quebram o que se conhece; ler o guia relevante em `node_modules/next/dist/docs/` antes de escrever código de rota, layout ou configuração.
- Nenhum serviço pago e nenhum serviço além de Vercel e Turso. Dependência nova permitida: só `@libsql/client`. `better-sqlite3` e `@types/better-sqlite3` saem do `package.json`.
- Variáveis de ambiente: `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN`. Sem `TURSO_DATABASE_URL`, em desenvolvimento usa `file:./data/nexus.db`; em produção (`NODE_ENV=production` na Vercel) falha com erro claro em vez de criar um arquivo.
- Todo o SQL atual é mantido como está (mesmas tabelas e colunas). Mudanças de schema: só as listadas na Task 1.
- Toda rota fica no runtime Node (padrão). Nada de Edge: `auth.ts` usa `node:crypto`.
- Corpo de requisição na Vercel: limite de 4,5 MB. Uploads (imagem **e** áudio) passam a aceitar até 4 MB.
- Regras de privacidade da mesa não mudam: jogador nunca recebe PV/defesa de NPC, cena oculta, pista oculta, rolagem oculta nem observações do mestre.
- Não commitar nem dar push sem o dono do repositório pedir.

## Review Focus

- **Duas ações ao mesmo tempo na mesma mesa** (mestre move token enquanto jogador rola): nenhuma pode sobrescrever a outra. Hoje isso é garantido por ser um processo só; na Vercel não é.
- **Vazamento pela rota nova de sincronização**: a resposta de `/sync` para um jogador tem de passar pelos mesmos filtros de `tableView`.
- **Revisão do navegador diferente da do servidor em qualquer direção** (banco reimportado, aba aberta há dias): o servidor compara com `!==`, nunca com `<`, e manda a mesa inteira.
- **Arquivo acima de 4 MB**: o usuário vê a mensagem do Nexus ("até 4 MB"), não a página 413 da Vercel. A checagem de tamanho acontece no navegador antes do envio.
- **Aba em segundo plano ou fechada**: para de consultar quando escondida, volta na hora quando reaparece, e o jogador some de "na mesa" em até 20 s depois de fechar.

---

### Task 0: Roteiro de fumaça (rede de segurança antes de mexer)

O projeto não tem testes. Este roteiro roda contra qualquer URL e é o que prova cada tarefa seguinte.

**Files:**
- Create: `scripts/smoke.mjs`
- Modify: `package.json` (script `"smoke": "node scripts/smoke.mjs"`)

**Interfaces:**
- Produces: `BASE=http://localhost:3000 npm run smoke` → sai com código 0 e imprime uma linha `ok <nome>` por checagem; qualquer falha imprime `FALHOU <nome>: <motivo>` e sai com 1.

- [ ] **Step 1: Escrever `scripts/smoke.mjs`** (Node puro, `fetch`, cookies guardados à mão por usuário). Nomes de usuário com sufixo aleatório para poder rodar várias vezes. Checagens, nesta ordem:
  1. `registro`: cria `mestre_<x>` e `jog_<x>` em `POST /api/auth/register`; ambos recebem cookie de sessão.
  2. `ficha`: jogador cria ficha em `POST /api/sheets`; `GET /api/sheets/<id>` devolve a mesma.
  3. `campanha`: mestre cria em `POST /api/campaigns`; resposta traz `id` e `code`.
  4. `entrar`: jogador entra com `POST /api/campaigns/join { code }`; `GET /api/campaigns/<id>` como jogador devolve `isMaster: false`.
  5. `acao`: mestre faz `token.add { kind: "npc", threat: "Zumbi de Sangue" }`; a mesa do mestre tem o token com `pv: 45`.
  6. `privacidade`: a mesa do jogador tem o mesmo token com `pv`, `pvMax` e `def` indefinidos; `library` do jogador não contém item com `vis: "gm"`; nenhum item tem `notes` preenchido (mestre cria antes um NPC com `notes: "segredo"` e mostra para todos).
  7. `permissao`: jogador tentando `lib.add` recebe 403.
  8. `acervo`: mestre cria NPC em `POST /api/vault`; `GET /api/vault` do jogador vem vazio.
  9. `arquivo`: mestre envia um PNG de 1×1 em `POST /api/files`; `GET` da URL devolvida responde 200 com `image/png`.
  10. `concorrencia`: mestre dispara 20 ações `chat` em paralelo (`Promise.all`); depois a mesa tem as 20 mensagens. Em seguida 10 `token.add` em paralelo; a mesa tem 10 tokens a mais.

- [ ] **Step 2: Rodar contra o app atual**

Run: `npm run dev` em um terminal; `BASE=http://localhost:3000 npm run smoke` em outro.
Expected: dez linhas `ok …`. Se `concorrencia` já falhar hoje, anotar; ela precisa passar ao fim da Task 3.

---

### Task 1: Camada de banco assíncrona

**Files:**
- Modify: `src/lib/db.ts` (reescrito), `package.json`, `next.config.ts`
- Create: `src/lib/schema.ts`, `scripts/migrate.mjs`

**Interfaces:**
- Produces (em `src/lib/db.ts`):
  - `all<T>(sql: string, ...args: unknown[]): Promise<T[]>`
  - `get<T>(sql: string, ...args: unknown[]): Promise<T | undefined>`
  - `run(sql: string, ...args: unknown[]): Promise<{ changes: number; lastId: number }>`
  - `batch(stmts: { sql: string; args?: unknown[] }[]): Promise<void>` (transação de escrita)
  - A função `db()` deixa de existir; quem a usa hoje passa a importar `all/get/run`.
- Produces (em `src/lib/schema.ts`): `export const SCHEMA: string[]` (um comando por item, todos idempotentes).

- [ ] **Step 1: Trocar a dependência**

Run: `npm remove better-sqlite3 @types/better-sqlite3 && npm install @libsql/client`
Em `next.config.ts`, `serverExternalPackages` passa a `["@libsql/client"]`. Antes, conferir em `node_modules/next/dist/docs/` se a opção ainda tem esse nome nesta versão e na documentação do `@libsql/client` se ela é necessária na Vercel; se não for, remover a linha.

- [ ] **Step 2: `src/lib/schema.ts`** com os `CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS` que hoje estão em `db.ts`, mais:
  - `library` já nasce com `img TEXT` e `notes TEXT NOT NULL DEFAULT ''` (os `ALTER TABLE` condicionais continuam, para bancos antigos).
  - `ALTER TABLE campaigns ADD COLUMN rev INTEGER NOT NULL DEFAULT 0` (condicional, via `PRAGMA table_info`).
  - `CREATE TABLE IF NOT EXISTS presence (campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE, user_id INTEGER NOT NULL, seen_at INTEGER NOT NULL, PRIMARY KEY (campaign_id, user_id))`.

- [ ] **Step 3: `src/lib/db.ts`**: cliente único em `globalThis.__nexusDb` criado com `createClient({ url, authToken })`; `PRAGMA foreign_keys = ON` na criação (conferir na documentação do Turso se já vem ligado; as exclusões em cascata dependem disso). `lastId` vem de `lastInsertRowid` convertido para `number`. Colunas BLOB chegam como `ArrayBuffer`; quem lê `files.data` converte.
  Em desenvolvimento, na primeira chamada do processo, aplica `SCHEMA` sozinho. Em produção não aplica (ver Step 4).

- [ ] **Step 4: `scripts/migrate.mjs`**: lê as duas variáveis de ambiente, aplica `SCHEMA` e imprime `schema ok (<n> tabelas)`. Script `"db:migrate": "node scripts/migrate.mjs"` e `"build": "node scripts/migrate.mjs && next build"` no `package.json`, para a Vercel migrar a cada deploy. Como `schema.ts` é TypeScript, o script o importa com `node --experimental-strip-types` ou o schema é escrito em `.mjs` e reexportado; escolher o que o Node da Vercel aceitar sem dependência nova.

- [ ] **Step 5: Verificar**

Run: `rm -f data/teste.db && TURSO_DATABASE_URL=file:./data/teste.db npm run db:migrate && TURSO_DATABASE_URL=file:./data/teste.db npm run db:migrate`
Expected: `schema ok` nas duas vezes (segunda prova que é idempotente).

---

### Task 2: Converter quem usa o banco fora da mesa

Mudança mecânica: `db().prepare(SQL).get(a, b)` → `await get(SQL, a, b)`; `.all` → `await all`; `.run` → `await run` (e `info.lastInsertRowid` → `.lastId`, `info.changes` → `.changes`). Toda função que passa a usar `await` vira `async` e quem a chama ganha `await`.

**Files (ocorrências de `db()` hoje):**
- Modify: `src/lib/auth.ts` (3), `src/lib/join.ts` (13), `src/lib/vault.ts` (7)
- Modify: `src/app/api/auth/register/route.ts` (2), `auth/login/route.ts` (1), `users/route.ts` (1), `files/route.ts` (1), `files/[id]/route.ts` (1), `campaigns/route.ts` (2), `campaigns/[id]/route.ts` (1), `threats/route.ts` (5), `sheets/route.ts` (2), `sheets/[id]/route.ts` (4), `invites/route.ts` (3), `vault/route.ts`
- Modify: `src/app/page.tsx` (1), `ameacas/page.tsx` (2), `fichas/[id]/page.tsx` (1), `mesa/[id]/page.tsx` (1), `acervo/page.tsx`, `comunidade/page.tsx`, `jogar/page.tsx`

**Interfaces:**
- Consumes: `all/get/run/batch` da Task 1.
- Produces: toda função exportada de `join.ts` e `vault.ts` passa a devolver `Promise` do mesmo tipo de hoje (`vaultOf`, `customThreats`, `saveVault`, `removeVault`, `joinByCode`, `inviteUser`, `invitesOf`, `pendingInvites`, `publicCampaigns`).

- [ ] **Step 1: Converter os três arquivos de `src/lib/`** e, em `auth.ts`, pôr `secure: process.env.NODE_ENV === "production"` no cookie de sessão.
- [ ] **Step 2: Converter as rotas e as páginas.** Em `files/route.ts`, o teto passa a 4 MB também para áudio e a mensagem vira "O arquivo pode ter até 4 MB."; em `files/[id]/route.ts`, o cabeçalho de cache fica como está.
- [ ] **Step 3: Verificar**

Run: `npx tsc --noEmit`
Expected: os únicos erros restantes estão em `src/lib/mesa.ts` e nos arquivos que o importam (resolvidos na Task 3). `grep -rn "db()" src --include=*.ts --include=*.tsx | grep -v mesa.ts` não devolve nada.

---

### Task 3: Mesa assíncrona, com revisão e sem sobrescrita

**Files:**
- Modify: `src/lib/mesa.ts`, `src/app/api/campaigns/[id]/action/route.ts`, `src/app/api/campaigns/[id]/route.ts`, `src/app/mesa/[id]/page.tsx`

**Interfaces:**
- Consumes: `all/get/run/batch`; `customThreats` assíncrono.
- Produces:
  - `loadCampaign(cid): Promise<{ row: CampRow; data: CampData; state: TableState; rev: number }>`
  - `tableView(cid: number, user: User): Promise<TableView>`; `TableView` ganha `rev: number`.
  - `runAction(cid: number, user: User, a: any): Promise<unknown>`
  - `bump(cid: number): Promise<number>`: `UPDATE campaigns SET rev = rev + 1 WHERE id = ?` e devolve a revisão nova.
  - `class Conflict extends Error` para a colisão de revisão.
  - A rota de ação responde `{ ok: true, result, view: TableView }` (a mesa já atualizada de quem agiu, para não esperar a próxima consulta).

- [ ] **Step 1: Tornar `mesa.ts` assíncrono** (25 ocorrências de `db()`), incluindo `membersFor`, `cluesFor`, `libraryOf`, `addMsg`, `system`.
- [ ] **Step 2: Trocar o barramento por revisão.** `pushState`, `pushMembers`, `pushClues`, `pushLibrary` e a publicação de `msg` deixam de chamar `publish` e passam a chamar `bump(cid)`. `pushPresence` some. O efeito sonoro (`media.sfx`, hoje evento solto) passa a gravar `state.media.fx = { url, n }` com `n` incrementado, e segue por `commit()`.
- [ ] **Step 3: Gravação sem sobrescrita.** `saveState` vira `UPDATE campaigns SET state = ?, rev = rev + 1 WHERE id = ? AND rev = ?` com a revisão lida por `loadCampaign`; se `changes === 0`, lança `Conflict`. A rota de ação envolve `runAction` num laço de até 4 tentativas que recarrega e reexecuta em caso de `Conflict`; na quarta falha responde 409 "A mesa mudou, tente de novo.". Ações que gravam fora do `state` (chat, pistas, biblioteca) não entram em conflito: só fazem `bump`.
- [ ] **Step 4: Verificar**

Run: `npx tsc --noEmit` (ainda pode acusar `bus.ts` sem uso; some na Task 4) e, com `npm run dev` no ar, `BASE=http://localhost:3000 npm run smoke`.
Expected: `tsc` limpo fora de `bus.ts`/`events`; as dez checagens `ok`, com atenção a `concorrencia` e `privacidade`.

---

### Task 4: Tempo real por consulta periódica

**Files:**
- Create: `src/app/api/campaigns/[id]/sync/route.ts`, `src/app/mesa/[id]/useSync.ts`
- Modify: `src/app/mesa/[id]/MesaClient.tsx`, `src/app/mesa/[id]/MapBoard.tsx`, `src/app/mesa/[id]/useMedia.ts` (ou onde o `sfx` é tocado)
- Delete: `src/lib/bus.ts`, `src/app/api/campaigns/[id]/events/route.ts`

**Interfaces:**
- Produces:
  - `GET /api/campaigns/<id>/sync?rev=<n>` → `{ rev: number; online: number[]; view?: TableView }`. `view` só vem quando `rev` da consulta `!==` revisão atual. Sempre grava a presença de quem consulta (`INSERT … ON CONFLICT DO UPDATE SET seen_at`) e devolve `online` = usuários com `seen_at` nos últimos 15 s. 401 sem login, 403 para quem não participa.
  - `useSync(id: number, initial: TableView, onView: (v: TableView, prev: TableView) => void): { live: boolean; refresh: () => void }`.
  - `online(cid)` em `mesa.ts` passa a ler a tabela `presence` (assíncrono).

- [ ] **Step 1: Rota `sync`**, reaproveitando `tableView` (os filtros de privacidade vêm de graça). Custo de uma consulta sem novidade: 1 leitura de `campaigns.rev`, 1 escrita de presença, 1 leitura de presença.
- [ ] **Step 2: `useSync`.** Consulta a cada 2000 ms enquanto a aba está visível; pausa em `visibilitychange` para oculta e consulta na hora ao voltar; depois de 3 min sem mudança de revisão passa a 4000 ms e volta a 2000 ms na primeira mudança. `live` fica falso depois de 2 falhas seguidas. `refresh()` consulta já.
- [ ] **Step 3: `MesaClient.tsx`.** Sai o `EventSource` e os sete `on(...)`. A resposta de cada ação aplica `view` direto. Em `onView`, comparar com o estado anterior para manter o que hoje dependia de evento: contador de não lidas (mensagens novas de outros), e tocar efeito quando `state.media.fx.n` aumenta (nunca na primeira carga). O indicador "Reconectando…" usa `live`.
- [ ] **Step 4: Arrasto de token.** `MapBoard` hoje envia posição a cada 90 ms durante o arrasto; passa a enviar só ao soltar (a posição local continua seguindo o ponteiro). Enquanto um token está sendo arrastado localmente, a posição vinda do servidor para esse token é ignorada.
- [ ] **Step 5: Apagar `bus.ts` e a rota `events`.**
- [ ] **Step 6: Verificar**

Run: `npx tsc --noEmit && npx next build`; depois `npm run dev`, `BASE=http://localhost:3000 npm run smoke`, e acrescentar ao roteiro a checagem `sync`: jogador consulta com a revisão atual e recebe resposta sem `view`; mestre age; jogador consulta de novo e recebe `view` com a mudança e sem `pv` de NPC; consulta com `rev=999999` também devolve `view`.
Expected: build limpo; onze checagens `ok`. Manual, com dois navegadores (mestre e jogador): mover token, rolar dado, mandar chat, revelar pista, mostrar NPC, tocar efeito — tudo aparece no outro em até ~2 s; fechar a aba do jogador tira ele de "na mesa" em até 20 s.

---

### Task 5: Uploads dentro do limite da Vercel

**Files:**
- Modify: `src/lib/client.ts`, e os textos de ajuda de upload em `src/app/mesa/[id]/MasterPanels.tsx`, `src/app/acervo/AcervoClient.tsx`, `src/app/fichas/[id]/FichaClient.tsx`, `src/app/campanhas/nova/CriarCampanha.tsx`

- [ ] **Step 1: `upload(file)` recusa antes de enviar** quando `file.size > 4 * 1024 * 1024`, com `Error("O arquivo pode ter até 4 MB.")`.
- [ ] **Step 2: Atualizar os textos** que hoje falam em "até 12 MB" para áudio.
- [ ] **Step 3: Verificar**: no navegador, enviar um MP3 de 6 MB em "Mapa e som" → aparece a mensagem do Nexus, nenhuma requisição sai (aba Rede).

---

### Task 6: Turso e Vercel (passos do dono da conta)

Nada aqui é código; são contas e painéis. Quem executa o plano prepara e confere, o dono das contas clica.

- [ ] **Step 1: Turso.** Criar conta, instalar a CLI, `turso auth login`. Região: a mais próxima de São Paulo em `turso db locations`.
  - Começar vazio: `turso db create nexus --location <regiao>`.
  - Levar os dados locais: `sqlite3 data/nexus.db "PRAGMA wal_checkpoint(TRUNCATE)"` e `turso db create nexus --from-file data/nexus.db --location <regiao>` (conferir a sintaxe em `turso db create --help`).
  - `turso db show nexus --url` e `turso db tokens create nexus` dão os dois valores de ambiente.
- [ ] **Step 2: Conferir contra o Turso antes da Vercel.**

Run: `TURSO_DATABASE_URL=<url> TURSO_AUTH_TOKEN=<token> npm run db:migrate && TURSO_DATABASE_URL=<url> TURSO_AUTH_TOKEN=<token> npm run dev`, depois `npm run smoke`.
Expected: `schema ok` e as onze checagens `ok` com o banco remoto.

- [ ] **Step 3: Vercel.** O código precisa estar no GitHub (hoje há muito trabalho não commitado; commit e push só com o aval do dono do repositório) ou subir direto da pasta com a CLI (`vercel deploy`). No projeto da Vercel: framework Next.js, as duas variáveis em Production **e** Preview, região das funções `gru1` (São Paulo) em Settings → Functions.
- [ ] **Step 4: Primeiro deploy em Preview** e `BASE=https://<preview>.vercel.app npm run smoke`.
Expected: onze `ok`. Só então promover para produção.

---

### Task 7: Aceite em produção

- [ ] `BASE=https://<dominio> npm run smoke` → onze `ok`.
- [ ] Sessão real de 10 min com mestre e um jogador em aparelhos diferentes: criar campanha, convidar, escolher ficha, combate, dano pelo lápis, pista, NPC com imagem, música e efeito.
- [ ] No painel da Vercel (Usage) e do Turso, anotar invocações e linhas lidas dessa sessão de 10 min e projetar para uma sessão de 4 h com o grupo inteiro.

## Riscos conhecidos

- **Cota de invocações da Vercel Hobby.** Cada aba aberta na mesa consulta a cada 2 s: 5 pessoas × 4 h ≈ 36 mil invocações por sessão. Com o limite mensal do Hobby na casa de 1 milhão (confirmar na página de limites da Vercel), cabem umas 25 sessões longas por mês. A projeção da Task 7 confirma ou derruba essa conta. Se apertar: subir o intervalo para 3 s ou trocar a consulta por um serviço de tempo real.
- **Latência percebida.** Ações próprias são instantâneas (a resposta já traz a mesa); as dos outros chegam em até ~2 s. Arrastar token deixa de ser visto "ao vivo" pelos outros: aparece ao soltar.
- **Uso do Hobby é pessoal, não comercial.** Se o Nexus virar produto, o plano muda.
- **Arquivos no banco.** Cada imagem/áudio conta nos 5 GB do Turso Free. Se o acervo crescer, mover para um storage de arquivos é a evolução natural (fora deste plano).
