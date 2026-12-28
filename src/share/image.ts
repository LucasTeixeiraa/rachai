import { amount, dateLabel, feeLabel, money, plural } from '../core/format'
import { accountRows, pixName } from '../core/groups'
import { displayKey } from '../core/pix'
import type { Settlement } from '../core/settle'
import type { EventCalc, ItemCalc } from '../core/split'
import type { EventData, Person, Transfer } from '../core/types'
import { colorOf, initials } from '../ui/kit'

export type ImageKind = 'summary' | 'detail'

const W = 1080
const PAD = 64
/** O WhatsApp reduz imagens muito altas até ficarem ilegíveis; por isso há páginas. */
const MAX_H = 1920
const INNER = W - PAD * 2
const C = {
  bg: '#e9edec', card: '#ffffff', ink: '#10211f', soft: '#52625f', line: '#d3dbd9',
  petrol: '#0f3d3a', gold: '#f0c142', credit: '#176b43', debit: '#a8392a', tint: '#dde8e5',
}

type Ctx = CanvasRenderingContext2D
interface Block {
  h: number
  draw: (c: Ctx, y: number) => void
  /** Não pode ficar sozinho no fim da página: vai junto com o próximo. */
  keep?: boolean
}

const display = (size: number) => `700 ${size}px "Gabarito Variable", sans-serif`
const body = (size: number, weight = 500) => `${weight} ${size}px "Figtree Variable", sans-serif`

function text(c: Ctx, s: string, x: number, y: number, font: string, color: string, align: CanvasTextAlign = 'left') {
  c.font = font
  c.fillStyle = color
  c.textAlign = align
  c.textBaseline = 'alphabetic'
  c.fillText(s, x, y)
}

function clip(c: Ctx, s: string, font: string, max: number): string {
  c.font = font
  if (c.measureText(s).width <= max) return s
  const chars = [...s]
  while (chars.length > 1 && c.measureText(chars.join('') + '…').width > max) chars.pop()
  return chars.join('').trimEnd() + '…'
}

/**
 * Posição das colunas de valores, alinhadas à direita da imagem. Cada uma tem a
 * largura do seu maior texto; `left` é onde a primeira começa, para cortar o
 * nome no espaço que realmente sobra.
 */
function valueColumns(c: Ctx, cols: { font: string; texts: string[] }[], min: number): { x: number[]; left: number } {
  const x: number[] = []
  let right = W - PAD
  for (const col of [...cols].reverse()) {
    c.font = col.font
    x.unshift(right)
    right -= Math.max(min, ...col.texts.map((s) => c.measureText(s).width + 32))
  }
  return { x, left: right }
}

function wrap(c: Ctx, parts: string[], font: string, max: number): string[] {
  c.font = font
  const lines: string[] = []
  let line = ''
  for (const p of parts) {
    const next = line ? `${line}   ${p}` : p
    if (line && c.measureText(next).width > max) {
      lines.push(line)
      line = p
    } else line = next
  }
  if (line) lines.push(line)
  return lines.map((l) => clip(c, l, font, max))
}

function avatar(c: Ctx, p: Person, x: number, y: number, r: number) {
  c.fillStyle = colorOf(p)
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fill()
  text(c, initials(p.name), x, y + r * 0.34, body(r * 0.92, 700), '#fff', 'center')
}

function rule(c: Ctx, y: number, color = C.line) {
  c.fillStyle = color
  c.fillRect(PAD, y, INNER, 2)
}

const gap = (h: number): Block => ({ h, draw: () => {} })
const heading = (s: string): Block => ({
  h: 62, keep: true, draw: (c, y) => text(c, s, PAD, y + 40, display(38), C.ink),
})

export interface ImageInput {
  ev: EventData
  calc: EventCalc
  settlement: Settlement
  kind: ImageKind
  withPix: boolean
}

