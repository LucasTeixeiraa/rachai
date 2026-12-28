# Plano de melhorias

Feito a partir das skills de avaliação (`.claude/skills`) em 28/12/2026. Esforço: P (pequeno), M (médio), G (grande).

## Etapa 1: defeitos (feita)

Imagem sem sobreposição, voltar do celular fecha o painel, aviso quando os valores mudam, letra grande e nomes longos sem rolagem lateral, "R$" junto do número, foco devolvido ao botão, região principal e botões de 44px. Cada item tem um teste em `qa/fluxos.mjs` ou uma medição em `qa/telas.mjs`. Também entrou a lixeira para excluir evento, com confirmação.

## Etapa 2: lançar mais rápido (feita)

O próximo item aparece sozinho, os preenchidos recolhem em uma linha, "Salvar e lançar outro" emenda gastos, o rascunho é gravado na hora da digitação, o item aparece no título da lista ("Uber: ida"), exclusões podem ser desfeitas por 10 segundos, há lembrete de backup por evento novo e busca de eventos (a partir de 5) e de gastos (a partir de 8).

## Etapa 3: computador e tablet (feita)

Formulário em duas colunas a partir de 960px, com taxa, pagamento e total sempre à vista, e cabeçalho até as bordas no tablet e no celular deitado.

## Novas funcionalidades

Já feitas: casal ou família com um Pix só, pagamento parcial, adiantamento ou Pix por fora, duplicar gasto, colar lista de itens, link do evento (cópia do momento, para ver ou continuar) e link do Pix, em que quem recebe copia o código com um toque.

| # | Funcionalidade | Para que serve | Esforço |
| --- | --- | --- | --- |
| E | Desconto ou cupom na conta | Repartido na proporção do consumo | P |
| G | Importar e exportar planilha | Trazer as planilhas antigas e guardar em Excel | M |
| H | Grupos salvos | Criar evento já com a turma de sempre | P |
| I | Categorias e gráfico | Quanto foi em comida, transporte, hospedagem | M |
| J | Moeda estrangeira | Cotação e IOF por gasto | M |
| K | Acerto único de vários eventos | Somar saldos de eventos com as mesmas pessoas | M |
| L | Ler a nota por foto | Preencher itens pela câmera. A leitura erra e exige conferência; vale um protótipo antes | G |
