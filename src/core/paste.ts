import type { Cents } from './types'

export interface PastedItem { name: string; cents: Cents }
export interface Pasted {
  items: PastedItem[]
  /** Linhas sem valor, ou que são total e taxa, e não item. */
  skipped: string[]
}

const NUM = String.raw`(R\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)`
/** O número não pode ser pedaço de uma palavra ("A4") nem de outro número. */
const START = String.raw`(?<![\p{L}\d.,])`
const TIMES = String.raw`\s*[x×*]\s*`
const VALUE_TIMES = new RegExp(`^(.*?)${START}${NUM}${TIMES}(\\d{1,3})$`, 'iu')
const TIMES_VALUE = new RegExp(`^(.*?)${START}(\\d{1,3})${TIMES}${NUM}$`, 'iu')
const VALUE_LAST = new RegExp(`^(.*?)${START}${NUM}(?:\\s*reais)?$`, 'iu')
const VALUE_FIRST = new RegExp(`^${NUM}\\s+(.+)$`, 'iu')
const NOT_ITEM = /^(sub[\s-]?total|total|taxa|servi[çc]o|gorjeta|desconto|troco)(?!\p{L})/iu

function toCents(text: string): Cents {
  const br = text.includes(',') || /\.\d{3}/.test(text)
  return Math.round(Number(br ? text.replace(/\./g, '').replace(',', '.') : text) * 100)
}
const tidy = (name: string) => name.replace(/[\s:=\-–|;,]+$/, '').trim()

function parseLine(line: string): PastedItem | null {
  let m = VALUE_TIMES.exec(line)
  if (m) return { name: tidy(m[1]!), cents: toCents(m[3]!) * Number(m[4]) }
  m = TIMES_VALUE.exec(line)
  if (m) return { name: tidy(m[1]!), cents: toCents(m[4]!) * Number(m[2]) }
  m = VALUE_LAST.exec(line)
  if (m) return { name: tidy(m[1]!), cents: toCents(m[3]!) }
  // Valor na frente só com centavos ou R$: em "2 cervejas" o número é quantidade.
  m = VALUE_FIRST.exec(line)
  if (m && (m[1] || /[.,]/.test(m[2]!))) return { name: tidy(m[3]!), cents: toCents(m[2]!) }
  return null
}

/** Lê uma lista colada, um item por linha: "Pizza 45,90", "Suco: R$ 12", "Cerveja 3 x 9,50". */
export function parseItems(text: string): Pasted {
  const out: Pasted = { items: [], skipped: [] }
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/[.…_]{3,}/g, ' ').replace(/^[\s\-–•*·▪]+/, '').replace(/^\d{1,2}[.)]\s+/, '').trim()
    if (!line) continue
    const item = NOT_ITEM.test(line) ? null : parseLine(line)
    if (item && item.cents > 0 && item.cents <= 99_999_999) out.items.push(item)
    else out.skipped.push(raw.trim())
  }
  return out
}