function transferBlocks(c: Ctx, { ev, settlement, withPix }: ImageInput): Block[] {
  const person = (id: string) => ev.people.find((p) => p.id === id)!
  const name = pixName(ev.people)
  const row = (t: Transfer, done: boolean): Block => {
    const from = person(t.from)
    const to = person(t.to)
    const key = withPix && !done && to.pix ? `Pix${name(t.to) === to.name ? '' : ` de ${to.name}`}: ${displayKey(to.pix)}` : ''
    const h = key ? 150 : 116
    return {
      h: h + 16,
      draw: (c, y) => {
        c.fillStyle = C.card
        c.beginPath()
        c.roundRect(PAD, y, INNER, h, 22)
        c.fill()
        c.globalAlpha = done ? 0.55 : 1
        const mid = y + 58
        avatar(c, from, PAD + 56, mid, 32)
        const value = money(t.cents)
        c.font = display(42)
        const room = INNER - 104 - c.measureText(value).width - 56 - (done ? 90 : 0)
        const font = body(34, 650)
        const nameMax = (room - 60) / 2
        const a = clip(c, name(t.from), font, nameMax)
        text(c, a, PAD + 104, mid + 12, font, C.ink)
        c.font = font
        let x = PAD + 104 + c.measureText(a).width + 18
        c.strokeStyle = C.soft
        c.lineWidth = 4
        c.lineCap = 'round'
        c.lineJoin = 'round'
        c.beginPath()
        c.moveTo(x, mid)
        c.lineTo(x + 30, mid)
        c.moveTo(x + 20, mid - 9)
        c.lineTo(x + 30, mid)
        c.lineTo(x + 20, mid + 9)
        c.stroke()
        x += 48
        text(c, clip(c, name(t.to), font, nameMax), x, mid + 12, font, C.ink)
        text(c, value, W - PAD - 32, mid + 14, display(42), C.ink, 'right')
        if (done) {
          c.font = display(42)
          text(c, 'pago', W - PAD - 52 - c.measureText(value).width, mid + 12, body(28, 700), C.credit, 'right')
        }
        c.globalAlpha = 1
        if (key) text(c, clip(c, key, body(29), INNER - 140), PAD + 104, y + 118, body(29), C.soft)
      },
    }
  }
  const { pending, done } = settlement
  const list = [...pending.map((t) => row(t, false)), ...done.map((t) => row(t, true))]
  if (list.length === 0)
    return [heading('Quem manda para quem'), {
      h: 70, draw: (c, y) => text(c, 'Ninguém deve nada.', PAD, y + 38, body(32), C.soft),
    }]
  void c
  return [heading('Quem manda para quem'), ...list]
}

function peopleBlocks(c: Ctx, { ev, calc }: ImageInput): Block[] {
  const signed = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '') + amount(Math.abs(v))
  const rows = accountRows(ev.people, calc)
  const people = rows.map((r) => r.totals)
  const { x: cols, left } = valueColumns(c, [
    { font: body(31), texts: ['Pagou', ...people.map((t) => amount(t.paid))] },
    { font: body(31), texts: ['Consumiu', ...people.map((t) => amount(t.consumed))] },
    { font: body(31, 700), texts: ['Saldo', ...people.map((t) => signed(t.balance))] },
  ], 200)
  return [
    heading('Conta de cada um'),
    {
      h: 48, keep: true, draw: (c, y) => {
        ;['Pagou', 'Consumiu', 'Saldo'].forEach((s, i) => text(c, s, cols[i]!, y + 26, body(27, 600), C.soft, 'right'))
        rule(c, y + 44)
      },
    },
    ...rows.map(({ name, person, totals: t }): Block => ({
      h: 74, draw: (c, y) => {
        // A linha que soma o casal vem sem foto e em destaque.
        if (person) avatar(c, person, PAD + 24, y + 38, 24)
        else {
          c.fillStyle = C.tint
          c.fillRect(PAD, y, INNER, 72)
        }
        const x = PAD + (person ? 64 : 16)
        const font = body(32, person ? 600 : 700)
        text(c, clip(c, name, font, left - x), x, y + 49, font, C.ink)
        text(c, amount(t.paid), cols[0]!, y + 49, body(31), C.ink, 'right')
        text(c, amount(t.consumed), cols[1]!, y + 49, body(31), C.ink, 'right')
        const color = t.balance > 0 ? C.credit : t.balance < 0 ? C.debit : C.soft
        text(c, signed(t.balance), cols[2]!, y + 49, body(31, 700), color, 'right')
        rule(c, y + 72)
      },
    })),
  ]
}

