// Percorre o app como uma pessoa faria e conta quantas ações cada tarefa exige.
// Uso: npm run qa:fluxos [-- texto-do-nome]
import { readFileSync, writeFileSync } from 'node:fs'
import { abrirApp, dados, emParalelo, limparSaida, SAIDA } from './lib.mjs'

const filtro = process.argv[2] ?? ''
limparSaida('fluxo-falha')
const app = await abrirApp()

const igual = (a, b, oque) => {
  if (a !== b) throw new Error(`${oque}: esperado ${JSON.stringify(b)}, veio ${JSON.stringify(a)}`)
}
const contem = (texto, parte, oque) => {
  if (!texto.replace(/\s+/g, ' ').includes(parte)) throw new Error(`${oque}: faltou "${parte}" em "${texto.replace(/\s+/g, ' ').slice(0, 200)}"`)
}

/** Cada ação da pessoa passa por aqui: é assim que se mede o esforço da tarefa. */
function pessoa(p) {
  const conta = { toques: 0, campos: 0 }
  const botao = (nome) => p.getByRole('button', { name: nome })
  return {
    p, conta, botao, salvar: p.getByRole('button', { name: 'Salvar', exact: true }),
    toca: async (alvo) => { conta.toques++; await (typeof alvo === 'string' ? botao(alvo).first() : alvo).click() },
    digita: async (alvo, valor) => { conta.campos++; await alvo.fill(valor) },
    resumo: () => p.getByRole('region', { name: 'Resumo' }).innerText(),
  }
}
const criarEvento = async (u, nome, pessoas) => {
  await u.toca('Novo evento')
  await u.digita(u.p.getByLabel('Nome do evento'), nome)
  await u.digita(u.p.getByLabel('Adicionar pessoa'), pessoas)
  await u.toca('Criar evento')
  await u.p.waitForURL(/#\/e\//)
}
const novoGasto = (u) => u.toca(u.p.getByRole('link', { name: 'Novo gasto' }))
const cartao = (u, titulo) => u.p.locator('section.card', { has: u.p.getByRole('heading', { name: titulo, exact: true }) })

const FLUXOS = {
  'primeiro gasto simples, do zero': async (u) => {
    await criarEvento(u, 'Bar', 'Ana, Bia, Caio')
    await novoGasto(u)
    await u.digita(u.p.getByLabel('O que foi'), 'Uber')
    await u.digita(u.p.getByLabel(/Valor do item 1/), '3000')
    await u.toca(cartao(u, 'Quem pagou').getByRole('button', { name: 'Ana' }))
    await u.toca(u.salvar)
    await u.p.goto(`${u.p.url()}/resumo`)
    contem(await u.resumo(), 'Bia Ana R$ 10,00', 'Pix da Bia')
    contem(await u.resumo(), 'Caio Ana R$ 10,00', 'Pix do Caio')
  },
  'conta de bar com taxa, couvert e dois pagadores': async (u) => {
    await criarEvento(u, 'Bar', 'Ana, Bia, Caio')
    await novoGasto(u)
    const item = (n) => u.p.locator('section.item').nth(n)
    await u.digita(u.p.getByLabel('O que foi'), 'Bar')
    await u.digita(u.p.getByLabel('Nome do item 1'), 'Pizza')
    await u.digita(u.p.getByLabel(/Valor do item 1/), '10000')
    await u.digita(u.p.getByLabel('Nome do item 2'), 'Cerveja')
    await u.digita(u.p.getByLabel(/Valor do item 2/), '4000')
    await u.toca(item(1).getByRole('button', { name: 'Ana' }))
    await u.toca(item(1).getByRole('button', { name: 'Caio' }))
    await u.toca(item(1).getByRole('button', { name: 'Partes diferentes' }))
    await u.toca('Mais uma parte para Caio')
    await u.toca('Mais uma parte para Caio')
    await u.digita(u.p.getByLabel('Nome do item 3'), 'Couvert')
    await u.digita(u.p.getByLabel(/Valor do item 3/), '3000')
    await u.toca(item(2).getByRole('button', { name: 'Todos' }))
    await u.toca('Percentual')
    await u.toca(item(2).getByRole('checkbox'))
    const pagou = cartao(u, 'Quem pagou')
    await u.toca(pagou.getByRole('button', { name: 'Ana', exact: true }))
    await u.toca(pagou.getByRole('checkbox'))
    await u.toca(pagou.getByRole('button', { name: 'Bia', exact: true }))
    await u.digita(u.p.getByLabel('Quanto Bia pagou'), '5000')
    await u.toca(u.salvar)
    contem(await u.p.getByRole('alert').innerText(), 'precisa bater', 'aviso de soma')
    await u.toca(pagou.getByRole('button', { name: 'Ajustar para R$ 134,00' }))
    await u.toca(u.salvar)
    await u.p.goto(`${u.p.url()}/resumo`)
    contem(await u.resumo(), 'Caio Ana R$ 76,33', 'Pix para Ana')
    contem(await u.resumo(), 'Caio Bia R$ 3,33', 'Pix para Bia')
  },
  'jantar de 8 itens sem tocar em adicionar': async (u) => {
    await u.p.goto(`${app.url}#/e/viagem/novo`)
    await u.digita(u.p.getByLabel('O que foi'), 'Jantar')
    const quem = [null, ['Rafael'], ['Tiago'], ['Marina', 'Júlia'], ['Júlia'], ['Helena'], ['Rafael', 'Tiago'], 'Todos']
    for (const [i, q] of quem.entries()) {
      const item = u.p.locator('section.item').nth(i)
      await u.digita(u.p.getByLabel(`Nome do item ${i + 1}`), `Prato ${i + 1}`)
      await u.digita(u.p.getByLabel(new RegExp(`Valor do item ${i + 1},`)), '2500')
      for (const nome of q === 'Todos' ? ['Todos'] : q ?? []) await u.toca(item.getByRole('button', { name: nome }))
      igual(await u.p.locator('section.item').count(), i + 2, 'linha vazia esperando')
      igual(await u.p.locator('.item-line').count(), i, 'itens recolhidos')
    }
    await u.toca('Percentual')
    await u.toca('12%')
    const altura = await u.p.evaluate(() => (document.querySelector('.item.waiting').getBoundingClientRect().bottom + scrollY) / innerHeight)
    if (altura > 1.6) throw new Error(`lista de itens ocupa ${altura.toFixed(1)} telas`)
    await u.toca(u.p.locator('.chip.person').first())
    await u.toca(u.salvar)
    contem(await u.p.getByRole('link', { name: /^Jantar/ }).innerText(), '8 itens', 'linha vazia não vira item')
    contem(await u.p.getByRole('link', { name: /^Jantar/ }).innerText(), 'R$ 224,00', 'total')
    await u.toca(u.p.getByRole('link', { name: /^Jantar/ }))
    await u.toca(u.p.getByRole('button', { name: /Prato 4/ }))
    await u.digita(u.p.getByLabel(/Valor do item 4,/), '3500')
    await u.toca(u.salvar)
    contem(await u.p.getByRole('link', { name: /^Jantar/ }).innerText(), 'R$ 235,20', 'item corrigido')
  },
  'três gastos em sequência': async (u) => {
    await criarEvento(u, 'Viagem', 'Ana, Bia')
    await novoGasto(u)
    for (const [i, nome] of ['Uber', 'Pedágio', 'Gasolina'].entries()) {
      igual(await u.p.getByLabel('O que foi').inputValue(), '', 'formulário limpo')
      if (i) igual(await u.p.getByLabel('O que foi').evaluate((e) => e === document.activeElement), true, 'cursor pronto')
      await u.digita(u.p.getByLabel('O que foi'), nome)
      await u.digita(u.p.getByLabel(/Valor do item 1/), '1000')
      await u.toca(cartao(u, 'Quem pagou').getByRole('button', { name: 'Ana' }))
      await u.toca(i < 2 ? 'Salvar e lançar outro' : u.salvar)
    }
    await u.p.waitForURL(/#\/e\/\w+$/)
    igual(await u.p.locator('.bills li').count(), 3, 'gastos salvos')
    await novoGasto(u)
    igual(await u.p.getByText('Recuperamos').count(), 0, 'sem rascunho sobrando')
  },
  'Enter anda pelos campos sem salvar pela metade': async (u) => {
    await u.p.goto(`${app.url}#/e/viagem/novo`)
    await u.p.getByLabel('O que foi').focus()
    for (const t of ['Bar', 'Enter', '1000', 'Enter', 'Suco', 'Enter', '700', 'Enter', 'Enter'])
      await (t === 'Enter' ? u.p.keyboard.press('Enter') : u.p.keyboard.type(t))
    contem(await u.p.locator('.save-total').innerText(), 'R$ 17,00', 'total digitado')
    igual(await u.p.locator('section.item').nth(1).locator('.share.on').count(), 1, 'consumidor marcado pelo teclado')
  },
  'campo tocado não foge ao recolher o item de cima': async (u) => {
    // Altura de celular com o teclado aberto, para haver rolagem de sobra.
    await u.p.setViewportSize({ width: 390, height: 440 })
    await u.p.goto(`${app.url}#/e/viagem/novo`)
    let mediu = 0
    for (let n = 1; n <= 7; n++) {
      const alvo = u.p.getByLabel(`Nome do item ${n}`)
      await alvo.evaluate((e) => scrollBy(0, e.getBoundingClientRect().top - 150))
      const antes = (await alvo.boundingBox()).y
      await alvo.click()
      await u.p.waitForTimeout(80)
      const depois = (await alvo.boundingBox()).y
      igual(await alvo.evaluate((e) => e === document.activeElement), true, `foco no item ${n}`)
      if (depois < 0 || depois > 300) throw new Error(`item ${n} saiu da vista: ${Math.round(depois)}px`)
      if (await u.p.evaluate(() => scrollY) > 0) {
        mediu++
        if (Math.abs(depois - antes) > 4) throw new Error(`item ${n} andou ${Math.round(depois - antes)}px`)
      }
      await alvo.fill(`Prato ${n}`)
      await u.p.getByLabel(new RegExp(`Valor do item ${n},`)).fill('1000')
      if (n > 1) await u.p.locator('section.item').nth(n - 1).getByRole('button', { name: 'Todos' }).click()
    }
    if (mediu < 4) throw new Error(`a página só rolou em ${mediu} itens; o teste não provou nada`)
  },
  'editar e excluir um gasto': async (u) => {
    await u.p.goto(`${app.url}#/e/viagem`)
    await u.toca(u.p.getByRole('link', { name: /Pedágio/ }))
    await u.digita(u.p.getByLabel(/Valor do item 1/), '20000')
    await u.toca(u.salvar)
    contem(await u.p.getByRole('link', { name: /Pedágio/ }).innerText(), 'R$ 200,00', 'valor editado')
    await u.toca(u.p.getByRole('link', { name: /Pedágio/ }))
    await u.toca('Excluir gasto')
    await u.toca('Toque de novo para excluir')
    await u.p.waitForURL(/viagem$/)
    igual(await u.p.getByRole('link', { name: /Pedágio/ }).count(), 0, 'gasto excluído')
  },
  'rascunho volta depois de recarregar': async (u) => {
    await u.p.goto(`${app.url}#/e/viagem/novo`)
    await u.digita(u.p.getByLabel('O que foi'), 'Mercado')
    await u.digita(u.p.getByLabel(/Valor do item 1/), '12345')
    await u.p.reload()
    igual(await u.p.getByLabel(/Valor do item 1/).inputValue(), '123,45', 'valor recuperado')
    await u.toca('Descartar')
    igual(await u.p.getByLabel('O que foi').inputValue(), '', 'rascunho descartado')
  },
  'cadastrar chave, copiar Pix, marcar pago e desfazer': async (u) => {
    await u.p.goto(`${app.url}#/e/viagem/resumo`)
    await u.toca(u.p.getByRole('button', { name: /Júlia Helena/ }))
    await u.toca('Cadastrar chave')
    await u.p.getByLabel('Tipo de chave').selectOption('email')
    await u.digita(u.p.getByLabel('Chave', { exact: true }), 'helena@exemplo.com')
    await u.toca(u.p.getByRole('button', { name: 'Salvar', exact: true }))
    await u.toca(u.p.getByRole('button', { name: /Júlia Helena/ }))
    await u.p.getByRole('img', { name: 'QR code Pix' }).waitFor()
    await u.toca('Copiar Pix copia e cola')
    await u.p.getByText('Código copiado.').waitFor()
    const codigo = await u.p.evaluate(() => navigator.clipboard.readText())
    contem(codigo, 'helena@exemplo.com', 'código copiado')
    contem(codigo, '540558.25', 'valor no código')
    await u.toca('Marcar como pago')
    contem(await u.resumo(), 'Desfazer', 'pago aparece na lista')
    await u.p.waitForTimeout(150) // o painel fechado ainda desfaz seu passo no histórico
    await u.p.reload()
    await u.toca('Desfazer')
    igual(await u.p.locator('.transfers button:not(.link)').count(), 4, 'Pix pendentes')
  },
  'compartilhar resumo e detalhado': async (u) => {
    await u.p.goto(`${app.url}#/e/viagem/resumo`)
    await u.toca('Compartilhar')
    await u.p.locator('.preview img').first().waitFor()
    igual(await u.p.locator('.preview img').count(), 1, 'imagens do resumo')
    await u.toca('Detalhado')
    await u.p.locator('.preview img').nth(1).waitFor()
    const n = await u.p.locator('.preview img').count()
    const baixados = []
    u.p.on('download', (d) => baixados.push(d.suggestedFilename()))
    await u.toca('Baixar')
    await u.p.waitForTimeout(1500)
    igual(baixados.length, n, 'arquivos baixados')
  },
  'centralizar em uma pessoa': async (u) => {
    await u.p.goto(`${app.url}#/e/viagem/resumo`)
    await u.toca('Centralizar em um')
    contem(await u.resumo(), 'Rafael Helena R$ 58,25', 'repasse')
    await u.p.getByLabel('Quem centraliza').selectOption({ label: 'Tiago' })
    contem(await u.resumo(), 'Tiago Rafael', 'novo centralizador')
  },
  'backup salva e restaura': async (u) => {
    await u.p.goto(app.url)
    const [d] = await Promise.all([u.p.waitForEvent('download'), u.toca('Salvar backup')])
    const buffer = readFileSync(await d.path())
    await u.toca(u.p.getByRole('link', { name: /Festival/ }))
    await u.toca('Editar evento e pessoas')
    await u.toca('Excluir evento')
    await u.toca(u.p.getByRole('dialog').getByRole('button', { name: 'Excluir', exact: true }))
    await u.p.getByText('Comece pelo evento').waitFor()
    await u.p.locator('input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer })
    await u.p.getByRole('link', { name: /Festival/ }).waitFor()
  },
  'só com teclado: Esc fecha e o foco volta': async (u) => {
    await u.p.goto(`${app.url}#/e/viagem/resumo`)
    const b = u.botao('Compartilhar')
    await b.focus()
    await u.p.keyboard.press('Enter')
    await u.p.getByRole('dialog').waitFor()
    await u.p.keyboard.press('Escape')
    await u.p.getByRole('dialog').waitFor({ state: 'detached' })
    igual(await b.evaluate((e) => e === document.activeElement), true, 'foco de volta no botão')
  },
  'voltar do aparelho fecha o painel e só depois sai da tela': async (u) => {
    const painel = u.p.getByRole('dialog')
    await u.p.goto(app.url)
    await u.toca(u.p.getByRole('link', { name: /Festival/ }))
    await u.toca('Editar evento e pessoas')
    await painel.waitFor()
    await u.p.goBack()
    await painel.waitFor({ state: 'detached' })
    contem(u.p.url(), '#/e/viagem', 'continua no evento')
    // Fechar pelo X não pode deixar um passo sobrando no histórico.
    await u.toca('Editar evento e pessoas')
    await u.toca('Fechar')
    await painel.waitFor({ state: 'detached' })
    await u.p.waitForTimeout(150)
    await u.p.goBack()
    await u.p.getByRole('heading', { name: 'Rachaí' }).waitFor()
    // Um painel que abre outro: voltar fecha o segundo.
    await u.p.goto(`${app.url}#/e/viagem/resumo`)
    await u.toca(u.p.getByRole('button', { name: /Júlia Helena/ }))
    await u.toca('Cadastrar chave')
    await u.p.waitForTimeout(150)
    igual(await painel.count(), 1, 'segundo painel aberto')
    await u.p.goBack()
    await painel.waitFor({ state: 'detached' })
    contem(u.p.url(), '/resumo', 'continua no resumo')
  },
  'criar evento não deixa painel no histórico': async (u) => {
    await u.p.goto(app.url)
    await criarEvento(u, 'Bar', 'Ana, Bia')
    await u.p.waitForTimeout(150)
    await u.p.goBack()
    await u.p.getByRole('heading', { name: 'Rachaí' }).waitFor()
    igual(await u.p.getByRole('dialog').count(), 0, 'painel fechado')
  },
  'avisa quando os valores mudam depois do envio': async (u) => {
    const aviso = u.p.getByText('Os valores mudaram desde o último envio')
    await u.p.goto(`${app.url}#/e/viagem/resumo`)
    await u.toca('Compartilhar')
    await u.p.locator('.preview img').waitFor()
    await u.toca('Baixar')
    await u.toca('Fechar')
    igual(await aviso.count(), 0, 'sem aviso logo após enviar')
    await u.toca(u.p.getByRole('button', { name: /Tiago Rafael/ }))
    await u.toca('Marcar como pago')
    igual(await aviso.count(), 0, 'marcar pago não é mudança')
    await u.p.goto(`${app.url}#/e/viagem`)
    await u.toca(u.p.getByRole('link', { name: /Pedágio/ }))
    await u.digita(u.p.getByLabel(/Valor do item 1/), '50000')
    await u.toca(u.salvar)
    await u.p.goto(`${app.url}#/e/viagem/resumo`)
    await aviso.waitFor()
    contem(await u.resumo(), 'era R$ 565,20', 'valor anterior')
    contem(await u.resumo(), 'já descontam', 'explica o Pix pago')
    contem(await u.resumo(), 'a mais', 'quem já pagou deve só a diferença')
    await u.toca('Compartilhar')
    await u.p.locator('.preview img').waitFor()
    await u.toca('Baixar')
    await u.toca('Fechar')
    igual(await aviso.count(), 0, 'aviso some ao reenviar')
  },
  'textos da imagem não se sobrepõem (extremo)': async (u) => {
    // Anota onde cada texto foi desenhado e procura retângulos que se cruzam.
    await u.p.addInitScript(() => {
      window.textos = new Map()
      const original = CanvasRenderingContext2D.prototype.fillText
      CanvasRenderingContext2D.prototype.fillText = function (t, x, y) {
        const m = this.measureText(t)
        const esq = this.textAlign === 'right' ? x - m.width : this.textAlign === 'center' ? x - m.width / 2 : x
        const lista = window.textos.get(this.canvas) ?? []
        lista.push({ t, l: esq, r: esq + m.width, top: y - m.actualBoundingBoxAscent, b: y + m.actualBoundingBoxDescent })
        window.textos.set(this.canvas, lista)
        return original.apply(this, arguments)
      }
    })
    await u.p.goto(`${app.url}#/e/extremo/resumo`)
    await u.toca('Compartilhar')
    await u.p.locator('.preview img').first().waitFor()
    await u.toca('Detalhado')
    await u.p.waitForTimeout(1200)
    const r = await u.p.evaluate(() => {
      const ruins = []
      let total = 0
      for (const [canvas, l] of window.textos) for (let i = 0; i < l.length; i++) {
        total++
        const a = l[i]
        if (a.r > canvas.width - 20 || a.l < 20) ruins.push(`fora da imagem: ${a.t}`)
        for (let k = i + 1; k < l.length; k++) {
          const c = l[k]
          if (a.l < c.r + 6 && c.l < a.r + 6 && a.top < c.b && c.top < a.b) ruins.push(`"${a.t}" sobre "${c.t}"`)
        }
      }
      return { ruins: [...new Set(ruins)], total }
    })
    if (r.total < 100) throw new Error(`só ${r.total} textos medidos; o teste não provou nada`)
    if (r.ruins.length) throw new Error(`${r.ruins.length} sobreposições: ${r.ruins.slice(0, 3).join('; ')}`)
  },
  'excluir evento pede confirmação': async (u) => {
    const painel = u.p.getByRole('dialog')
    const guardados = () => u.p.evaluate(() => JSON.parse(localStorage.getItem('rachai:v1')).length)
    await u.p.goto(app.url)
    const antes = await guardados()
    const lixeira = u.p.getByRole('button', { name: /^Excluir Festival/ })
    await u.toca(lixeira)
    contem(await painel.innerText(), 'Festival', 'nome na confirmação')
    contem(await painel.innerText(), 'primeiros segundos', 'aviso')
    await u.toca('Cancelar')
    await painel.waitFor({ state: 'detached' })
    igual(await guardados(), antes, 'cancelar mantém')
    await u.p.waitForTimeout(150)
    await u.toca(lixeira)
    await u.p.goBack()
    await painel.waitFor({ state: 'detached' })
    igual(await guardados(), antes, 'voltar mantém')
    // Também por dentro do evento.
    await u.toca(u.p.getByRole('link', { name: /Festival/ }))
    await u.toca('Editar evento e pessoas')
    await u.toca('Excluir evento')
    await u.p.getByRole('heading', { name: 'Excluir evento?' }).waitFor()
    await u.toca('Cancelar')
    await painel.waitFor({ state: 'detached' })
    igual(await guardados(), antes, 'cancelar por dentro mantém')
    await u.p.waitForTimeout(150)
    await u.p.goBack()
    await u.toca(lixeira)
    await u.toca(painel.getByRole('button', { name: 'Excluir', exact: true }))
    await painel.waitFor({ state: 'detached' })
    igual(await guardados(), antes - 1, 'excluiu só um')
    igual(await lixeira.count(), 0, 'saiu da lista')
    await u.toca('Desfazer')
    await lixeira.waitFor()
    igual(await guardados(), antes, 'desfez a exclusão')
  },
  'casal consome separado e faz um Pix só': async (u) => {
    await u.p.goto(app.url)
    await u.toca('Novo evento')
    await u.digita(u.p.getByLabel('Nome do evento'), 'Praia')
    await u.digita(u.p.getByLabel('Adicionar pessoa'), 'Ana, Bia, Caio, Duda')
    await u.toca('Adicionar')
    await u.toca('Juntar quem paga junto')
    const escolha = u.p.getByRole('group', { name: 'Quem paga junto' })
    await u.toca(escolha.getByRole('button', { name: 'Caio' }))
    await u.toca(escolha.getByRole('button', { name: 'Duda' }))
    // Salva sem tocar em "Juntar": tem que valer do mesmo jeito.
    await u.toca('Criar evento')
    await u.p.waitForURL(/#\/e\//)
    await novoGasto(u)
    await u.digita(u.p.getByLabel('O que foi'), 'Aluguel')
    await u.digita(u.p.getByLabel(/Valor do item 1/), '40000')
    await u.toca(cartao(u, 'Quem pagou').getByRole('button', { name: 'Ana' }))
    await u.toca(u.salvar)
    await u.p.goto(`${u.p.url()}/resumo`)
    contem(await u.resumo(), 'Caio e Duda Ana R$ 200,00', 'um Pix pelo casal')
    contem(await u.resumo(), 'Bia Ana R$ 100,00', 'os outros não mudam')
    contem(await u.resumo(), 'Caio e Duda, juntos 0,00 200,00 −200,00', 'soma do casal')
    await u.toca('Editar evento e pessoas')
    await u.p.getByLabel('Pix com').selectOption({ label: 'Duda' })
    await u.toca(u.salvar)
    contem(await u.resumo(), 'Duda e Caio Ana R$ 200,00', 'troca quem faz o Pix')
    await u.p.waitForTimeout(150)
    await u.toca('Editar evento e pessoas')
    await u.toca(u.p.getByRole('button', { name: /^Separar/ }))
    await u.toca(u.salvar)
    contem(await u.resumo(), 'Caio Ana R$ 100,00', 'separado de novo')
  },
  'pagamento parcial e adiantamento': async (u) => {
    await u.p.goto(`${app.url}#/e/viagem/resumo`)
    await u.toca(u.p.getByRole('button', { name: /Tiago Rafael/ }))
    await u.toca('Pagou só uma parte')
    await u.digita(u.p.getByLabel('Quanto já foi pago'), '10000')
    contem(await u.p.getByRole('dialog').innerText(), 'Ficam faltando R$ 571,17', 'quanto falta')
    await u.toca(u.p.getByRole('dialog').getByRole('button', { name: 'Registrar' }))
    contem(await u.resumo(), 'Tiago Rafael R$ 571,17 já mandou R$ 100,00', 'saldo restante')
    contem(await u.resumo(), 'Marina Rafael R$ 565,20', 'os outros não mudam')
    igual(await u.p.getByText('Os valores mudaram').count(), 0, 'parte paga não é mudança')
    await u.p.waitForTimeout(150)
    await u.toca(u.p.getByRole('button', { name: /Tiago Rafael/ }))
    await u.toca('Marcar como pago')
    igual(await u.p.getByRole('button', { name: /Tiago Rafael/ }).count(), 0, 'quitado')
    await u.p.waitForTimeout(150)
    await u.toca('Registrar adiantamento')
    await u.toca(u.p.getByRole('dialog').getByRole('button', { name: 'Registrar' }))
    contem(await u.p.getByRole('alert').innerText(), 'quem mandou', 'exige as pessoas')
    await u.p.getByLabel('Quem mandou').selectOption({ label: 'Marina' })
    await u.p.getByLabel('Quem recebeu').selectOption({ label: 'Rafael' })
    await u.digita(u.p.getByLabel('Valor do pagamento'), '6520')
    await u.toca(u.p.getByRole('dialog').getByRole('button', { name: 'Registrar' }))
    contem(await u.resumo(), 'Marina Rafael R$ 500,00 já mandou R$ 65,20', 'adiantamento abatido')
  },
  'desfazer gasto e item excluídos': async (u) => {
    await u.p.goto(`${app.url}#/e/viagem`)
    const ordem = () => u.p.locator('.bills').innerText()
    const antes = await ordem()
    await u.toca(u.p.getByRole('link', { name: /Pedágio/ }))
    await u.toca('Excluir gasto')
    await u.toca('Toque de novo para excluir')
    await u.p.waitForURL(/#\/e\/viagem$/)
    igual(await u.p.getByRole('link', { name: /Pedágio/ }).count(), 0, 'gasto saiu')
    await u.toca('Desfazer')
    igual(await ordem(), antes, 'voltou ao mesmo lugar')
    await novoGasto(u)
    await u.digita(u.p.getByLabel('Nome do item 1'), 'Pizza')
    await u.digita(u.p.getByLabel(/Valor do item 1/), '1000')
    await u.digita(u.p.getByLabel('Nome do item 2'), 'Suco')
    await u.toca('Remover item 2')
    igual(await u.p.getByLabel('Nome do item 2').inputValue(), '', 'item saiu')
    await u.toca('Desfazer')
    igual(await u.p.getByLabel('Nome do item 2').inputValue(), 'Suco', 'item voltou')
  },
  'busca gastos e eventos': async (u) => {
    await u.p.goto(`${app.url}#/e/viagem`)
    await u.digita(u.p.getByLabel('Buscar gasto, item ou quem pagou'), 'pedagio')
    igual(await u.p.locator('.bills li').count(), 1, 'acha sem acento')
    contem(await u.p.getByRole('region', { name: 'Gastos' }).innerText(), '1 gasto, R$ 198,27', 'soma da busca')
    await u.digita(u.p.getByLabel('Buscar gasto, item ou quem pagou'), 'xyz')
    contem(await u.p.getByRole('region', { name: 'Gastos' }).innerText(), 'Nenhum gasto com essa busca', 'busca vazia')
    await u.p.evaluate(() => {
      const [e] = JSON.parse(localStorage.getItem('rachai:v1'))
      const outros = ['Bar', 'Churrasco', 'Cinema', 'Show'].map((name, i) => ({ ...e, id: 'o' + i, name, bills: [] }))
      localStorage.setItem('rachai:v1', JSON.stringify([e, ...outros]))
    })
    await u.p.goto(app.url)
    await u.p.reload()
    await u.digita(u.p.getByLabel('Buscar evento, pessoa ou gasto'), 'churras')
    igual(await u.p.locator('.events li').count(), 1, 'evento pelo nome')
    await u.digita(u.p.getByLabel('Buscar evento, pessoa ou gasto'), 'gasolina')
    contem(await u.p.locator('.events').innerText(), 'gastos encontrados', 'evento pelo gasto')
  },
  'lembra do backup uma vez por evento': async (u) => {
    const lembrete = u.p.getByText('ainda não tem backup')
    await u.p.goto(app.url)
    await lembrete.waitFor()
    await u.toca('Salvar agora')
    igual(await lembrete.count(), 0, 'some depois de salvar')
    await u.p.reload()
    await u.p.getByRole('link', { name: /Festival/ }).waitFor()
    igual(await lembrete.count(), 0, 'não volta para o mesmo evento')
  },
  'item aparece no título da lista': async (u) => {
    await u.p.goto(`${app.url}#/e/viagem/novo`)
    await u.digita(u.p.getByLabel('O que foi'), 'Uber')
    await u.digita(u.p.getByLabel('Nome do item 1'), 'ida')
    await u.digita(u.p.getByLabel(/Valor do item 1/), '1000')
    await u.toca(u.p.locator('.chip.person').first())
    await u.toca(u.salvar)
    await u.p.getByRole('link', { name: /Uber: ida/ }).waitFor()
  },
  'colunas do formulário': async (u) => {
    await u.p.goto(`${app.url}#/e/viagem/novo`)
    for (let n = 1; n <= 8; n++) {
      await u.p.getByLabel(`Nome do item ${n}`).fill(`Prato ${n}`)
      await u.p.getByLabel(new RegExp(`Valor do item ${n},`)).fill('1000')
      if (n > 1) await u.p.locator('section.item').nth(n - 1).getByRole('button', { name: 'Todos' }).click()
    }
    const x = async (l) => (await l.boundingBox()).x
    const taxa = cartao(u, 'Taxa ou gorjeta')
    const lado = (await x(taxa)) > (await x(u.p.locator('section.item').first())) + 100
    igual(lado, u.p.viewportSize().width >= 960, 'taxa ao lado dos itens só no computador')
    await u.p.evaluate(() => scrollTo(0, 1e6))
    const total = await u.p.locator('.save-total').boundingBox()
    if (total.y < 0 || total.y + total.height > u.p.viewportSize().height) throw new Error('total fora da vista')
  },
  'Pix por link: escolhe o nome e copia com um toque': async (u) => {
    await u.p.goto(`${app.url}#/e/viagem/resumo`)
    await u.toca('Compartilhar')
    await u.toca('Pix para copiar')
    contem(await u.p.getByRole('dialog').innerText(), 'Sem chave válida: Helena', 'aviso de quem não tem chave')
    await u.toca('Enviar link')
    const texto = await u.p.evaluate(() => window.enviado)
    contem(texto, 'Marina → Rafael: R$ 565,20', 'mensagem para o grupo')
    if (texto.length > 700) throw new Error(`mensagem com ${texto.length} letras: o WhatsApp corta em "Ler mais"`)
    // Quem recebe: outro aparelho, sem nada guardado.
    const amigo = await app.novoContexto('iphone-390')
    const q = amigo.pagina
    await q.goto(texto.match(/http\S+/)[0])
    await q.getByRole('link', { name: /Marina/ }).first().click()
    await q.getByRole('button', { name: 'Copiar código Pix' }).click()
    await q.getByRole('button', { name: 'Código copiado' }).waitFor()
    const codigo = await q.evaluate(() => navigator.clipboard.readText())
    if (!/^000201\S*[\s\S]*6304[0-9A-F]{4}$/.test(codigo)) throw new Error(`código com sobra: ${codigo}`)
    contem(codigo, '+5521987654321', 'chave no código')
    contem(codigo, '5406565.20', 'valor no código')
    await q.getByRole('button', { name: /Copiar só a chave/ }).click()
    await q.getByRole('button', { name: 'Copiar código Pix' }).waitFor()
    igual(await q.evaluate(() => navigator.clipboard.readText()), '(21) 98765-4321', 'só a chave')
    igual(await q.evaluate(() => localStorage.getItem('rachai:v1')), null, 'nada guardado em quem recebe')
    await q.goBack()
    await q.getByRole('heading', { name: 'Toque no seu nome para pagar' }).waitFor()
    if (amigo.erros.length) throw new Error(amigo.erros[0])
    await amigo.contexto.close()
  },
  'cobrar uma pessoa com link, mesmo se a cópia falhar': async (u) => {
    await u.p.goto(`${app.url}#/e/viagem/resumo`)
    await u.toca(u.p.getByRole('button', { name: /Marina Rafael/ }))
    await u.toca('Cobrar com link')
    const link = await u.p.evaluate(() => window.enviado.match(/http\S+/)[0])
    await u.toca('Enviar só o código')
    const codigo = await u.p.evaluate(() => window.enviado)
    if (!/^000201.*6304[0-9A-F]{4}$/.test(codigo)) throw new Error('a mensagem tem algo além do código')
    await u.p.goto(link)
    contem(await u.p.locator('main').innerText(), 'Marina manda R$ 565,20 para Rafael', 'abre direto na cobrança')
    await u.p.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('sem permissão')) })
    await u.toca('Copiar código Pix')
    igual(await u.p.getByLabel(/Não deu para copiar sozinho/).inputValue(), codigo, 'código para copiar à mão')
    await u.p.goto(`${link.slice(0, -30)}`)
    await u.p.getByRole('heading', { name: 'Este link não abriu' }).waitFor()
  },
  'link do evento: outra pessoa vê, guarda e continua': async (u) => {
    await u.p.goto(`${app.url}#/e/viagem/resumo`)
    const antes = (await u.p.locator('.transfers').innerText()).replace(/\s+/g, ' ')
    await u.toca('Compartilhar')
    await u.toca('Link do evento')
    await u.toca('Enviar link')
    const link = await u.p.evaluate(() => window.enviado.match(/http\S+/)[0])
    await u.p.goto(link)
    await u.p.getByText('Este evento já está neste aparelho.').waitFor()
    const amigo = await app.novoContexto('iphone-390')
    const q = amigo.pagina
    await q.goto(link)
    await q.locator('.transfers').waitFor()
    igual((await q.locator('.transfers').innerText()).replace(/\s+/g, ' '), antes, 'mesmos Pix')
    igual(await q.getByRole('button', { name: /Registrar|Editar|Desfazer|Compartilhar/ }).count(), 0, 'nada para alterar')
    await q.getByRole('link', { name: 'Gastos' }).click()
    await q.locator('.bills summary').first().click()
    await q.locator('.bill-details li').first().waitFor()
    igual(await q.evaluate(() => localStorage.getItem('rachai:v1')), null, 'só vendo, nada guardado')
    await q.getByRole('button', { name: 'Guardar neste aparelho' }).click()
    await q.getByRole('link', { name: 'Novo gasto' }).click()
    await q.getByLabel('O que foi').fill('Táxi')
    await q.getByLabel(/Valor do item 1/).fill('5000')
    await q.locator('.chip.person').first().click()
    await q.getByRole('button', { name: 'Salvar', exact: true }).click()
    await q.getByRole('link', { name: /Táxi/ }).waitFor()
    // Devolve a versão nova para quem criou.
    await q.getByRole('link', { name: /Resumo/ }).click()
    await q.getByRole('button', { name: 'Compartilhar' }).click()
    await q.getByRole('button', { name: 'Link do evento' }).click()
    await q.getByRole('button', { name: 'Enviar link' }).click()
    const volta = await q.evaluate(() => window.enviado.match(/http\S+/)[0])
    await amigo.contexto.close()
    await u.p.goto(volta)
    contem(await u.p.locator('.view-note').innerText(), 'mais antiga', 'avisa que a daqui é antiga')
    await u.toca('Trocar pelo do link')
    await u.p.goto(u.p.url().replace('/resumo', ''))
    await u.p.getByRole('link', { name: /Táxi/ }).waitFor()
    igual(await u.p.evaluate(() => JSON.parse(localStorage.getItem('rachai:v1'))[0].people[0].pix?.key), '21987654321', 'mantém a chave que já estava aqui')
    await u.toca('Desfazer')
    igual(await u.p.getByRole('link', { name: /Táxi/ }).count(), 0, 'desfazer devolve a versão anterior')
  },
  'duplicar gasto': async (u) => {
    await u.p.goto(`${app.url}#/e/viagem`)
    const n = await u.p.locator('.bills li').count()
    await u.toca(u.p.getByRole('link', { name: /Pedágio/ }))
    await u.toca('Duplicar gasto')
    await u.p.getByText('Cópia de Pedágio').waitFor()
    await u.digita(u.p.getByLabel('O que foi'), 'Pedágio volta')
    await u.toca(u.salvar)
    await u.p.getByRole('link', { name: /Pedágio volta/ }).waitFor()
    igual(await u.p.locator('.bills li').count(), n + 1, 'um gasto a mais')
    const [a, b] = await u.p.evaluate(() => JSON.parse(localStorage.getItem('rachai:v1'))[0].bills.filter((b) => b.title.startsWith('Pedágio')))
    igual(JSON.stringify(b.payers), JSON.stringify(a.payers), 'mesmo pagador')
    if (a.id === b.id || a.items[0].id === b.items[0].id) throw new Error('a cópia ficou presa ao original')
  },
  'colar lista de itens': async (u) => {
    await u.p.goto(`${app.url}#/e/viagem/novo`)
    await u.digita(u.p.getByLabel('O que foi'), 'Bar')
    await u.toca('Colar lista de itens')
    await u.digita(u.p.getByLabel(/Um item por linha/), 'Pizza 45,90\nSuco: R$ 12\nCerveja 3 x 9,50\nTotal 86,40')
    contem(await u.p.getByRole('dialog').innerText(), 'Ficou de fora: Total 86,40', 'avisa o que ignorou')
    await u.toca('Adicionar 3 itens, R$ 86,40')
    igual(await u.p.locator('.item-line').count(), 3, 'itens criados')
    // Colar várias linhas direto no nome do item também oferece separar.
    await u.p.getByLabel('Nome do item 4').focus()
    await u.p.evaluate(() => {
      const clipboardData = new DataTransfer()
      clipboardData.setData('text', 'Água 5\nCafé 7,50')
      document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }))
    })
    await u.toca('Adicionar 2 itens, R$ 12,50')
    await u.toca(u.p.locator('.chip.person').first())
    await u.toca(u.salvar)
    contem(await u.p.getByRole('link', { name: /Bar/ }).first().innerText(), 'R$ 98,90', 'total do gasto')
  },
  'funciona sem internet': async (u) => {
    await u.p.goto(app.url)
    await u.p.evaluate(() => navigator.serviceWorker.ready)
    await u.p.waitForTimeout(500)
    await u.p.context().setOffline(true)
    await u.p.reload()
    await u.p.getByRole('link', { name: /Festival/ }).waitFor()
  },
}

