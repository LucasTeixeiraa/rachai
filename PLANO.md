# Plano de melhorias

Feito a partir das skills de avaliação (`.claude/skills`) em 28/12/2026. Esforço: P (pequeno), M (médio), G (grande).

## Etapa 1: corrigir defeitos

| # | O que acontece | Onde | Correção | Esforço |
| --- | --- | --- | --- | --- |
| 1 | Na imagem enviada, nome longo fica por cima do valor e o número sai ilegível | Tabela de pessoas e lista de gastos, com valores de R$ 10 mil ou mais | Medir o valor antes e cortar o nome no espaço que sobra | P |
| 2 | Voltar do celular com um painel aberto sai da tela em vez de fechar o painel | Todos os painéis | Abrir painel cria um passo no histórico | M |
| 3 | Mudar um gasto depois de um Pix pago altera os outros valores sem avisar; a imagem já enviada fica errada | Resumo | Avisar que os valores mudaram e sugerir reenviar | M |
| 4 | A página balança para os lados e corta o total | Letra do celular aumentada; nomes ou valores muito longos | Totais e listas quebram em vez de empurrar a tela | M |
| 5 | "R$" em uma linha e o número em outra | Cabeçalho em celulares de 360px | Não separar o valor; reduzir a letra quando faltar espaço | P |
| 6 | Ao fechar um painel, o foco do teclado se perde | Todos os painéis | Devolver o foco ao botão que abriu | P |
| 7 | Leitor de tela não acha o conteúdo principal; botões de quantidade têm 34px | Formulário de gasto | Marcar a região principal; botões de 44px | P |

## Etapa 2: lançar mais rápido

Já feito: o próximo item aparece sozinho, os preenchidos recolhem em uma linha, "Salvar e lançar outro" emenda gastos e o rascunho é gravado na hora da digitação.

| # | Melhoria | Esforço |
| --- | --- | --- |
| 8 | Mostrar o item na lista de gastos, para distinguir "Uber: ida" de "Uber: volta" | P |
| 10 | Desfazer depois de excluir | P |
| 11 | Lembrar de salvar backup depois de um evento novo | P |
| 12 | Busca de eventos e gastos | P |

## Etapa 3: computador e tablet

| # | Melhoria | Esforço |
| --- | --- | --- |
| 13 | Formulário em duas colunas: itens de um lado, taxa, pagamento e total do outro | M |
| 14 | Cabeçalho até a borda no tablet e no celular deitado | P |

## Novas funcionalidades

| # | Funcionalidade | Para que serve | Esforço |
| --- | --- | --- | --- |
| A | Casal ou família paga junto | Consumo separado, um Pix só. Diminui as transferências | M |
| B | Pagamento parcial ou avulso | Registrar "mandou só R$ 100" ou um adiantamento | P |
| C | Colar lista de itens | Colar "Pizza 45,90" em várias linhas cria os itens de uma vez | P |
| D | Duplicar gasto | Uber, gasolina e pedágio repetidos | P |
| E | Desconto ou cupom na conta | Repartido na proporção do consumo | P |
| F | Link do evento | Abre o evento em outro aparelho, só para ver ou para continuar, sem servidor. Quem tem o link vê os dados | M |
| G | Importar e exportar planilha | Trazer as planilhas antigas e guardar em Excel | M |
| H | Grupos salvos | Criar evento já com a turma de sempre | P |
| I | Categorias e gráfico | Quanto foi em comida, transporte, hospedagem | M |
| J | Moeda estrangeira | Cotação e IOF por gasto | M |
| K | Acerto único de vários eventos | Somar saldos de eventos com as mesmas pessoas | M |
| L | Ler a nota por foto | Preencher itens pela câmera. A leitura erra e exige conferência; vale um protótipo antes | G |
