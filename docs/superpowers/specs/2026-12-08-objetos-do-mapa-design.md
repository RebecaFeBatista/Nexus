# Objetos do mapa — desenho

**Por quê:** o mestre quer pôr por cima do mapa coisas que os jogadores não veem ou só veem quando ele decidir: várias imagens (pistas, gabarito de armadilhas), notas e desenhos. A primeira versão (camadas com painel, camada ativa e pincel de revelação) ficou confusa; o usuário pediu algo direto no mapa, com várias imagens.

## Objetivo
Objetos soltos no mapa — imagem, nota, desenho — manipulados no próprio mapa, cada um oculto ou visível para os jogadores.

## Decidido com o usuário
- Sem camadas, sem painel, sem pincel de revelação parcial.
- Várias imagens, posicionadas e redimensionadas no mapa.
- Revelar aos poucos = mostrar um objeto de cada vez.

## Não-objetivos
Agrupar objetos; revelação parcial de uma imagem; jogadores criando objetos; girar objeto individualmente; desfazer.

## Anti-objetivo
Jogador receber objeto oculto (nem os dados, nem o endereço da imagem).

## Caminhos considerados
1. **Objetos independentes com visibilidade própria (escolhido):** igual aos tokens; nada para "selecionar camada".
2. Camadas com pincel de revelação: feito e descartado por ser confuso.
3. Objetos com etiqueta de grupo: fica para depois, se fizer falta mostrar vários de uma vez.

## Comportamento
- Barra do mapa (mestre): "+ Objeto" abre Imagem / Nota / Desenho.
  - Imagem: escolhe o arquivo (até 4 MB); aparece no centro do mapa, oculta.
  - Nota: clica num ponto do mapa e escreve (até 80 caracteres).
  - Desenho: barra pequena com cor e espessura; cada traço é um objeto; "Concluir" sai do modo.
- Todo objeto nasce oculto.
- Clicar num objeto seleciona: contorno, e um menu ao lado com "Mostrar aos jogadores"/"Ocultar dos jogadores" e "Apagar".
- Imagem e nota: arrastar move. Imagem: puxar o canto redimensiona (mantém a proporção).
- Para o mestre, objeto oculto aparece meio transparente, com borda tracejada e selo "oculto".
- Jogadores só recebem objetos visíveis e não interagem com eles.
- Ordem: mapa, grade, objetos, névoa, tokens. Girar o mapa gira os objetos (a imagem gira junto).
- Cena oculta: jogadores não recebem objetos.
- Limite: 120 objetos por mapa.

## Decisões minhas
- Lógica em `src/lib/objects.ts` (puro, testado); interface em `src/app/mesa/[id]/MapObjects.tsx`.
- Redimensionar é a partir do centro.
- Traço não se move (só mostra/oculta/apaga).
- Paleta fixa de 6 cores.
