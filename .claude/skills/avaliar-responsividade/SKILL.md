---
name: avaliar-responsividade
description: Avalia como o app Rachaí se adapta a cada tela (celular pequeno, Android, iPhone, deitado, teclado aberto, letra grande, tablet, notebook e monitor), com fotos e medições automáticas. Use quando o usuário falar em responsividade, celular, iPhone, Android, tablet, computador, tela cortada, texto quebrado, botão difícil de tocar ou "ficou estranho no meu aparelho", e depois de mudar layout ou CSS.
---

# Avaliar a responsividade

O uso principal é no celular, com uma mão, muitas vezes na mesa do bar. O computador é o segundo caso: conferir e lançar muitos gastos de uma viagem.

## 1. Fotografar e medir

Rode os dois conjuntos ao mesmo tempo (cerca de 40 segundos no total):

```bash
mkdir -p qa/saida
npm run -s build
(npm run -s qa:telas > qa/saida/comum.log 2>&1) & (npm run -s qa:telas -- --dados=extremo > qa/saida/extremo.log 2>&1) & wait
cat qa/saida/comum.log; sed '/## Rolagem/,$d' qa/saida/extremo.log
```

`extremo` usa 14 pessoas, nomes longos e valores altos: é onde o layout costuma quebrar. Para repetir só um caso: `npm run qa:telas -- --aparelho=android-360 --tela=resumo`. Os aparelhos ficam em `qa/lib.mjs` e as telas em `qa/telas.mjs`; uma tela nova no app precisa entrar lá.

## 2. Olhar as pranchas

Abra `qa/saida/tela-viagem-prancha-<tela>.png` com Read, uma por tela, e depois as `tela-extremo-` das telas com achados. A medição não vê tudo. Procure:

- valor ou nome quebrado em lugar ruim, como "R$" em uma linha e o número em outra
- botão flutuante ou barra fixa cobrindo conteúdo
- quanto da tela o cabeçalho e a barra de salvar tomam com o teclado aberto ou o celular deitado
- espaço desperdiçado no computador, ou faixa de cor que não chega à borda
- a ação principal visível sem rolar

## 3. Interpretar as regras

| Regra | Por que importa |
| --- | --- |
| `rolagem-lateral`, `fora-da-tela` | A página inteira balança e botões podem sumir. É sempre defeito. Corrija primeiro o elemento que causa: os outros são consequência |
| `toque-bloqueado` | Algo cobre o botão ou a página está deslocada. Tão grave quanto um botão quebrado |
| `toque-minusculo`, `toque-pequeno` | Alvos abaixo de 24px são defeito; entre 24 e 44px dependem da frequência de uso |
| `zoom-no-iphone` | O Safari dá zoom sozinho em campos com letra menor que 16px |
| `texto-cortado`, `dica-cortada` | Aceitável em nome muito longo, ruim em texto do próprio app |
| `barra-ocupa-a-tela` | Sobra pouco para ver o que se digita |

## 4. Responder

Uma tabela: problema, onde acontece (aparelho e tela), gravidade, correção proposta. Gravidade alta impede ou engana, média atrapalha, baixa incomoda. Descarte falso alarme dizendo por quê. Mostre ao usuário a prancha que prova o achado mais importante. Só corrija se ele pediu; depois de corrigir, rode de novo e compare. Lembre que é o motor do Chrome simulando os tamanhos: o Safari do iPhone precisa de conferência em aparelho real.
