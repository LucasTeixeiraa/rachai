import { headOf } from './groups'
import type { Cents, EventData, Transfer } from './types'
import type { EventCalc } from './split'

type Balance = [id: string, cents: Cents]

/** Acima disto a busca exata fica cara; usa-se só o casamento guloso. */
const EXACT_LIMIT = 16

/** Maior devedor paga ao maior credor, até zerar. Gera no máximo n-1 transferências. */
function greedy(balances: Balance[]): Transfer[] {
  const debt = balances.filter(([, c]) => c < 0).map(([id, c]) => ({ id, c: -c }))
  const cred = balances.filter(([, c]) => c > 0).map(([id, c]) => ({ id, c }))
  debt.sort((a, b) => b.c - a.c)
  cred.sort((a, b) => b.c - a.c)
  const out: Transfer[] = []
  let d = 0
  let k = 0
  while (d < debt.length && k < cred.length) {
    const from = debt[d]!
    const to = cred[k]!
    const cents = Math.min(from.c, to.c)
    out.push({ from: from.id, to: to.id, cents })
    from.c -= cents
    to.c -= cents
    if (from.c === 0) d++
    if (to.c === 0) k++
  }
  return out
}

/**
 * Separa os saldos no maior número possível de grupos que se zeram sozinhos.
 * Cada grupo de n pessoas se resolve com n-1 transferências, então mais grupos
 * significa menos Pix: é o mínimo matemático.
 */
function zeroSumGroups(balances: Balance[]): Balance[][] {
  const n = balances.length
  const full = (1 << n) - 1
  const sum = new Float64Array(full + 1)
  const best = new Int8Array(full + 1)
  const last = new Int8Array(full + 1)
  for (let mask = 1; mask <= full; mask++) {
    const low = 31 - Math.clz32(mask & -mask)
    sum[mask] = sum[mask & (mask - 1)]! + balances[low]![1]
    let top = -1
    for (let i = 0; i < n; i++) {
      if (!(mask & (1 << i))) continue
      const prev = best[mask ^ (1 << i)]!
      if (prev > top) {
        top = prev
        last[mask] = i
      }
    }
    best[mask] = top + (sum[mask] === 0 ? 1 : 0)
  }
  const groups: Balance[][] = []
  let group: Balance[] = []
  for (let mask = full; mask; ) {
    const i = last[mask]!
    group.push(balances[i]!)
    mask ^= 1 << i
    if (sum[mask] === 0) {
      groups.push(group)
      group = []
    }
  }
  return groups
}

/** Quem deve paga direto a quem tem a receber, com o mínimo de transferências. */
export function settleDirect(balances: Balance[]): Transfer[] {
  const open = balances.filter(([, c]) => c !== 0)
  if (open.length === 0) return []
  const groups = open.length <= EXACT_LIMIT ? zeroSumGroups(open) : [open]
  return groups.flatMap(greedy).sort((a, b) => b.cents - a.cents)
}

export function defaultHub(balances: Balance[]): string | undefined {
  return [...balances].sort((a, b) => b[1] - a[1])[0]?.[0]
}

/** Todos acertam com uma pessoa só, e ela repassa aos demais credores. */
export function settleHub(balances: Balance[], hubId?: string): Transfer[] {
  const hub = hubId && balances.some(([id]) => id === hubId) ? hubId : defaultHub(balances)
  if (!hub) return []
  const others = balances.filter(([id, c]) => id !== hub && c !== 0).sort((a, b) => a[1] - b[1])
  return others.map(([id, c]) =>
    c < 0 ? { from: id, to: hub, cents: -c } : { from: hub, to: id, cents: c },
  )
}

export interface Settlement {
  pending: Transfer[]
  done: Transfer[]
  hubId?: string
}

type SettleInput = Pick<EventData, 'mode' | 'hubId' | 'done'> & Partial<Pick<EventData, 'people'>>

/** Desconta do plano o que já foi pago. Nulo se algum pagamento não couber no plano. */
function subtract(plan: Transfer[], done: Transfer[]): Transfer[] | null {
  const left = plan.map((t) => ({ ...t }))
  for (const d of done) {
    const t = left.find((p) => p.from === d.from && p.to === d.to && p.cents >= d.cents)
    if (!t) return null
    t.cents -= d.cents
  }
  return left.filter((t) => t.cents > 0)
}

export function settle(ev: SettleInput, calc: EventCalc): Settlement {
  // Quem paga junto entra na compensação como um só.
  const head = headOf(ev.people ?? [])
  const sums = new Map<string, Cents>()
  for (const [id, t] of calc.people) sums.set(head(id), (sums.get(head(id)) ?? 0) + t.balance)
  const gross: Balance[] = [...sums]
  const done = ev.done
    .map((d) => ({ ...d, from: head(d.from), to: head(d.to) }))
    .filter((d) => d.from !== d.to)
  const chosen = ev.hubId && head(ev.hubId)
  const hubId = ev.mode === 'hub' ? (chosen && sums.has(chosen) ? chosen : defaultHub(gross)) : undefined
  const plan = (balances: Balance[]) => (ev.mode === 'hub' ? settleHub(balances, hubId) : settleDirect(balances))

  // Enquanto os Pix feitos, inteiros ou em parte, cabem no plano, o restante não
  // muda: ninguém que já recebeu a mensagem vê seu valor trocar.
  const pending = subtract(plan(gross), done)
  if (pending) return { pending, done: ev.done, hubId }

  // Um gasto mudou depois de um Pix feito, ou houve um pagamento avulso:
  // desconta o que já foi pago e recalcula.
  const net = new Map(gross)
  for (const d of done) {
    if (net.has(d.from)) net.set(d.from, net.get(d.from)! + d.cents)
    if (net.has(d.to)) net.set(d.to, net.get(d.to)! - d.cents)
  }
  return { pending: plan([...net]), done: ev.done, hubId }
}
