---
name: avaliar-ux
description: Avalia a experiência de uso do app Rachaí percorrendo tarefas reais, contando toques e procurando pontos de confusão, erro e retrabalho. Use quando o usuário pedir avaliação de UX, usabilidade ou facilidade de uso, disser que algo está confuso, demorado ou com passos demais, perguntar o que melhorar no app, ou antes de criar uma tela ou fluxo novo.
---

# Avaliar a experiência de uso

Avalie pelo que a pessoa consegue fazer, não pela aparência (isso é da skill `avaliar-ui`).

## Quem usa

- **Quem lança:** uma pessoa só, no celular, às vezes com pressa e barulho, com a conta na mão. Quer lançar rápido e não errar.
- **Quem recebe a imagem no WhatsApp:** não tem o app. Quer saber em 5 segundos quanto deve e para quem, e conferir se desconfiar.

## 1. Medir as tarefas

```bash
npm run qa:fluxos
```

A saída traz toques e campos por tarefa. Compare com a rodada anterior ou com estas referências: o primeiro gasto simples, do zero, em até 5 toques e 4 campos; compartilhar em até 3 toques a partir do resumo; um jantar de 8 itens, com uma correção depois de salvar, em até 16 toques e 18 campos. Tarefas repetidas (lançar um item, marcar quem consumiu) pesam mais que as raras: economizar um toque por item em uma conta de 12 itens vale mais que um toque na criação do evento.

## 2. Percorrer com olhos de pessoa

Abra o app (`npm run dev` e o navegador embutido, ou as pranchas de `qa:telas`) e faça de verdade:

1. Jantar com 8 itens, taxa de 12%, couvert fora da taxa, dois pagadores.
2. Corrigir um item errado em um gasto de ontem.
3. Mandar o resumo no grupo e, no dia seguinte, marcar quem já pagou.
4. Alguém entrou no evento no segundo dia.
5. Voltar ao app depois de um mês e achar uma viagem antiga.

Em cada passo pergunte: sei o que fazer agora? O app mostrou que funcionou? Se eu errar ou sair sem querer, perco algo? O nome do botão diz o que acontece? Tive que lembrar ou calcular algo que o app já sabe?

## 3. Situações que costumam falhar

Voltar do celular com painel aberto; toque em falso ao rolar; excluir sem desfazer; estado vazio; mensagem de erro longe do campo; ação que muda valores já enviados a alguém; troca de aparelho; uso só com teclado e leitor de tela.

## 4. Responder

Veja antes o `PLANO.md`: não apresente como novidade o que já está lá; diga se continua valendo. Liste no máximo dez achados, do mais ao menos importante, neste formato:

**[Alta|Média|Baixa] O que a pessoa sente.** Onde acontece e como reproduzir. Proposta. Esforço: pequeno, médio ou grande.

Alta: perde dado, erra valor ou não termina a tarefa. Média: termina com esforço ou dúvida. Baixa: incômodo. Separe o que você **observou** do que **supõe**: suposição vira pergunta ao usuário ou teste com gente de verdade. Feche com o que está bom e não deve mudar.
