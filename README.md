<img src="public/icon.svg" width="96" alt="">

# Rachaí

Lance os gastos do grupo e descubra quem manda Pix para quem, com o menor número de transferências.

**Usar agora: https://lucasteixeiraa.github.io/rachai/**

## O que faz

- **Eventos** com as pessoas do grupo. Nomes e chaves Pix de eventos anteriores aparecem como sugestão.
- **Gastos** com um ou vários itens. Em cada item você marca quem consumiu, em partes iguais ou diferentes (2x, 3x).
- **Taxa ou gorjeta** em percentual, em valor fixo ou sem taxa. Dá para tirar itens da taxa, como o couvert. O app sempre mostra o valor, a taxa e o total.
- **Um ou vários pagadores** na mesma conta, com conferência da soma.
- **Casal ou família** consome separado e acerta com um Pix só.
- **Compensação** em dois modos: pagar direto a quem recebe ou centralizar em uma pessoa.
- **Pix** com QR code e copia e cola já com o valor. Dá para registrar só uma parte paga, um adiantamento ou um Pix por fora.
- **Cobrar por link**: quem recebe no WhatsApp abre, escolhe o nome e copia o Pix com um toque, sem selecionar texto nem ter o app.
- **Link do evento**: abre uma cópia em outro aparelho, para conferir ou continuar. Os dados vão dentro do próprio link, sem servidor; quem tem o link vê tudo.
- **Rapidez**: duplicar gasto, colar uma lista de itens e desfazer exclusões.
- **Compartilhar** por imagem no WhatsApp: resumo ou prestação de contas detalhada, com ou sem chave Pix.

## Instalar

Abra o link no celular e escolha **Adicionar à tela de início** (no iPhone, pelo botão Compartilhar do Safari). No computador, use o ícone de instalar na barra de endereço do Chrome ou do Edge. Depois da primeira visita, funciona sem internet.

## Seus dados

Tudo fica só no navegador do seu aparelho. Não há servidor nem conta. Por isso:

- limpar os dados do navegador apaga os eventos. Use **Salvar backup** na tela inicial;
- os aparelhos não sincronizam. Para passar de um para outro, salve o backup em um e restaure no outro.

## Como a conta é feita

Os valores são guardados em centavos inteiros. A taxa é calculada sobre a soma dos itens que participam dela e repartida entre eles. Quando a divisão não é exata, os centavos que sobram são revezados entre as pessoas, então a soma sempre fecha.

No modo direto, o app separa os saldos no maior número possível de grupos que se zeram sozinhos, o que garante o mínimo de transferências para até 16 pessoas com saldo em aberto. Acima disso, usa uma aproximação que nunca passa de uma transferência a menos que o número de pessoas.

## Desenvolvimento

Requer Node 22 ou mais novo.

```sh
npm install
npm run dev        # servidor local
npm test           # testes de cálculo, Pix e armazenamento
npm run typecheck
npm run build
npm run icons      # regenera os PNGs a partir de public/icon.svg
npm run qa:fluxos  # percorre o app no Edge ou Chrome instalado, em celular e computador
npm run qa:telas   # fotografa e mede cada tela em 12 configurações de aparelho
```

Em `.claude/skills` há quatro roteiros para o Claude Code: `testar-app`, `avaliar-ux`, `avaliar-ui` e `avaliar-responsividade`. O que eles encontraram está em [PLANO.md](PLANO.md).

Cada push na branch `main` roda os testes e publica o site pelo GitHub Actions.

| Pasta | Conteúdo |
| --- | --- |
| `src/core` | Regras: divisão, compensação, Pix, formatação |
| `src/share` | Geração das imagens |
| `src/ui` | Telas |
| `src/store.ts` | Armazenamento local e backup |
