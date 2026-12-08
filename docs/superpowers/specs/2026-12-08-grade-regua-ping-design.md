# Grade, régua e ping no mapa — desenho

**Por quê:** os mapas são cenários livres, sem quadriculado; falta como contar distância (regra usa quadrados de 1,5 m) e como apontar um lugar para o grupo.

## Decidido com o usuário
- Grade padrão por cima do mapa (sem alinhamento com a arte).
- Grade e ping guardados na cena (todos veem igual); régua só na tela de quem mede.

## Caminhos considerados
1. **Grade e ping na cena, régua local (escolhido):** segue o caminho do mapa/efeitos sonoros; a régua responde na hora.
2. Régua compartilhada ao vivo: com consulta a cada 2 s chegaria aos pulos.
3. Grade local: cada um contaria quadrados diferentes.

## Comportamento
- **Grade:** o mestre liga/desliga por mapa e escolhe quantos quadrados cabem na largura (5 a 60, padrão 20). Linhas finas e discretas, sob a névoa e os tokens. 1 quadrado = 1,5 m. Acompanha giro (quadrado continua do mesmo tamanho) e recorte.
- **Régua:** botão para mestre e jogadores. Arrasta de A a B: linha e rótulo "9 m · 6 q" (quadrados arredondados para 0,5). Ao soltar, some. Sem grade, usa 20 quadrados na largura.
- **Ping:** duplo clique/toque em ponto vazio do mapa. Círculo pulsando com o nome de quem marcou, para todos, por 4 s. Um ping novo substitui o anterior. Chega aos outros em até 2 s (consulta). Ping antigo não reaparece ao recarregar.
- Cena oculta: jogadores não recebem ping nem grade.

## Decisões minhas
- Tokens não encaixam na grade.
- Ping aparece mesmo sobre névoa.
- Com régua ou névoa ativa, duplo clique não gera ping.

## Fora do escopo
Grade hexagonal, alinhamento fino com a arte, régua com várias paradas, encaixe de tokens.
