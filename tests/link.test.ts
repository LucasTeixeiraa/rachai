import { describe, expect, it } from 'vitest'
import { join } from '../src/core/groups'
import { packCharges, packEvent, pendingCharges, readCharges, readEvent } from '../src/core/link'
import { parseItems } from '../src/core/paste'
import { settle } from '../src/core/settle'
import { calcEvent } from '../src/core/split'
import type { EventData } from '../src/core/types'
import { viagem } from './viagem'

const pix = { type: 'email' as const, key: 'a@exemplo.com' }
const completo: EventData = {
  ...viagem, people: join(viagem.people, [viagem.people[2]!.id, viagem.people[1]!.id]).map((p, i) => (i ? p : { ...p, pix })),
  done: [{ from: viagem.people[2]!.id, to: viagem.people[0]!.id, cents: 1234 }], updatedAt: 99,
}
const conta = (ev: EventData) => {
  const at = (id?: string) => ev.people.findIndex((p) => p.id === id)
  const calc = calcEvent(ev)
  return {
    pix: settle(ev, calc).pending.map((t) => [at(t.from), at(t.to), t.cents]),
    pessoas: [...calc.people.values()], total: calc.total, nomes: ev.people.map((p) => p.name),
  }
}

describe('link do evento', () => {
  it('abre com exatamente as mesmas contas, centavo por centavo', async () => {
    for (const ev of [viagem, completo, { ...completo, mode: 'hub' as const, hubId: viagem.people[1]!.id }]) {
      const lido = await readEvent(await packEvent(ev, true))
      expect(conta(lido)).toEqual(conta(ev))
      expect(conta(await readEvent(await packEvent(lido, true)))).toEqual(conta(ev))
    }
  })

  it('preserva quem fica com o centavo que sobra, qualquer que seja a ordem', async () => {
    const people = ['z', 'a', 'm'].map((id, i) => ({ id, name: id, color: i }))
    const ev: EventData = { ...viagem, people, done: [], bills: [{ ...viagem.bills[0]!, fee: { kind: 'none' }, payers: [{ personId: 'z', cents: 0 }], items: [{ id: 'i', name: '', cents: 1000, hasFee: true, shares: { m: 1, a: 1, z: 1 } }] }] }
    expect(conta(await readEvent(await packEvent(ev, false)))).toEqual(conta(ev))
  })

  it('só leva a chave Pix quando pedem', async () => {
    expect((await readEvent(await packEvent(completo, true))).people[0]!.pix).toMatchObject(pix)
    expect((await readEvent(await packEvent(completo, false))).people[0]!.pix).toBeUndefined()
  })

  it('cabe em uma mensagem', async () => {
    const n = (await packEvent(completo, true)).length
    console.log(`link da viagem: ${n} caracteres`)
    expect(n).toBeLessThan(2500)
  })

  it('recusa link cortado, adulterado ou com valores absurdos', async () => {
    const bom = await packEvent(viagem, true)
    const b64 = (v: unknown) => '0' + btoa(JSON.stringify(v)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
    for (const ruim of ['', 'abc', bom.slice(0, 60), b64([2]), b64({}), b64([1, 'x', 'n', '', 0, 0, 0, [['A', 0, 0, 0]], [], [[0, 5, 10]]]), b64([1, 'x', 'n', '', 0, 0, 0, [['A', 0, 0, 0]], [], [[0, 0, -10]]])])
      await expect(readEvent(ruim), ruim.slice(0, 20)).rejects.toThrow()
  })
})

it('cobrança leva nomes, valores e só chave válida', async () => {
  const c = pendingCharges(completo, settle(completo, calcEvent(completo)))
  const texto = await packCharges(c)
  expect(await readCharges(texto)).toEqual({ ...c, charges: c.charges.map((x) => ({ ...x, pix: x.pix && { ...x.pix, holder: undefined } })) })
  expect(c.charges.some((x) => x.pix)).toBe(true)
  expect(texto.length).toBeLessThan(400)
})

describe('colar lista de itens', () => {
  const le = (t: string) => parseItems(t).items.map((i) => [i.name, i.cents])
  it('entende os jeitos comuns de escrever', () => {
    expect(le('Pizza 45,90\n- Suco: R$ 12\n• Água 5.50\n1) Picanha na chapa ..... 1.234,56\nCouvert\t8 reais\n\nCerveja 600ml 14,00\n2x Coca 24'))
      .toEqual([['Pizza', 4590], ['Suco', 1200], ['Água', 550], ['Picanha na chapa', 123456], ['Couvert', 800], ['Cerveja 600ml', 1400], ['2x Coca', 2400]])
  })
  it('multiplica quando a linha traz quantidade e preço', () => {
    expect(le('Cerveja 3 x 9,50\nSuco 12,00 x 2\nR$ 30,00 Batata\n45,90')).toEqual([['Cerveja', 2850], ['Suco', 2400], ['Batata', 3000], ['', 4590]])
  })
  it('deixa de fora total, taxa e linha sem valor', () => {
    const r = parseItems('Pizza 40\nSubtotal 40,00\nServiço 10% 4,00\nTotal: 44,00\n2 cervejas\nMesa A4\nTotalmente demais 7')
    expect(r.items.map((i) => i.name)).toEqual(['Pizza', 'Totalmente demais'])
    expect(r.skipped).toEqual(['Subtotal 40,00', 'Serviço 10% 4,00', 'Total: 44,00', '2 cervejas', 'Mesa A4'])
  })
})
