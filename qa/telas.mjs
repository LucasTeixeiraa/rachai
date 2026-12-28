// Fotografa cada tela em cada aparelho e mede problemas de layout e acessibilidade.
// Uso: npm run qa:telas [-- --aparelho=iphone] [-- --tela=resumo] [-- --dados=extremo]
import { readFileSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'
import { abrirApp, APARELHOS, dados, emParalelo, limparSaida, SAIDA } from './lib.mjs'

const opcao = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split('=')[1] ?? ''
const tipo = opcao('dados') || 'viagem'
const axe = readFileSync('node_modules/axe-core/axe.min.js', 'utf8')
// Rodada filtrada usa outro prefixo para não apagar a rodada completa.
const prefixo = `tela-${tipo}-${[opcao('aparelho'), opcao('tela')].filter(Boolean).map((f) => `filtro-${f}-`).join('')}`
limparSaida(prefixo)
const app = await abrirApp()
const id = tipo === 'viagem' ? 'viagem' : 'extremo'

const botao = (p, nome) => p.getByRole('button', { name: nome }).first().click()
/** Envia um link pelo painel de compartilhar e devolve o endereço que a outra pessoa receberia. */
const linkEnviado = async (p, aba) => {
  await p.goto(`${app.url}#/e/${id}/resumo`)
  await botao(p, 'Compartilhar')
  await botao(p, aba)
  await botao(p, 'Enviar link')
  return p.evaluate(() => window.enviado.match(/http\S+/)[0])
}
const TELAS = {
  'compartilhar-pix': { chave: tipo === 'extremo', abre: async (p) => { await p.goto(`${app.url}#/e/${id}/resumo`); await botao(p, 'Compartilhar'); await botao(p, 'Pix para copiar'); await botao(p, 'Prefiro enviar o código') } },
  'compartilhar-evento': { abre: async (p) => { await p.goto(`${app.url}#/e/${id}/resumo`); await botao(p, 'Compartilhar'); await botao(p, 'Link do evento'); await botao(p, 'Com chaves Pix') } },
  'link-pix-lista': { chave: true, abre: async (p) => p.goto(await linkEnviado(p, 'Pix para copiar')) },
  'link-pix': { chave: true, abre: async (p) => { await p.goto(await linkEnviado(p, 'Pix para copiar')); await p.locator('.transfers a').first().click(); await botao(p, 'Copiar código Pix') } },
  'link-evento-gastos': { abre: async (p) => { const l = await linkEnviado(p, 'Link do evento'); await p.evaluate(() => localStorage.setItem('rachai:v1', '[]')); await p.goto(l.replace(/resumo$/, 'gastos')); await p.reload(); await p.locator('.bills summary').first().click() } },
  'link-evento-resumo': { abre: async (p) => p.goto(await linkEnviado(p, 'Link do evento')) },
  'link-quebrado': { abre: (p) => p.goto(`${app.url}#/pix/1abc/abrir`) },
  'colar-itens': { abre: async (p) => { await p.goto(`${app.url}#/e/${id}/novo`); await botao(p, 'Colar lista de itens'); await p.getByLabel(/Um item por linha/).fill('Pizza grande de calabresa com borda 89,90\nSuco 12\nCerveja 3 x 9,50\nSubtotal 130,40') } },
  'gasto-existente': { abre: async (p) => { await p.goto(`${app.url}#/e/${id}`); await p.locator('.bills a').last().click(); await p.getByRole('button', { name: 'Duplicar gasto' }).scrollIntoViewIfNeeded() } },
  'inicio-vazio': { vazio: true, abre: (p) => p.goto(app.url) },
  inicio: { abre: (p) => p.goto(app.url) },
  'novo-evento': { abre: async (p) => { await p.goto(app.url); await botao(p, 'Novo evento') } },
  'excluir-evento': { abre: async (p) => { await p.goto(app.url); await p.getByRole('button', { name: /^Excluir / }).first().click() } },
  'valores-mudaram': {
    abre: async (p) => {
      await p.goto(`${app.url}#/e/${id}/resumo`)
      await p.locator('.transfers button').first().waitFor()
      // Finge que a imagem enviada tinha outros valores.
      await p.evaluate((id) => {
        const l = JSON.parse(localStorage.getItem('rachai:v1'))
        const e = l.find((x) => x.id === id)
        const [a, b, c] = e.people.map((x) => x.id)
        e.told = { by: 'sent', transfers: [{ from: a, to: b, cents: 12345 }, { from: b, to: c, cents: 6789 }] }
        localStorage.setItem('rachai:v1', JSON.stringify(l))
      }, id)
      await p.reload()
    },
  },
  casal: { abre: async (p) => { await p.goto(`${app.url}#/e/${id}`); await botao(p, 'Editar evento e pessoas'); await botao(p, 'Juntar quem paga junto'); await p.locator('.group-pick .chip').first().click(); await p.locator('.group-pick').scrollIntoViewIfNeeded() } },
  adiantamento: { abre: async (p) => { await p.goto(`${app.url}#/e/${id}/resumo`); await botao(p, 'Registrar adiantamento') } },
  'parte-paga': { abre: async (p) => { await p.goto(`${app.url}#/e/${id}/resumo`); await p.locator('.transfers button').first().click(); await botao(p, 'Pagou só uma parte'); await p.getByLabel('Quanto já foi pago').fill('10000'); await p.locator('.part').scrollIntoViewIfNeeded() } },
  pessoas: { abre: async (p) => { await p.goto(`${app.url}#/e/${id}`); await botao(p, 'Editar evento e pessoas'); await p.getByRole('dialog').getByRole('button', { name: 'Pix' }).first().click() } },
  gastos: { abre: (p) => p.goto(`${app.url}#/e/${id}`) },
  'novo-gasto': {
    abre: async (p) => {
      await p.goto(`${app.url}#/e/${id}/novo`)
      await p.getByLabel('O que foi').fill('Restaurante')
      await p.getByLabel(/Valor do item 1/).fill('15990')
      await p.getByLabel('Nome do item 2').fill('Suco')
      await p.getByLabel(/Valor do item 2/).fill('4200')
      await botao(p, 'Percentual')
      await botao(p, 'Partes diferentes')
      await p.locator('.chip.person').first().click()
      await p.getByLabel('Mais de uma pessoa').check()
      await p.locator('.chip.person').nth(1).click()
    },
  },
  resumo: { abre: (p) => p.goto(`${app.url}#/e/${id}/resumo`) },
  compartilhar: { abre: async (p) => { await p.goto(`${app.url}#/e/${id}/resumo`); await botao(p, 'Compartilhar'); await p.locator('.preview img').first().waitFor() } },
  pix: { abre: async (p) => { await p.goto(`${app.url}#/e/${id}/resumo`); await p.locator('.transfers button').first().click() } },
}

const comChaves = (eventos) => {
  for (const e of eventos) for (const p of e.people) p.pix = { type: 'email', key: 'nome.bem.comprido.para.teste@exemplo.com.br' }
  return eventos
}

const motivo = (e) => {
  const linhas = String(e.message).replace(/\u001b\[\d+m/g, '').split('\n').map((x) => x.replace(/^[\s-]+/, ''))
  return [...new Set([linhas[0], ...linhas.filter((x) => /intercepts|outside|not visible/.test(x))])].slice(0, 3).join(' / ')
}

/** Roda dentro da página. Só mede o que está visível e, com painel aberto, só o painel. */
function medir(toque) {
  const raiz = document.querySelector('dialog[open]') ?? document.body
  const larg = document.documentElement.clientWidth
  const nome = (e) => `${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? `.${e.className.trim().split(/\s+/)[0]}` : ''} "${(e.getAttribute('aria-label') || e.textContent || e.getAttribute('placeholder') || '').trim().slice(0, 30)}"`
  const achados = []
  const add = (regra, e, valor) => achados.push({ regra, alvo: nome(e), valor })
  if (document.documentElement.scrollWidth > larg + 1) achados.push({ regra: 'rolagem-lateral', alvo: 'página', valor: `${document.documentElement.scrollWidth}px em ${larg}px` })
  const rola = (e) => { for (let p = e.parentElement; p && p !== raiz; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX)) return true; return false }
  for (const e of raiz.querySelectorAll('*')) {
    const r = e.getBoundingClientRect()
    if (!r.width || !r.height || e.closest('svg') !== null && e.tagName !== 'svg') continue
    const s = getComputedStyle(e)
    if ((r.right > larg + 1 || r.left < -1) && !rola(e)) add('fora-da-tela', e, `${Math.round(r.left)} a ${Math.round(r.right)}px`)
    if (s.overflowX === 'hidden' && e.scrollWidth > e.clientWidth + 1) add('texto-cortado', e, `${e.scrollWidth}px em ${e.clientWidth}px`)
    if (e.matches('input:not([type=checkbox]):not([type=file])')) {
      if (toque && parseFloat(s.fontSize) < 16) add('zoom-no-iphone', e, s.fontSize)
      if (e.placeholder && !e.value) {
        const c = document.createElement('canvas').getContext('2d')
        c.font = s.font
        const cabe = e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)
        if (c.measureText(e.placeholder).width > cabe + 1) add('dica-cortada', e, `"${e.placeholder}"`)
      }
    }
    if (toque && e.matches('button, a[href], select, input:not([type=file])')) {
      const alvo = e.closest('label') ?? e
      const a = alvo.getBoundingClientRect()
      if (a.width < 44 || a.height < 40) add(a.width < 24 || a.height < 24 ? 'toque-minusculo' : 'toque-pequeno', e, `${Math.round(a.width)}x${Math.round(a.height)}px`)
    }
    if (e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(s.fontSize) < 12 && !e.closest('[aria-hidden]')) add('letra-pequena', e, s.fontSize)
  }
  const altura = raiz === document.body ? document.documentElement.scrollHeight : raiz.scrollHeight
  const fixos = [...raiz.querySelectorAll('.save-bar')].reduce((h, e) => h + e.getBoundingClientRect().height, 0)
  if (fixos > innerHeight * 0.35) achados.push({ regra: 'barra-ocupa-a-tela', alvo: 'barra de salvar', valor: `${Math.round((fixos / innerHeight) * 100)}% da altura` })
  return { achados, telas: Number((altura / innerHeight).toFixed(1)) }
}

