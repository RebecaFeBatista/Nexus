# Escudo do mestre — desenho

**Por quê:** hoje o mestre abre ficha por ficha no painel de Combate para saber como o grupo está. Falta uma visão de PV, PE e SAN de todos juntos, com ajuste rápido.

## Objetivo
Um painel só do mestre que mostra todos os jogadores com ficha na mesa e deixa ajustar PV/PE/SAN sem abrir a ficha.

## Fora do escopo
- NPCs e ameaças (continuam no Combate).
- Histórico de alterações.
- Qualquer mudança no servidor: o mestre já recebe `sheet.bars` e `sheet.full` de todos, e a ação `res` já altera PV/PE/SAN (dono ou mestre).

## Caminhos considerados
1. **Modo "Escudo" dentro do painel esquerdo do mestre (escolhido):** o painel esquerdo ganha a troca Combate | Escudo. Não tira espaço do mapa e segue o padrão de painel que a mesa já tem (recolher, redimensionar, celular).
2. Faixa fixa sobre o mapa: sempre visível, mas come mapa e não cabe no celular.
3. Barras dentro da lista de Combate: só aparece quem tem token e mistura com NPCs.

## Comportamento
- Só o mestre vê. Painel esquerdo aberto: seletor "Combate | Escudo" no topo. Recolhido: um botão a mais na trilha abre direto no Escudo.
- Uma linha por membro com ficha: retrato, nome do personagem, classe · NEX, Defesa, ponto de online.
- Três barras (PV, PE, SAN) com `atual/máximo`, botões − e + (1 em 1).
- Clicar no número abre um campo: valor absoluto ("12") ou ajuste relativo ("-7", "+3"); Enter aplica, Esc cancela. Sempre limitado a 0..máximo (o servidor também limita).
- Barra em vermelho quando atual ≤ 25% do máximo; etiqueta "caído" quando PV = 0.
- Condições: os anéis (buff/debuff) do token do jogador no mapa, se houver.
- Clicar no nome abre a ficha completa (mesmo caminho do botão "Ficha" do Combate).
- Membro sem ficha: linha apagada "sem ficha". Sem jogadores: mensagem vazia.
- Celular: usa o comportamento `.mesa-side` existente.

## Decisões minhas (não discutidas)
- A escolha Combate/Escudo não é salva entre sessões.
- Defesa vem de `compute(sheet.full).defesa`.
