import { describe, expect, it } from 'vitest'
import { digitsToCents, money, parsePercent } from '../src/core/format'
import { isValidKey, normalizeKey, pixCode } from '../src/core/pix'
import { settle, settleDirect, settleHub } from '../src/core/settle'
import { allocate, billProblem, calcBill, calcEvent } from '../src/core/split'
import type { Bill, Transfer } from '../src/core/types'
import { viagem } from './viagem'

const total = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0)

const zeroed = (balances: [string, number][], transfers: Transfer[]) => {
  const net = new Map(balances)
  for (const t of transfers) {
    net.set(t.from, net.get(t.from)! + t.cents)
    net.set(t.to, net.get(t.to)! - t.cents)
  }
  return [...net.values()].every((c) => c === 0)
}

const conta = (over: Partial<Bill> = {}): Bill => ({
  id: 'b',
  title: 'Bar',
  date: '2026-01-01',
  fee: { kind: 'percent', percent: 10 },
  payers: [{ personId: 'a', cents: 0 }],
  items: [
    { id: '1', name: 'Pizza', cents: 10000, hasFee: true, shares: { a: 1, b: 1 } },
    { id: '2', name: 'Couvert', cents: 3000, hasFee: false, shares: { a: 1, b: 1 } },
  ],
  ...over,
})

describe('divisão', () => {
  it('não perde centavo ao dividir', () => {
    const r = allocate(1000, [['a', 1], ['b', 1], ['c', 1]])
    expect(total(r)).toBe(1000)
    expect([...r.values()].sort()).toEqual([333, 333, 334])
  })

  it('reveza quem fica com o centavo que sobra', () => {
    const carry = new Map<string, number>()
    const sum = new Map<string, number>()
    for (let i = 0; i < 3; i++)
      for (const [id, c] of allocate(1000, [['a', 1], ['b', 1], ['c', 1]], carry))
        sum.set(id, (sum.get(id) ?? 0) + c)
    expect([...sum.values()]).toEqual([1000, 1000, 1000])
  })

  it('respeita pesos, como o XX, XX, X da planilha', () => {
    const r = allocate(17136, [['c', 2], ['d', 2], ['e', 1]])
    expect(total(r)).toBe(17136)
    expect([r.get('c'), r.get('d')]).toEqual([6855, 6854])
    expect(r.get('e')).toBe(3427)
  })

  it('cobra a taxa só dos itens que participam dela', () => {
    const c = calcBill(conta())
    expect([c.base, c.fee, c.total]).toEqual([13000, 1000, 14000])
    expect(c.items.map((i) => i.fee)).toEqual([1000, 0])
  })

  it('aceita taxa em valor fixo, proporcional aos itens', () => {
    const c = calcBill(conta({ fee: { kind: 'fixed', cents: 799 } }))
    expect(c.total).toBe(13799)
    expect(total(new Map(c.items.map((i) => [i.item.id, i.fee])))).toBe(799)
  })

  it('aceita vários pagadores e exige que a soma feche', () => {
    const pago = (b: number) =>
      conta({ payers: [{ personId: 'a', cents: 10000 }, { personId: 'b', cents: b }] })
    expect(billProblem(pago(4000))).toBeNull()
    expect(billProblem(pago(3999))).toMatch(/soma/)
    expect(calcBill(pago(4000)).paid.get('b')).toBe(4000)
  })
})

describe('viagem da planilha', () => {
  const calc = calcEvent(viagem)
  const near = (got: number, reais: number) => expect(Math.abs(got - reais * 100)).toBeLessThanOrEqual(5)

  it('bate com os totais', () => {
    expect(calc.base).toBe(273264)
    near(calc.total, 2907.999)
  })

  it('bate com o consumo e o pagamento de cada um', () => {
    const consumo = { A: 679.7131, B: 671.1631, C: 565.1931, D: 585.3348, E: 406.5948 }
    const pago = { A: 2389.305, B: 0, C: 0, D: 53.845, E: 464.849 }
    for (const [id, v] of Object.entries(consumo)) near(calc.people.get(id)!.consumed, v)
    for (const [id, v] of Object.entries(pago)) near(calc.people.get(id)!.paid, v)
  })

  it('a soma dos saldos é exatamente zero', () => {
    expect([...calc.people.values()].reduce((s, p) => s + p.balance, 0)).toBe(0)
  })

  it('modo centralizado reproduz as 4 transferências da planilha', () => {
    const { pending } = settle({ ...viagem, mode: 'hub' }, calc)
    const find = (from: string, to: string) => pending.find((t) => t.from === from && t.to === to)!.cents
    expect(pending).toHaveLength(4)
    near(find('B', 'A'), 671.1631)
    near(find('C', 'A'), 565.1931)
    near(find('D', 'A'), 531.4898)
    near(find('A', 'E'), 58.2542)
  })

  it('modo direto usa 4 Pix e quem recebe nunca paga', () => {
    const { pending } = settle(viagem, calc)
    expect(pending).toHaveLength(4)
    expect(pending.some((t) => t.from === 'A' || t.from === 'E')).toBe(false)
  })
})