const aparelhos = Object.keys(APARELHOS).filter((a) => a.includes(opcao('aparelho')))
const telas = Object.keys(TELAS).filter((t) => t.includes(opcao('tela')))
const linhas = (await emParalelo(aparelhos.map((aparelho) => async () => {
  const saida = []
  for (const tela of telas) {
    const t = TELAS[tela]
    const { contexto, pagina, erros } = await app.novoContexto(aparelho, t.vazio ? undefined : t.chave ? comChaves(dados(tipo)) : dados(tipo))
    const arquivo = `${SAIDA}/${prefixo}${tela}--${aparelho}.png`
    try {
      const achadosAbrir = []
      // Se um toque falhar, fotografa mesmo assim: a foto costuma mostrar o motivo.
      await t.abre(pagina).catch((e) => achadosAbrir.push({ regra: 'toque-bloqueado', alvo: tela, valor: motivo(e) }))
      await pagina.evaluate(() => document.fonts.ready)
      await pagina.waitForTimeout(150)
      const { achados, telas: altura } = await pagina.evaluate(medir, !!APARELHOS[aparelho].toque)
      await pagina.evaluate(axe)
      const a = await pagina.evaluate(() => axe.run(document.querySelector('dialog[open]') ?? document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'], resultTypes: ['violations'] }))
      for (const v of a.violations) for (const n of v.nodes) achados.push({ regra: `axe:${v.id}`, alvo: n.target.join(' '), valor: v.help })
      for (const e of erros) achados.push({ regra: 'erro-no-console', alvo: 'página', valor: e })
      await pagina.screenshot({ path: arquivo })
      saida.push({ tela, aparelho, altura, achados: [...achadosAbrir, ...achados], arquivo })
    } catch (e) {
      saida.push({ tela, aparelho, altura: 0, arquivo: null, achados: [{ regra: 'nao-abriu', alvo: tela, valor: motivo(e) }] })
    }
    await contexto.close()
  }
  return saida
}))).flat()
await app.fechar()

// Uma prancha por tela, com todos os aparelhos lado a lado: dá para comparar em uma olhada.
const ALT = 620
await Promise.all(telas.map(async (tela) => {
  const fotos = await Promise.all(linhas.filter((l) => l.tela === tela && l.arquivo).map(async (l) => {
    const img = await sharp(l.arquivo).resize({ height: ALT, width: 820, fit: 'inside' }).png().toBuffer({ resolveWithObject: true })
    return { nome: l.aparelho, data: img.data, w: img.info.width }
  }))
  const filas = [[]]
  for (const f of fotos) {
    if (filas.at(-1).reduce((s, x) => s + x.w + 16, 16) + f.w > 1900) filas.push([])
    filas.at(-1).push(f)
  }
  const partes = []
  let largura = 0
  filas.forEach((fila, n) => {
    let x = 16
    for (const f of fila) {
      partes.push({ input: Buffer.from(`<svg width="${Math.max(f.w, 180)}" height="24"><text y="17" font-family="Arial" font-size="15" fill="#fff">${f.nome}</text></svg>`), left: x, top: 8 + n * (ALT + 40) })
      partes.push({ input: f.data, left: x, top: 34 + n * (ALT + 40) })
      x += Math.max(f.w, 170) + 16
    }
    largura = Math.max(largura, x + 20)
  })
  await sharp({ create: { width: largura, height: filas.length * (ALT + 40) + 8, channels: 3, background: '#5b5b66' } })
    .composite(partes).png().toFile(`${SAIDA}/${prefixo}prancha-${tela}.png`)
}))

// Na tela sai um resumo por regra; a lista completa, foto por foto, fica no JSON.
const EXEMPLOS = 4
const grupos = new Map()
for (const l of linhas) for (const a of l.achados) {
  const g = grupos.get(a.regra) ?? { ajuda: a.regra.startsWith('axe:') ? a.valor : '', alvos: new Map(), onde: new Set(), telas: new Set() }
  const alvo = a.alvo.replace(/\d+/g, 'N')
  if (!g.alvos.has(alvo)) g.alvos.set(alvo, `${a.alvo}${g.ajuda ? '' : `: ${a.valor}`} [${l.tela}, ${l.aparelho}]`)
  g.onde.add(l.aparelho)
  g.telas.add(l.tela)
  grupos.set(a.regra, g)
}
const texto = [`# Medições (${tipo}): ${linhas.length} fotos, ${grupos.size} tipos de problema`, '',
  ...[...grupos].sort((a, b) => a[0].localeCompare(b[0])).flatMap(([regra, g]) => [
    `## ${regra}${g.ajuda ? `: ${g.ajuda}` : ''}`,
    `${g.alvos.size} elemento(s) em ${[...g.telas].join(', ')}; ${g.onde.size === aparelhos.length ? 'todos os aparelhos' : [...g.onde].join(', ')}`,
    ...[...g.alvos.values()].slice(0, EXEMPLOS).map((x) => `- ${x}`),
    ...(g.alvos.size > EXEMPLOS ? [`- e mais ${g.alvos.size - EXEMPLOS}`] : []), '']),
  '## Rolagem: altura de cada tela, em alturas de visor', '',
  ...telas.map((t) => `- ${t}: ${linhas.filter((l) => l.tela === t).map((l) => `${l.aparelho} ${l.altura}`).join(', ')}`)].join('\n')
writeFileSync(`${SAIDA}/${prefixo}medicoes.json`, JSON.stringify(linhas, null, 1))
writeFileSync(`${SAIDA}/${prefixo}relatorio.md`, texto)
console.log(texto)
console.log(`\nPranchas em ${SAIDA}/${prefixo}prancha-*.png`)
