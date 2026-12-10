# Nexus — MVP

Plataforma web para jogar **Ordem Paranormal RPG**: fichas, campanhas, bestiário e sessão ao vivo
(mestre e jogadores na mesma mesa, em tempo real). MVP construído a partir dos wireframes do projeto
e do documento "Trabalho Final SI".

## Como rodar

Requisitos: Node.js 20.9 ou mais novo.

```bash
npm install
npm run dev        # http://localhost:3000
```

Para a apresentação, use a versão de produção (mais rápida):

```bash
npm run build
npm start
```

O banco é um arquivo SQLite criado sozinho em `data/nexus.db`. Para começar do zero, apague a pasta `data/`.

### Testando a sessão com duas pessoas

1. Crie uma conta e clique em **Criar mesa** (você vira o mestre).
2. Em outra janela anônima (ou outro navegador), crie uma segunda conta, crie uma ficha em
   **Minhas Fichas** e use **Entrar com código** com o código que aparece no topo da tela do mestre.
3. Na mesa, o jogador escolhe a ficha e clica em **+ Colocar meu token**.

Para jogar com outras máquinas da mesma rede, abra `http://IP-DO-SEU-PC:3000` nelas.

## O que o MVP faz

| Requisito do trabalho | Onde está |
| --- | --- |
| Contas de usuário | `/login` (usuário + senha, sessão por cookie) |
| RF02 Criação de fichas | `/fichas/[id]` — atributos, perícias, ataques, habilidades, inventário, rituais, descrição; salvamento automático |
| RF03 Rolagem de dados | d4–d100 e rolagem livre (`2d6+3`) na mesa; rolagens feitas no servidor |
| RF23 Rolagem automatizada | clicar em atributo, perícia ou ataque rola os dados certos e soma os bônus |
| Regras validadas | PV/PE/SAN por classe e NEX, defesa, PE por rodada, DT de rituais, carga, limite de itens por patente, pontos de atributo (`src/lib/rules.ts`) |
| Campanhas (série / missão / episódio) | `/campanhas/nova` (4 etapas) e aba **Mesa** do mestre |
| Convite | código de 6 caracteres e link `/convite/CODIGO` |
| Sessão em tempo real | `/mesa/[id]` — mapa com tokens arrastáveis, chat geral e privado com o mestre, iniciativa e turnos, PV/PE/SAN |
| Investigação | aba **Pistas**: principal/complementar, pista oculta, revelar a todos ou só a um jogador, anotações do grupo |
| Ferramentas do mestre | tokens de ameaças e NPCs, PV das criaturas, buffs/debuffs, ocultar cena, trocar/enviar mapa, presença paranormal, rolagem oculta, encerrar episódio |
| Bestiário | `/ameacas` — 68 ameaças com filtros, ficha e "salvar na campanha" |
| RNF03 Responsividade | layouts fluidos; a mesa empilha os painéis em telas estreitas |

## Fora do MVP (previsto nos wireframes)

- Chat de voz, música/efeitos sonoros e playlist do mestre.
- Comunidade, campanhas públicas e convite por nome de usuário.
- Aprovação de fichas pelo mestre (a opção é salva, mas ainda não bloqueia nada).
- Temas por elemento na Home e textos de combate/descrição das ameaças.
- Poderes de origem, habilidades de classe/trilha e rituais prontos: o jogador digita a partir do livro.

## Diferenças em relação à seção 3.3 do trabalho

O documento prevê **Fastify + PostgreSQL**. Para o MVP rodar sem instalar nada além do Node, a API
fica nas rotas do próprio Next.js (`src/app/api`) e o banco é **SQLite** (`better-sqlite3`). As
consultas são SQL simples e estão concentradas em `src/lib`, o que facilita a troca depois.
Os componentes são próprios (Tailwind), seguindo a paleta "Ouro sobre carvão"; shadcn/ui não foi usado.

O tempo real da mesa usa **WebSockets das Vercel Functions** e publica avisos de atualização via
Redis Pub/Sub (`src/lib/realtime.ts`). O WebSocket não carrega dados da mesa: ao receber um aviso, o
cliente atualiza a tela pelas rotas autenticadas existentes. O polling continua como fallback e
atualiza a presença. Para habilitar os sockets em produção, configure `UPSTASH_REDIS_URL` na Vercel
com a URL TLS do Redis Upstash e habilite Fluid Compute no projeto. Sem essa variável, a mesa segue
funcionando pelo polling. As funções WebSocket têm duração limitada e os clientes reconectam
automaticamente.

Todo incremento de revisão da mesa publica o aviso (`bump` e `saveState` em `src/lib/mesa.ts`), sem
segurar a resposta da rota. Enquanto alguém arrasta um token, o trajeto vai pelo próprio socket em
trechos de amostras com tempo, e os outros reproduzem o movimento como ele foi feito, com um atraso
fixo de cerca de 0,1s que absorve a variação da rede. Isso é só visual: a posição final continua
sendo gravada pela rota de ação.

## Estrutura

```
src/lib/rules.ts        regras do sistema (cálculos da ficha, dados) — usado no cliente e no servidor
src/lib/mesa.ts         o que cada participante vê e todas as ações da mesa (permissões incluídas)
src/lib/db.ts           esquema do SQLite
src/lib/threats.ts      bestiário (dados em threatData.ts, vindos dos wireframes)
src/app/api/            rotas REST + socket realtime autenticado da mesa
src/app/mesa/[id]/      sessão: MesaClient, MapBoard, SheetDrawer
src/app/fichas/[id]/    ficha do agente
public/                 capa, mapas, ilustrações das ameaças, símbolos dos elementos, fonte Sigilos
```

## Aviso

Ordem Paranormal é um produto da Jambô Editora e seus criadores. Nomes, estatísticas e ilustrações
vieram dos wireframes do grupo e são usados aqui só como protótipo acadêmico. Confira os valores das
regras com o livro antes de usar em jogo.
