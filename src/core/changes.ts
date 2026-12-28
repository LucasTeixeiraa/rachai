import type { Settlement } from './settle'
import type { Cents, EventData, Transfer } from './types'

const pair = (t: Transfer) => `${t.from}>${t.to}`

function totals(list: Transfer[]): Map<string, Cents> {
  const map = new Map<string, Cents>()
  for (const t of list) map.set(pair(t), (map.get(pair(t)) ?? 0) + t.cents)
  return map
}

/** Tudo que foi combinado: pago ou não. Marcar um Pix como pago não muda isto. */
export const agreed = (s: Settlement): Transfer[] => [...s.done, ...s.pending]

export interface Changes {
  /** Valor que esse Pix tinha antes, já sem o que foi pago. Nulo se for novo, indefinido se não mudou. */
  before: (t: Transfer) => Cents | null | undefined
  /** Pix combinados que deixaram de ser necessários. */
  gone: Transfer[]
}

/** Compara o que o grupo já sabe com a divisão atual. Nulo se nada mudou. */
export function changesSince(told: EventData['told'], s: Settlement): Changes | null {
  if (!told) return null
  const old = totals(told.transfers)
  const now = totals(agreed(s))
  if (old.size === now.size && [...old].every(([k, c]) => now.get(k) === c)) return null
  const paid = totals(s.done)
  const left = (t: Transfer) => (old.get(pair(t)) ?? 0) - (paid.get(pair(t)) ?? 0)
  const pending = new Set(s.pending.map(pair))
  const seen = new Set<string>()
  return {
    before: (t) => (left(t) === t.cents ? undefined : left(t) > 0 ? left(t) : null),
    gone: told.transfers.flatMap((t) => {
      if (pending.has(pair(t)) || seen.has(pair(t)) || left(t) <= 0) return []
      seen.add(pair(t))
      return [{ ...t, cents: left(t) }]
    }),
  }
}