describe('compensação', () => {
  it('acha o mínimo onde o método guloso erraria', () => {
    // Guloso: 7 casa com 6 e espalha. Mínimo: {6,-6} e {5,2,-7} = 3 Pix.
    const b: [string, number][] = [['a', 600], ['b', 500], ['c', 200], ['d', -700], ['e', -600]]
    const t = settleDirect(b)
    expect(t).toHaveLength(3)
    expect(zeroed(b, t)).toBe(true)
  })

  it('zera qualquer conjunto de saldos, nos dois modos', () => {
    let seed = 7
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
    for (let round = 0; round < 150; round++) {
      const n = 2 + Math.floor(rnd() * 9)
      const b = Array.from({ length: n }, (_, i): [string, number] => [`p${i}`, Math.floor(rnd() * 20001) - 10000])
      b[0]![1] -= b.reduce((s, [, c]) => s + c, 0)
      for (const t of [settleDirect(b), settleHub(b), settleHub(b, 'p1')]) {
        expect(zeroed(b, t)).toBe(true)
        expect(t.every((x) => x.cents > 0 && x.from !== x.to)).toBe(true)
      }
      expect(settleDirect(b).length).toBeLessThanOrEqual(n - 1)
    }
  })

  it('funciona com grupos grandes', () => {
    const b = Array.from({ length: 30 }, (_, i): [string, number] => [`p${i}`, i % 2 ? 100 + i : -100 - i])
    b[0]![1] -= b.reduce((s, [, c]) => s + c, 0)
    expect(zeroed(b, settleDirect(b))).toBe(true)
  })

  it('marcar um Pix como feito não altera os outros', () => {
    const calc = calcEvent(viagem)
    for (const mode of ['direct', 'hub'] as const) {
      const plan = settle({ ...viagem, mode }, calc).pending
      for (const d of plan) {
        const after = settle({ ...viagem, mode, done: [d] }, calc)
        expect(after.pending).toEqual(plan.filter((t) => t !== d))
      }
    }
  })

  it('desconta Pix antigos quando os gastos mudam depois', () => {
    const calc = calcEvent(viagem)
    const done = [{ from: 'B', to: 'A', cents: 50000 }]
    const { pending } = settle({ ...viagem, done }, calc)
    const bal = [...calc.people].map(([id, p]): [string, number] => [id, p.balance])
    expect(zeroed(bal, [...done, ...pending])).toBe(true)
  })
})

describe('Pix', () => {
  it('gera o mesmo código do exemplo do manual do Banco Central', () => {
    const code = pixCode(
      { type: 'random', key: '123e4567-e12b-12d1-a456-426655440000' }, 'Fulano de Tal', 1000,
    )
    expect(code).toContain('0014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-426655440000')
    expect(code).toContain('540510.00')
    expect(code).toContain('5913FULANO DE TAL')
  })

  it('calcula o CRC16 CCITT-FALSE corretamente', () => {
    // Refaz o CRC por um caminho independente (divisão bit a bit do polinômio).
    const code = pixCode({ type: 'email', key: 'A@b.com' }, 'José', 123)
    const body = code.slice(0, -4)
    let reg = 0xffff
    for (const ch of body)
      for (let bit = 7; bit >= 0; bit--) {
        const top = (reg >> 15) & 1
        reg = (reg << 1) & 0xffff
        if (top ^ ((ch.charCodeAt(0) >> bit) & 1)) reg ^= 0x1021
      }
    expect(code.slice(-4)).toBe(reg.toString(16).toUpperCase().padStart(4, '0'))
    expect(code).toContain('a@b.com')
    expect(code).toContain('5904JOSE')
  })

  it('normaliza e valida as chaves', () => {
    expect(normalizeKey({ type: 'phone', key: '(21) 98765-4321' })).toBe('+5521987654321')
    expect(normalizeKey({ type: 'phone', key: '+55 21 98765-4321' })).toBe('+5521987654321')
    expect(isValidKey({ type: 'cpf', key: '529.982.247-25' })).toBe(true)
    expect(isValidKey({ type: 'cpf', key: '529.982.247-24' })).toBe(false)
    expect(isValidKey({ type: 'cnpj', key: '11.222.333/0001-81' })).toBe(true)
    expect(isValidKey({ type: 'cnpj', key: '12.ABC.345/01DE-35' })).toBe(true)
    expect(isValidKey({ type: 'phone', key: '9999' })).toBe(false)
  })
})

describe('entrada de valores', () => {
  it('lê dinheiro e percentual em português', () => {
    expect(digitsToCents('R$ 1.234,56')).toBe(123456)
    expect(parsePercent('12,5')).toBe(12.5)
    expect(money(123456)).toBe('R$\u00a01.234,56')
  })
})
