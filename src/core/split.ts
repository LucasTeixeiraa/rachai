import type { Bill, Cents, EventData, Fee, Item } from './types'

/**
 * Reparte `total` centavos na proporção dos pesos, sem perder nem criar centavo.
 * As sobras vão para quem tem a maior fração pendente. `carry` guarda o que cada
 * um já ganhou ou perdeu em arredondamentos anteriores, para que as sobras não
 * caiam sempre na mesma pessoa.
 */
export function allocate(
  total: Cents,
  weights: [string, number][],
  carry: Map<string, number> = new Map(),
): Map<string, Cents> {
  const out = new Map<string, Cents>()
  const active = weights.filter(([, w]) => w > 0)
  const sum = active.reduce((s, [, w]) => s + w, 0)
  if (sum <= 0) return out

  const parts = active.map(([id, w], order) => {
    const exact = (total * w) / sum
    const base = Math.floor(exact + 1e-9)
    return { id, exact, base, order, due: exact - base + (carry.get(id) ?? 0) }
  })
  let left = total - parts.reduce((s, p) => s + p.base, 0)
  for (const p of [...parts].sort((a, b) => b.due - a.due || a.order - b.order)) {
    const cents = p.base + (left > 0 ? 1 : 0)
    if (left > 0) left--
    out.set(p.id, cents)
    carry.set(p.id, (carry.get(p.id) ?? 0) + p.exact - cents)
  }
  return out
}

export interface ItemCalc {
  item: Item
  base: Cents
  fee: Cents
  total: Cents
  /** Quanto cada pessoa deve neste item, já com a taxa. */
  perPerson: Map<string, Cents>
}

export interface BillCalc {
  bill: Bill
  base: Cents
  fee: Cents
  total: Cents
  items: ItemCalc[]
  paid: Map<string, Cents>
}

export function feeTotal(fee: Fee, eligibleBase: Cents): Cents {
  if (eligibleBase <= 0 || fee.kind === 'none') return 0
  if (fee.kind === 'fixed') return fee.cents
  // Arredonda antes para 6 casas: 1.005 * 100 não pode virar 100.49999.
  return Math.round(Number(((eligibleBase * fee.percent) / 100).toFixed(6)))
}

export function calcBill(bill: Bill, carry: Map<string, number> = new Map()): BillCalc {
  const eligible = bill.items.filter((i) => i.hasFee)
  const eligibleBase = eligible.reduce((s, i) => s + i.cents, 0)
  const fee = feeTotal(bill.fee, eligibleBase)
  const feeByItem = allocate(
    fee,
    eligible.map((i) => [i.id, i.cents]),
  )

  const items = bill.items.map((item): ItemCalc => {
    const itemFee = feeByItem.get(item.id) ?? 0
    const total = item.cents + itemFee
    return {
      item,
      base: item.cents,
      fee: itemFee,
      total,
      perPerson: allocate(total, Object.entries(item.shares), carry),
    }
  })

  const base = bill.items.reduce((s, i) => s + i.cents, 0)
  const total = base + fee
  const paid = new Map<string, Cents>()
  if (bill.payers.length === 1) paid.set(bill.payers[0]!.personId, total)
  else for (const p of bill.payers) paid.set(p.personId, (paid.get(p.personId) ?? 0) + p.cents)

  return { bill, base, fee, total, items, paid }
}

export interface PersonTotals {
  paid: Cents
  /** Consumo sem taxa e a taxa correspondente somam `consumed`. */
  consumed: Cents
  balance: Cents
}

export interface EventCalc {
  bills: BillCalc[]
  base: Cents
  fee: Cents
  total: Cents
  people: Map<string, PersonTotals>
}

export function calcEvent(ev: Pick<EventData, 'people' | 'bills'>): EventCalc {
  const carry = new Map<string, number>()
  const bills = ev.bills.map((b) => calcBill(b, carry))
  const people = new Map<string, PersonTotals>(
    ev.people.map((p) => [p.id, { paid: 0, consumed: 0, balance: 0 }]),
  )
  for (const b of bills) {
    for (const [id, cents] of b.paid) {
      const t = people.get(id)
      if (t) t.paid += cents
    }
    for (const i of b.items)
      for (const [id, cents] of i.perPerson) {
        const t = people.get(id)
        if (t) t.consumed += cents
      }
  }
  for (const t of people.values()) t.balance = t.paid - t.consumed
  const sum = (f: (b: BillCalc) => Cents) => bills.reduce((s, b) => s + f(b), 0)
  return { bills, base: sum((b) => b.base), fee: sum((b) => b.fee), total: sum((b) => b.total), people }
}

/** Problemas que impedem salvar a conta, em ordem de importância. */
export function billProblem(bill: Bill): string | null {
  if (bill.items.length === 0) return 'Adicione pelo menos um item.'
  for (const i of bill.items) {
    const label = i.name || 'o gasto'
    if (!(i.cents > 0)) return `Informe o valor de ${label}.`
    if (!Object.values(i.shares).some((w) => w > 0)) return `Marque quem consumiu ${label}.`
  }
  if (bill.fee.kind === 'fixed' && bill.fee.cents > 0 && !bill.items.some((i) => i.hasFee))
    return 'A conta tem taxa, mas nenhum item participa dela.'
  if (bill.payers.length === 0) return 'Informe quem pagou.'
  if (bill.payers.length > 1) {
    const { total } = calcBill(bill)
    if (bill.payers.reduce((s, p) => s + p.cents, 0) !== total)
      return 'A soma dos pagamentos precisa bater com o total da conta.'
  }
  return null
}