function billBlocks(c: Ctx, { ev, calc }: ImageInput): Block[] {
  const name = (id: string) => ev.people.find((p) => p.id === id)?.name ?? '?'
  const consumers = (i: ItemCalc) =>
    wrap(c, ev.people.filter((p) => i.perPerson.has(p.id)).map((p) => {
      const w = i.item.shares[p.id]!
      return `${p.name}${w !== 1 ? ` (${w}x)` : ''} ${amount(i.perPerson.get(p.id)!)}`
    }), small, INNER)
  const small = body(26)
  const sums = calc.bills.flatMap((b) => [b, ...b.items])
  const { x: cols, left } = valueColumns(c, [
    { font: body(29), texts: sums.map((s) => amount(s.base)) },
    { font: body(29), texts: sums.map((s) => amount(s.fee)) },
    { font: display(34), texts: sums.map((s) => amount(s.total)) },
  ], 150)
  const room = left - PAD
  const labels = (c: Ctx, y: number) =>
    ['Valor', 'Taxa', 'Total'].forEach((s, i) => text(c, s, cols[i]!, y, body(25, 600), C.soft, 'right'))
  const values = (c: Ctx, i: { base: number; fee: number; total: number }, y: number) => {
    text(c, amount(i.base), cols[0]!, y, body(29), C.soft, 'right')
    text(c, i.fee ? amount(i.fee) : '–', cols[1]!, y, body(29), C.soft, 'right')
    text(c, amount(i.total), cols[2]!, y, body(31, 700), C.ink, 'right')
  }
  const detailed = calc.bills.filter((b) => b.items.length > 1)
  const simple = calc.bills.filter((b) => b.items.length === 1)

  // Gastos de um item só ficam numa tabela única: menos imagens para enviar.
  const simpleBlocks: Block[] = simple.length === 0 ? [] : [
    {
      h: 76, keep: true, draw: (c, y) => {
        text(c, detailed.length ? 'Outros gastos' : 'Gastos', PAD, y + 48, display(38), C.ink)
        labels(c, y + 50)
        rule(c, y + 70, C.ink)
      },
    },
    ...simple.map((b): Block => {
      const i = b.items[0]!
      const lines = consumers(i)
      const h = 90 + lines.length * 36 + 14
      const payers = [...b.paid].map(([id, v]) => (b.paid.size > 1 ? `${name(id)} ${amount(v)}` : name(id)))
      const title = i.item.name ? `${b.bill.title}: ${i.item.name}` : b.bill.title
      const sub = `${dateLabel(b.bill.date)}, pago por ${payers.join(' e ')}, ${b.fee ? feeLabel(b.bill.fee) : 'sem taxa'}`
      return {
        h, draw: (c, y) => {
          text(c, clip(c, title, body(31, 600), room), PAD, y + 40, body(31, 600), C.ink)
          values(c, i, y + 40)
          text(c, clip(c, sub, small, INNER), PAD, y + 78, small, C.soft)
          lines.forEach((l, n) => text(c, l, PAD, y + 114 + n * 36, small, C.ink))
          rule(c, y + h - 2)
        },
      }
    }),
  ]

  return [...detailed.flatMap((b): Block[] => {
    const payers = [...b.paid].map(([id, v]) => (b.paid.size > 1 ? `${name(id)} ${amount(v)}` : name(id)))
    const sub = `${dateLabel(b.bill.date)}, pago por ${payers.join(' e ')}`
    return [
      {
        h: 104, keep: true, draw: (c, y) => {
          text(c, clip(c, b.bill.title, display(38), INNER), PAD, y + 42, display(38), C.ink)
          text(c, clip(c, sub, small, room), PAD, y + 80, small, C.soft)
          labels(c, y + 80)
          rule(c, y + 98, C.ink)
        },
      },
      ...b.items.map((i): Block => {
        const lines = consumers(i)
        const h = 54 + lines.length * 36 + 14
        return {
          h, draw: (c, y) => {
            text(c, clip(c, i.item.name || 'Item', body(31, 600), room), PAD, y + 40, body(31, 600), C.ink)
            values(c, i, y + 40)
            lines.forEach((l, n) => text(c, l, PAD, y + 78 + n * 36, small, C.ink))
            rule(c, y + h - 2)
          },
        }
      }),
      {
        h: 96, draw: (c, y) => {
          text(c, clip(c, b.fee ? `Total com ${feeLabel(b.bill.fee)}` : 'Total, sem taxa', body(28, 600), room), PAD, y + 42, body(28, 600), C.soft)
          text(c, amount(b.base), cols[0]!, y + 42, body(29), C.soft, 'right')
          text(c, b.fee ? amount(b.fee) : '–', cols[1]!, y + 42, body(29), C.soft, 'right')
          text(c, amount(b.total), cols[2]!, y + 42, display(34), C.ink, 'right')
        },
      },
    ]
  }), ...simpleBlocks]
}

