import type { EventCalc, PersonTotals } from './split'
import type { Person } from './types'

/** Quem acerta junto: um casal, uma família ou uma pessoa só. O primeiro faz e recebe o Pix. */
export interface Unit {
  head: Person
  members: Person[]
}

/** Quem faz o Pix por cada pessoa. Ligação quebrada ou em círculo vira pessoa sozinha. */
export function headOf(people: Person[]): (id: string) => string {
  const byId = new Map(people.map((p) => [p.id, p]))
  return (id) => {
    const head = byId.get(id)?.with
    return head && head !== id && byId.has(head) && !byId.get(head)!.with ? head : id
  }
}

export function units(people: Person[]): Unit[] {
  const head = headOf(people)
  return people
    .filter((p) => head(p.id) === p.id)
    .map((p) => ({ head: p, members: [p, ...people.filter((m) => m.id !== p.id && head(m.id) === p.id)] }))
}

export function unitName({ head, members }: Unit): string {
  if (members.length === 1) return head.name
  return members.length === 2 ? `${head.name} e ${members[1]!.name}` : `${head.name} + ${members.length - 1}`
}

/** Nome para mostrar em um Pix: o do casal, se a pessoa acerta por mais alguém. */
export function pixName(people: Person[]): (id: string) => string {
  const names = new Map(people.map((p) => [p.id, p.name]))
  for (const u of units(people)) names.set(u.head.id, unitName(u))
  return (id) => names.get(id) ?? '?'
}

const free = ({ with: _, ...p }: Person): Person => p

/** Junta as pessoas; a primeira da lista passa a fazer o Pix por todas. */
export function join(people: Person[], ids: string[]): Person[] {
  const [head, ...others] = ids
  return people.map((p) => (p.id === head ? free(p) : others.includes(p.id) ? { ...p, with: head } : p))
}

/** Separa todos os que acertam com essa pessoa. */
export const split = (people: Person[], head: string): Person[] =>
  people.map((p) => (p.id === head || p.with === head ? free(p) : p))

export interface AccountRow {
  name: string
  /** Ausente na linha que soma o casal. */
  person?: Person
  totals: PersonTotals
}

/** Conta de cada um, com quem paga junto lado a lado e a soma logo abaixo. */
export function accountRows(people: Person[], calc: EventCalc): AccountRow[] {
  return units(people).flatMap((u): AccountRow[] => {
    const rows = u.members.map((person) => ({ name: person.name, person, totals: calc.people.get(person.id)! }))
    if (rows.length === 1) return rows
    const sum = (k: keyof PersonTotals) => rows.reduce((s, r) => s + r.totals[k], 0)
    return [...rows, { name: `${unitName(u)}, juntos`, totals: { paid: sum('paid'), consumed: sum('consumed'), balance: sum('balance') } }]
  })
}
