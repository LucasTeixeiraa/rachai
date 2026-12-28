---
name: testar-app
description: Testa o app Rachaí de ponta a ponta (tipos, cálculos, compilação e os fluxos reais no navegador, em celular e computador). Use sempre que o usuário pedir para testar, conferir, validar ou ver se algo quebrou, depois de qualquer mudança em src/, antes de commit ou publicação, e quando relatarem um valor errado, mesmo que a palavra "teste" não apareça.
---

# Testar o Rachaí

O app mexe com o dinheiro das pessoas e guarda tudo só no aparelho delas. Os dois erros mais caros são **conta errada** e **dado perdido**; procure por eles primeiro.

## 1. Rodar tudo

As quatro verificações são independentes. Rode juntas, em uma única chamada:

```bash
(npm run -s typecheck > qa/saida/tipos.log 2>&1; echo "tipos: $?") &
(npm test > qa/saida/testes.log 2>&1; echo "cálculos: $?") &
(npm run -s qa:fluxos > qa/saida/fluxos.log 2>&1; echo "fluxos: $?") &
wait; tail -30 qa/saida/fluxos.log
```

Crie `qa/saida` antes, se não existir. Zero é sucesso. `qa:fluxos` já compila o app e usa o Edge ou o Chrome instalado, em janela invisível. Para um só fluxo: `npm run qa:fluxos -- "couvert"`. Para testar o site no ar: `QA_URL=https://lucasteixeiraa.github.io/rachai/ npm run qa:fluxos`.

## 2. Investigar cada falha

Leia a mensagem e a foto `qa/saida/fluxo-falha-*.png`. Se a falha não se repetir, rode o fluxo várias vezes antes de culpar o robô: falha que só aparece com o computador ocupado costuma ser gravação feita tarde demais, e gravação tardia perde dado. Decida se o defeito é do app ou do teste e diga qual. Só mude a expectativa de um teste se a regra do app mudou de propósito; ajustar o teste para ele passar esconde o erro.

## 3. Cobrir o que mudou

Se a mudança criou ou alterou comportamento, acrescente o caso:

- regra de cálculo, compensação ou Pix: `tests/core.test.ts`
- gravação, leitura ou backup: `tests/store.test.ts`
- algo que a pessoa faz na tela: um fluxo em `qa/fluxos.mjs`

Casos que já deram problema ou são fáceis de esquecer: centavos que não dividem exato, item fora da taxa, vários pagadores, pessoa sem consumo, Pix já pago e gasto alterado depois, recarregar a página antes de salvar outro evento, dados corrompidos, uso sem internet.

Em `tests/viagem.ts` os valores vêm de uma viagem real com nomes trocados. O repositório é público: nunca coloque nomes, chaves Pix ou planilhas verdadeiras nele.

## 4. Responder

Diga o resultado de cada verificação com números, as falhas com o passo que as reproduz, e o que **não** foi testado. O robô usa o motor do Chrome: Safari do iPhone, o menu de compartilhar do celular e o pagamento em um banco só dá para confirmar em aparelho real.