function header(input: ImageInput, icon: HTMLImageElement): Block {
  const { ev, calc, kind } = input
  return {
    h: 372, draw: (c, y) => {
      c.fillStyle = C.petrol
      c.fillRect(0, y, W, 336)
      c.drawImage(icon, W - PAD - 118, y + 38, 132, 132)
      text(c, kind === 'detail' ? 'Prestação de contas' : 'Resumo da divisão', PAD, y + 78, body(30, 600), C.gold)
      text(c, clip(c, ev.name, display(62), INNER - 170), PAD, y + 148, display(62), '#fff')
      text(c, `${dateLabel(ev.date, true)}, ${plural(ev.people.length, 'pessoa', 'pessoas')}`, PAD, y + 194, body(29), '#c3d3d0')
      const cols: [string, number][] = [['Valor dos itens', calc.base], ['Taxas e gorjetas', calc.fee], ['Total', calc.total]]
      cols.forEach(([label, v], i) => {
        const x = PAD + (INNER / 3) * i
        text(c, label, x, y + 256, body(26), '#c3d3d0')
        text(c, money(v), x, y + 300, display(i === 2 ? 42 : 36), i === 2 ? C.gold : '#fff')
      })
    },
  }
}

const FOOT = 84
const CONT = 116

function paginate(blocks: Block[]): Block[][] {
  const pages: Block[][] = [[]]
  let used = 0
  for (let i = 0; i < blocks.length; i++) {
    let need = 0
    for (let k = i; k < blocks.length; k++) {
      need += blocks[k]!.h
      if (!blocks[k]!.keep) break
    }
    const top = pages.length > 1 ? CONT : 0
    if (used > 0 && top + used + need + FOOT > MAX_H) {
      pages.push([])
      used = 0
    }
    pages[pages.length - 1]!.push(blocks[i]!)
    used += blocks[i]!.h
  }
  return pages
}

let iconPromise: Promise<HTMLImageElement> | undefined
const loadIcon = () =>
  (iconPromise ??= (async () => {
    const img = new Image()
    img.src = './icon-192.png'
    await img.decode()
    return img
  })())

export async function renderImages(input: ImageInput): Promise<File[]> {
  const [icon] = await Promise.all([
    loadIcon(),
    document.fonts.load(display(40), 'Rachaí 0'),
    document.fonts.load(body(30), 'Rachaí 0'),
  ])
  const probe = document.createElement('canvas').getContext('2d')!
  const blocks = [
    header(input, icon),
    ...transferBlocks(probe, input),
    gap(28),
    ...peopleBlocks(probe, input),
    ...(input.kind === 'detail' ? [gap(44), ...billBlocks(probe, input)] : []),
  ]
  const pages = paginate(blocks)
  const slug = input.ev.name.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'evento'

  return Promise.all(pages.map(async (page, n) => {
    const top = n ? CONT : 0
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = top + page.reduce((s, b) => s + b.h, 0) + FOOT
    const c = canvas.getContext('2d')!
    c.fillStyle = C.bg
    c.fillRect(0, 0, W, canvas.height)
    if (n) {
      c.fillStyle = C.petrol
      c.fillRect(0, 0, W, 84)
      text(c, clip(c, input.ev.name, body(32, 650), INNER - 160), PAD, 54, body(32, 650), '#fff')
    }
    let y = top
    for (const b of page) {
      b.draw(c, y)
      y += b.h
    }
    text(c, 'Feito com Rachaí', PAD, canvas.height - 32, body(25), C.soft)
    if (pages.length > 1) text(c, `${n + 1} de ${pages.length}`, W - PAD, canvas.height - 32, body(25, 600), C.soft, 'right')
    const blob = await new Promise<Blob>((ok, fail) =>
      canvas.toBlob((b) => (b ? ok(b) : fail(new Error('canvas'))), 'image/png'))
    const suffix = `${input.kind === 'detail' ? 'detalhado' : 'resumo'}${pages.length > 1 ? `-${n + 1}` : ''}`
    return new File([blob], `${slug}-${suffix}.png`, { type: 'image/png' })
  }))
}
