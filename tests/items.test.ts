import { expect, it } from 'vitest'
import { withNext } from '../src/core/items'
import type { Item } from '../src/core/types'

let n = 0
const item = (name = '', cents = 0, hasFee = true): Item => ({ id: `i${++n}`, name, cents, hasFee, shares: {} })
const names = (l: Item[]) => l.map((i) => i.name || '_')

it('abre a próxima linha assim que a última é preenchida', () => {
  expect(names(withNext([], item))).toEqual(['_'])
  expect(names(withNext([item('Pizza')], item))).toEqual(['Pizza', '_'])
  expect(withNext([item('', 500)], item)).toHaveLength(2)
})

it('nunca deixa duas linhas vazias no fim nem troca a que está em uso', () => {
  const emUso = item()
  const l = withNext([item('Pizza', 1), emUso, item(), item()], item)
  expect(names(l)).toEqual(['Pizza', '_'])
  expect(l[1]).toBe(emUso)
})

it('item que ficou sozinho volta a entrar na taxa', () => {
  expect(withNext([item('Couvert', 100, false), item()], item)[0]!.hasFee).toBe(true)
  expect(withNext([item('Pizza', 1), item('Couvert', 100, false)], item)[1]!.hasFee).toBe(false)
})
