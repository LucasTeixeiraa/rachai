import type { Cents, Fee } from './types'

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const dec = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const pct = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

/** "R$ 1.234,56" com espaço comum, para medir e copiar sem surpresa. */
export const money = (c: Cents) => brl.format(c / 100).replace(/\u00a0/g, ' ')
export const amount = (c: Cents) => dec.format(c / 100)
export const percent = (p: number) => `${pct.format(p)}%`

export function feeLabel(fee: Fee): string {
  if (fee.kind === 'percent') return `taxa de ${percent(fee.percent)}`
  if (fee.kind === 'fixed') return `taxa de ${money(fee.cents)}`
  return 'sem taxa'
}

/** Campo de dinheiro: os dígitos entram pela direita, como na maquininha. */
export const digitsToCents = (text: string): Cents =>
  Math.min(Number(text.replace(/\D/g, '') || 0), 99_999_999)

export function parsePercent(text: string): number {
  const n = Number(text.replace(/[^\d.,]/g, '').replace(',', '.'))
  return Number.isFinite(n) ? Math.min(Math.max(n, 0), 100) : 0
}

export function dateLabel(iso: string, long = false): string {
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d) return ''
  return new Date(y, m - 1, d)
    .toLocaleDateString('pt-BR', long ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'short' })
    .replace('.', '')
}

export function today(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
