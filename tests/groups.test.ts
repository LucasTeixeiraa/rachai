import { describe, expect, it } from 'vitest'
import { agreed, changesSince } from '../src/core/changes'
import { accountRows, headOf, join, pixName, split, units } from '../src/core/groups'
import { billTexts, billTitle, matches } from '../src/core/search'
import { settle } from '../src/core/settle'
import { calcEvent } from '../src/core/split'
import type { Bill, EventData, Person, Transfer } from '../src/core/types'

const gente = (...nomes: string[]): Person[] => nomes.map((name, i) => ({ id: name[0]!.toLowerCase(), name, color: i }))
const gasto = (id: string, cents: number, quem: string, consumiu: string): Bill => ({
  id, title: 'Gasto', date: '2026-01-01', fee: { kind: 'none' }, payers: [{ personId: quem, cents: 0 }],
  items: [{ id: `${id}1`, name: '', cents, hasFee: true, shares: Object.fromEntries([...consumiu].map((c) => [c, 1])) }],
})
const evento = (over: Partial<EventData> = {}): EventData => ({
  id: 'e', name: 'E', date: '', people: gente('Ana', 'Bia', 'Caio', 'Duda'), mode: 'direct', done: [], updatedAt: 0,
  bills: [gasto('1', 40000, 'a', 'abcd')], ...over,
})
const acerto = (ev: EventData) => settle(ev, calcEvent(ev))
const t = (from: string, to: string, cents: number): Transfer => ({ from, to, cents })

describe('casal ou família', () => {
  it('soma o casal em um Pix só, sem mudar o consumo de cada um', () => {
    const ev = evento({ people: join(gente('Ana', 'Bia', 'Caio', 'Duda'), ['c', 'd']) })
    expect(acerto(ev).pending).toEqual([t('c', 'a', 20000), t('b', 'a', 10000)])
    expect(calcEvent(ev).people.get('d')!.consumed).toBe(10000)
    expect(pixName(ev.people)('c')).toBe('Caio e Duda')
    expect(accountRows(ev.people, calcEvent(ev)).map((r) => [r.name, r.totals.balance])).toEqual([
      ['Ana', 30000], ['Bia', -10000], ['Caio', -10000], ['Duda', -10000], ['Caio e Duda, juntos', -20000],
    ])
  })

  it('não gera Pix dentro do casal', () => {
    const ev = evento({ people: join(gente('Ana', 'Bia', 'Caio', 'Duda'), ['a', 'b']), done: [t('b', 'a', 500)] })
    expect(acerto(ev).pending).toEqual([t('c', 'a', 10000), t('d', 'a', 10000)])
  })

  it('centraliza em quem responde pelo casal', () => {
    const ev = evento({ mode: 'hub', hubId: 'd', people: join(gente('Ana', 'Bia', 'Caio', 'Duda'), ['c', 'd']) })
    expect(acerto(ev).hubId).toBe('c')
    expect(acerto(ev).pending).toEqual([t('b', 'c', 10000), t('c', 'a', 30000)])
  })

  it('troca quem faz o Pix, separa e ignora ligação quebrada', () => {
    const casal = join(gente('Ana', 'Bia', 'Caio'), ['a', 'b'])
    expect(units(join(casal, ['b', 'a'])).map((u) => u.members.map((m) => m.id))).toEqual([['b', 'a'], ['c']])
    expect(units(split(casal, 'a'))).toHaveLength(3)
    const [a, b] = gente('Ana', 'Bia')
    expect(headOf([{ ...a!, with: 'b' }, { ...b!, with: 'a' }])('a')).toBe('a')
    expect(headOf([{ ...a!, with: 'sumiu' }])('a')).toBe('a')
  })
})

describe('pagamento parcial e avulso', () => {
  it('desconta a parte paga e não mexe nos outros', () => {
    const ev = evento({ done: [t('b', 'a', 3000), t('b', 'a', 2000)] })
    const s = acerto(ev)
    expect(s.pending).toEqual([t('b', 'a', 5000), t('c', 'a', 10000), t('d', 'a', 10000)])
    expect(changesSince({ by: 'sent', transfers: agreed(acerto(evento())) }, s)).toBeNull()
  })

  it('completar a parte que falta quita a pessoa', () => {
    expect(acerto(evento({ done: [t('b', 'a', 3000), t('b', 'a', 7000)] })).pending).toHaveLength(2)
  })

  it('pagou a mais: a diferença volta pela compensação', () => {
    const s = acerto(evento({ done: [t('b', 'a', 12000)] }))
    expect(s.pending.filter((x) => x.to === 'b').reduce((n, x) => n + x.cents, 0)).toBe(2000)
    expect(s.pending.some((x) => x.from === 'b')).toBe(false)
  })

  it('adiantamento antes dos gastos é abatido depois', () => {
    const done = [t('b', 'a', 4000)]
    expect(acerto(evento({ bills: [], done })).pending).toEqual([t('a', 'b', 4000)])
    expect(acerto(evento({ done })).pending).toContainEqual(t('b', 'a', 6000))
  })

  it('sempre zera os saldos, com casais e pagamentos quaisquer', () => {
    let semente = 7
    const sorte = (n: number) => (semente = (semente * 48271) % 2147483647) % n
    for (let r = 0; r < 400; r++) {
      const base = gente('Ana', 'Bia', 'Caio', 'Duda', 'Edu', 'Fábio')
      const people = r % 3 ? join(base, [base[sorte(3)]!.id, base[3 + sorte(3)]!.id]) : base
      const ids = people.map((p) => p.id)
      const bills = [1, 2, 3].map((i) => gasto(String(i), 1 + sorte(90000), ids[sorte(6)]!, ids.slice(sorte(4)).join('')))
      const ev = evento({ people, bills, mode: r % 2 ? 'hub' : 'direct', done: [t(ids[sorte(3)]!, ids[3 + sorte(3)]!, 1 + sorte(20000))] })
      const head = headOf(people)
      const saldo = new Map<string, number>()
      for (const [id, p] of calcEvent(ev).people) saldo.set(head(id), (saldo.get(head(id)) ?? 0) + p.balance)
      for (const x of [...ev.done, ...acerto(ev).pending]) {
        saldo.set(head(x.from), saldo.get(head(x.from))! + x.cents)
        saldo.set(head(x.to), saldo.get(head(x.to))! - x.cents)
      }
      expect([...saldo.values()].every((c) => c === 0)).toBe(true)
    }
  })
})

it('busca ignora acento e procura no item e em quem pagou', () => {
  const b = { ...gasto('1', 100, 'a', 'ab'), title: 'Pedágio' }
  b.items[0]!.name = 'Ida'
  const textos = billTexts(b, gente('Ana', 'Bia'))
  expect(matches('pedagio ana', textos)).toBe(true)
  expect(matches('bia', textos)).toBe(false)
  expect(billTitle(b)).toBe('Pedágio: Ida')
})
