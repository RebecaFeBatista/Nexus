# Névoa com pincel e níveis — desenho

**Por quê:** revelar o mapa com retângulo, círculo e contorno é travado; o mestre quer "passar a borracha" onde quiser, com tamanho ajustável, e poder deixar áreas em penumbra em vez de só aberto/fechado.

## Objetivo
Trocar as formas da névoa por um pincel com tamanho e força ajustáveis; a névoa passa a ter níveis (0 a 100% de revelação).

## Decidido com o usuário
- Pincel no lugar de retângulo/círculo/livre (as formas somem da barra).
- Tamanho e força ajustáveis.
- Token de NPC/ameaça aparece para os jogadores só onde a revelação é maior que 50%.

## Fora do escopo
Névoa dinâmica (linha de visão, luz), pincel de borda suave (degradê), converter névoas antigas.

## Caminhos considerados
1. **Traços guardados como operações da névoa (escolhido):** cada passada é uma operação `s: "b"` com pontos, raio e nível. Reaproveita desfazer, giro e o filtro de tokens no servidor; borda lisa; mapas antigos seguem valendo.
2. Grade de células com nível: tamanho fixo, mas borda serrilhada, sem desfazer por passada e exige converter o que existe.
3. Pincel como quarta forma: mais barato, mas o pedido foi trocar.

## Comportamento
- Barra: `Revelar | Cobrir`, `Tamanho` (deslizante, raio de 1% a 12% da largura do mapa), `Força` 25/50/75/100%, `Desfazer`, `Cobrir tudo`, `Revelar tudo`, `Tirar névoa`.
- Revelar com força f deixa a área com revelação f; Cobrir com força f deixa com revelação 1 − f.
- Vale a última passada sobre cada ponto (não soma).
- Um círculo acompanha o cursor com o tamanho do pincel. Toque único pinta um ponto redondo.
- Desfazer remove a última passada inteira.
- Jogadores veem a névoa com opacidade 1 − revelação; mestre vê tudo com a camada a 60% (como hoje).
- Servidor não envia NPC/ameaça a jogadores onde revelação ≤ 50%.
- Operações antigas (retângulo, círculo, polígono) continuam válidas: `hide` = revelação 0, sem `hide` = 1.
- Limite: 300 operações por mapa (as mais antigas saem); até 120 pontos por passada.
- Girar o mapa gira as passadas e mantém o pincel redondo.

## Decisões minhas
- "Revelar tudo" é acréscimo (um retângulo cobrindo o mapa todo).
- O raio é guardado em % da largura do mapa, junto com a proporção do mapa na hora do traço, para o servidor medir distância sem conhecer a imagem.
- A lógica da névoa sai de `mesa.ts` para `src/lib/fog.ts` (puro, testável).