const casos = Object.entries(FLUXOS).filter(([n]) => n.includes(filtro))
  .flatMap(([nome, f]) => ['iphone-390', 'notebook-1366'].map((aparelho) => ({ nome, f, aparelho })))
const resultados = await emParalelo(casos.map(({ nome, f, aparelho }) => async () => {
  const vazio = /^(primeiro|conta|três)/.test(nome)
  const { contexto, pagina, erros } = await app.novoContexto(aparelho, vazio ? undefined : dados(nome.includes('extremo') ? 'extremo' : 'viagem'))
  const u = pessoa(pagina)
  let falha = ''
  try {
    if (vazio) await pagina.goto(app.url)
    await f(u)
    if (erros.length) falha = `erro no console: ${erros[0]}`
  } catch (e) {
    falha = String(e.message).split('\n').slice(0, 3).join(' ')
    await pagina.screenshot({ path: `${SAIDA}/fluxo-falha-${nome.replace(/[^\p{L}\d]+/gu, '-').slice(0, 40)}-${aparelho}.png` }).catch(() => {})
  }
  await contexto.close()
  return { nome, aparelho, falha, ...u.conta }
}))
await app.fechar()

for (const r of resultados) console.log(`${r.falha ? 'FALHOU' : 'ok    '} ${r.aparelho.padEnd(14)} ${r.nome} (${r.toques} toques, ${r.campos} campos)${r.falha ? `\n       ${r.falha}` : ''}`)
const falhas = resultados.filter((r) => r.falha).length
console.log(`\n${resultados.length - falhas} de ${resultados.length} fluxos passaram`)
writeFileSync(`${SAIDA}/fluxos.json`, JSON.stringify(resultados, null, 1))
process.exit(falhas ? 1 : 0)
