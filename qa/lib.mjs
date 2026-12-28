// Base compartilhada: compila o app, serve a versão final e abre o navegador instalado.
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { build, preview } from 'vite'
import { viagem } from '../tests/viagem.ts'

export const SAIDA = 'qa/saida'

/** Tamanhos reais de uso. `toque` liga eventos de toque e regras de celular. */
export const APARELHOS = {
  'celular-320': { w: 320, h: 568, toque: true },
  'android-360': { w: 360, h: 740, toque: true },
  'iphone-390': { w: 390, h: 844, toque: true },
  'iphone-390-escuro': { w: 390, h: 844, toque: true, tema: 'dark' },
  'iphone-390-letra-grande': { w: 390, h: 844, toque: true, letra: 150 },
  'iphone-390-teclado': { w: 390, h: 440, toque: true },
  'celular-430': { w: 430, h: 932, toque: true },
  'celular-deitado': { w: 844, h: 390, toque: true },
  'tablet-768': { w: 768, h: 1024, toque: true },
  'notebook-1366': { w: 1366, h: 768 },
  'notebook-1366-escuro': { w: 1366, h: 768, tema: 'dark' },
  'monitor-1920': { w: 1920, h: 1080 },
}

const NOMES = { A: 'Rafael', B: 'Tiago', C: 'Marina', D: 'Júlia', E: 'Helena' }

/** Dados fictícios. "viagem" é o caso comum; "extremo" força nomes longos, muita gente e valores altos. */
export function dados(tipo) {
  const v = structuredClone(viagem)
  v.name = 'Festival no Rio'
  v.updatedAt = 1
  v.people.forEach((p) => (p.name = NOMES[p.id]))
  v.people[0].pix = { type: 'phone', key: '21987654321' }
  if (tipo === 'viagem') return [v]
  const nomes = ['Maria Fernanda Albuquerque', 'Wolfeschlegelsteinhausen', 'Zé', 'João Pedro', 'Ana', 'Bia', 'Caio', 'Duda', 'Edu', 'Fê', 'Gabi', 'Hugo', 'Iara', 'Lia']
  const people = nomes.map((name, i) => ({ id: `p${i}`, name, color: i }))
  people[1].with = 'p0' // casal de nomes enormes
  const todos = Object.fromEntries(people.map((p) => [p.id, 1]))
  const bill = (i, title, cents, payers) => ({
    id: `x${i}`, title, date: '2026-09-10', fee: { kind: 'percent', percent: 12.5 }, payers,
    items: [{ id: `x${i}a`, name: '', cents, hasFee: true, shares: todos }],
  })
  return [{
    ...v, id: 'extremo', name: 'Casamento da Maria Fernanda e do João Pedro em Fernando de Noronha', people, done: [],
    bills: [
      bill(1, 'Aluguel da casa de praia com piscina e churrasqueira', 4899990, [{ personId: 'p0', cents: 0 }]),
      bill(2, 'Buffet', 12345678, [{ personId: 'p1', cents: 10000000 }, { personId: 'p3', cents: 3888888 }]),
      bill(3, 'Pão', 350, [{ personId: 'p4', cents: 0 }]),
    ],
  }, v]
}

/** Troca o menu de compartilhar do aparelho, que o robô não alcança, por uma caixa que guarda o texto enviado. */
export const falsoCompartilhar = () => {
  navigator.share = async (d) => { window.enviado = d.text }
  // Copia de verdade, mas lê só o que esta página copiou: os aparelhos simulados dividem a mesma área de transferência.
  const area = navigator.clipboard
  if (!area) return
  const copiar = area.writeText.bind(area)
  let copiado = ''
  area.writeText = async (t) => { await copiar(t); copiado = t }
  area.readText = async () => copiado
}

export function limparSaida(prefixo) {
  mkdirSync(SAIDA, { recursive: true })
  for (const f of readdirSync(SAIDA)) if (f.startsWith(prefixo)) rmSync(`${SAIDA}/${f}`)
}

/** Reaproveita a compilação se nada mudou; assim duas avaliações podem rodar juntas. */
function compilado() {
  if (!existsSync('dist/index.html')) return false
  const pasta = (d) => readdirSync(d, { recursive: true }).map((f) => `${d}/${f}`)
  const fontes = [...pasta('src'), ...pasta('public'), 'index.html', 'vite.config.ts', 'package-lock.json']
  const feito = statSync('dist/index.html').mtimeMs
  return fontes.every((f) => statSync(f).mtimeMs <= feito)
}

export async function abrirApp() {
  // QA_URL testa um site já publicado em vez da versão local.
  let url = process.env.QA_URL
  let servidor
  if (!url) {
    if (!compilado()) await build({ logLevel: 'error' })
    servidor = await preview({ logLevel: 'error', preview: { port: 0, host: '127.0.0.1' } })
    url = `http://127.0.0.1:${servidor.httpServer.address().port}/`
  }
  let navegador
  for (const channel of ['msedge', 'chrome'])
    navegador ??= await chromium.launch({ channel }).catch(() => undefined)
  if (!navegador) throw new Error('Instale o Edge ou o Chrome para rodar esta avaliação.')

  const novoContexto = async (nome, eventos) => {
    const a = APARELHOS[nome]
    const contexto = await navegador.newContext({
      viewport: { width: a.w, height: a.h }, hasTouch: !!a.toque, isMobile: !!a.toque,
      deviceScaleFactor: a.toque ? 2 : 1, colorScheme: a.tema ?? 'light', locale: 'pt-BR', reducedMotion: 'reduce',
      permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true,
    })
    contexto.setDefaultTimeout(6000)
    if (eventos) await contexto.addInitScript((e) => localStorage.getItem('rachai:v1') ?? localStorage.setItem('rachai:v1', e), JSON.stringify(eventos))
    await contexto.addInitScript(falsoCompartilhar)
    if (a.letra) await contexto.addInitScript((l) => addEventListener('DOMContentLoaded', () => (document.documentElement.style.fontSize = `${l}%`)), a.letra)
    const pagina = await contexto.newPage()
    const erros = []
    pagina.on('pageerror', (e) => erros.push(e.message))
    pagina.on('console', (m) => m.type() === 'error' && erros.push(m.text()))
    return { contexto, pagina, erros }
  }
  const fechar = async () => {
    await navegador.close()
    await servidor?.close()
  }
  return { url, novoContexto, fechar }
}

/** Roda as tarefas em paralelo, poucas por vez para não sobrecarregar o computador. */
export async function emParalelo(tarefas, limite = 4) {
  const fila = [...tarefas.entries()]
  const saida = []
  await Promise.all(Array.from({ length: limite }, async () => {
    for (let t; (t = fila.shift()); ) saida[t[0]] = await t[1]()
  }))
  return saida
}
