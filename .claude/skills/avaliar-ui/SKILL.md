---
name: avaliar-ui
description: Avalia a interface visual do app Rachaí (hierarquia, consistência, cores, contraste, tipografia, tema claro e escuro, textos e as imagens enviadas no WhatsApp). Use quando o usuário pedir avaliação de UI, visual, layout, design, cores ou aparência, disser que algo está feio, poluído ou diferente do resto, e depois de criar ou mudar componentes.
---

# Avaliar a interface

## A identidade

Compare com o que o app já é, não com um gosto genérico. Tudo sai da moeda de um real sendo repartida e das cédulas:

- **Petróleo** no cabeçalho e no que está selecionado. **Dourado** só na ação principal e no total. Se duas coisas douradas disputam a mesma tela, uma está errada.
- **Cor de pessoa** vem das cédulas (`COLORS` em `src/ui/kit.tsx`) e identifica gente, nunca estado.
- **Verde** é a receber, **vermelho** é a pagar ou apagar. O sinal (+ ou −) acompanha a cor, para quem não distingue as duas.
- **Gabarito** em títulos e valores, **Figtree** no resto. Números alinhados à direita.
- Cores e fontes ficam em variáveis no topo de `src/style.css`; as imagens repetem os valores em `src/share/image.ts`. Mudou um, confira o outro.

## 1. Gerar as fotos

```bash
npm run -s build
(npm run -s qa:telas -- --aparelho=390) & (npm run -s qa:telas -- --aparelho=1366) & wait
```

As pranchas saem em `qa/saida/tela-viagem-filtro-390-prancha-*.png` e `-filtro-1366-`, com claro e escuro lado a lado. O relatório traz contraste e acessibilidade (regras `axe:`).

## 2. Olhar cada tela

- **Hierarquia:** semicerre os olhos. O que salta é o que a pessoa procura ali? No resumo, é quem paga, quanto e para quem.
- **Consistência:** mesmo papel, mesma forma. Compare botões, cartões, espaços e cantos entre as telas.
- **Densidade:** listas longas continuam fáceis de varrer? Linhas iguais têm algo que as diferencie?
- **Tema escuro:** bordas e itens selecionados ainda se distinguem?
- **Estados:** vazio, carregando, erro, desabilitado, foco do teclado.
- **Texto:** frases curtas, português do dia a dia, o botão diz o que faz, sem termos técnicos.

## 3. Olhar as imagens do WhatsApp

São a parte do app que mais gente vê. Gere o resumo e o detalhado em Compartilhar e abra em tamanho real. Depois reduza a 40% da largura, que é como aparecem na conversa: nomes e valores ainda dão para ler?

## 4. Responder

Até dez achados, do mais visível ao menos, cada um com tela, o que está errado, por que atrapalha e a mudança exata (variável, tamanho, texto). Marque separado o que é defeito (contraste reprovado, corte) e o que é opinião de design. Só altere o código se o usuário pediu.
