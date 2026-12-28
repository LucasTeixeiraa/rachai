import type { Bill, Person } from './types'

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Todas as palavras da busca aparecem em algum dos textos, sem ligar para acento ou maiúscula. */
export function matches(query: string, texts: string[]): boolean {
  const all = plain(texts.join(' '))
  return plain(query).split(/\s+/).every((w) => all.includes(w))
}

export function billTexts(bill: Bill, people: Person[]): string[] {
  const payers = people.filter((p) => bill.payers.some((x) => x.personId === p.id))
  return [bill.title, ...bill.items.map((i) => i.name), ...payers.map((p) => p.name)]
}

/** "Uber: ida" quando o único item tem nome próprio. */
export const billTitle = (bill: Bill): string =>
  bill.items.length === 1 && bill.items[0]!.name ? `${bill.title}: ${bill.items[0]!.name}` : bill.title
