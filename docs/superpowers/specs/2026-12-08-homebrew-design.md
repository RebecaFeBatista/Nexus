# Homebrew de habilidades, rituais e equipamentos

## Por quê

Hoje toda habilidade, ritual e item da ficha é digitado na mão, ficha por ficha. O mestre quer criar o conteúdo próprio uma vez e usar em várias fichas, inclusive nas dos jogadores da campanha.

## O que entra

- **Acervo**: três abas novas, **Habilidades**, **Rituais** e **Equipamentos**, com os mesmos campos da ficha.
  - Habilidade: nome, tipo, descrição.
  - Ritual: nome, elemento, círculo, execução, alcance, alvo, duração, resistência, efeito.
  - Equipamento: nome, categoria (0 a IV), espaços, descrição.
- **Ficha**: ao lado de "+ Adicionar" em Habilidades, Inventário e Rituais, um botão **"Do acervo"** que abre uma lista com busca. Clicar num registro copia ele para a ficha, já preenchido.
- **Ficha**: em cada habilidade, item e ritual já escrito, a ação **"Salvar no acervo"** cria o registro no acervo de quem está editando.
- **Jogadores**: na ficha que está numa campanha, a lista "Do acervo" mostra também o homebrew do mestre daquela campanha, marcado como "do mestre". O jogador só copia; não edita nem vê o resto do acervo do mestre.
- O filtro de campanha que o Acervo já tem vale aqui: registro sem campanha aparece em todas as campanhas do mestre; registro com campanha só nelas.

## O que não entra

- Ficha ligada ao acervo: editar o original não muda as fichas que já copiaram.
- Aviso de "tem versão nova" na cópia.
- Publicar homebrew na Comunidade.
- Ataques no acervo.

## O que seria um fracasso

- Jogador conseguir ler NPCs, pistas, ameaças ou qualquer outra coisa do acervo do mestre por esse caminho.
- A aba "Itens" que já existe (documentos e objetos entregues na mesa) se misturar com os equipamentos da ficha.

## Caminhos considerados

1. **Copiar para a ficha** (escolhido): a ficha segue independente, nada quebra se o original for apagado, e o jogador pode ajustar a própria cópia.
2. **Ficha ligada ao acervo**: atualiza tudo de uma vez, mas apagar do acervo quebra fichas e a ficha do jogador passa a depender do acervo de outra pessoa.
3. **Cópia com "atualizar"**: meio-termo; pode ser acrescentado depois em cima do caminho 1.

## Como fica por dentro

- `src/lib/acervo.ts`: `VAULT_KINDS` ganha `"habilidade"`, `"ritual"` e `"equip"`. `VaultData` ganha `hb: Habilidade | Ritual | Item | null`, limpo por `cleanData` conforme o tipo (valores fora das listas de `rules.ts` caem no padrão; textos cortados nos mesmos limites da ficha). A descrição do equipamento usa o `desc` que já existe. Esses tipos não usam imagem nem áudio.
- Módulo puro novo `src/lib/homebrew.ts` (testável com `node:test`): limpar cada tipo, converter registro do acervo em entrada da ficha e o contrário, e a busca por nome sem acento.
- Rota nova `GET /api/sheets/[id]/homebrew`: exige que a ficha seja do usuário. Devolve o homebrew dele mais o dos mestres das campanhas em que essa ficha está (`members.sheet_id`), só dos três tipos e respeitando o filtro de campanha. Cada registro vem com `mine: boolean`.
- "Salvar no acervo" usa o `POST /api/vault` que já existe.
- `FichaClient.tsx`: componente novo `HomebrewPicker` em arquivo próprio; a ficha só chama.
- `AcervoClient.tsx`: as três abas com formulário próprio, reaproveitando `GlideSelect` e as listas de `rules.ts`.
- O item da ficha continua `{nome, cat, esp}`: a descrição do equipamento fica só no acervo e aparece na lista do seletor.

## Decisões minhas (corrija se quiser)

- Nome da aba: "Equipamentos", para não confundir com "Itens".
- Limite de 500 registros do acervo continua valendo para tudo junto.
- O seletor fica aberto depois de copiar, para puxar vários de uma vez; mostra "adicionado" no registro copiado.
- Copiar duas vezes o mesmo registro é permitido (dois itens iguais no inventário é normal).

## Como conferir

- Testes de `homebrew.ts`.
- No navegador, com o banco de teste: mestre cria um de cada tipo; copia para ficha própria; jogador da campanha vê e copia na ficha dele; jogador de fora não vê; "Salvar no acervo" cria o registro; a rota não devolve NPC, pista nem ameaça.
