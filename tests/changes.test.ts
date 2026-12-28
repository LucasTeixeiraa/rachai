import { expect, it } from 'vitest'
import { agreed, changesSince } from '../src/core/changes'
import type { Settlement } from '../src/core/settle'

const t = (from: string, to: string, cents: number) => ({ from, to, cents })
const s = (pending: Settlement['pending'], done: Settlement['done'] = []): Settlement => ({ pending, done })
const told = (x: Settlement) => ({ by: 'sent' as const, transfers: agreed(x) })
const inicial = s([t('a', 'c', 500), t('b', 'c', 300)])

it('não avisa sem envio, nem quando só se marcou um Pix como pago', () => {
  expect(changesSince(undefined, inicial)).toBeNull()
  expect(changesSince(told(inicial), s([t('b', 'c', 300)], [t('a', 'c', 500)]))).toBeNull()
})

it('mostra o valor anterior, o Pix novo e o que deixou de existir', () => {
  const c = changesSince(told(inicial), s([t('a', 'c', 450), t('a', 'd', 50)]))!
  expect(c.before(t('a', 'c', 450))).toBe(500)
  expect(c.before(t('a', 'd', 50))).toBeNull()
  expect(c.gone).toEqual([t('b', 'c', 300)])
})

it('desconta o que já foi pago do valor anterior', () => {
  const c = changesSince(told(inicial), s([t('a', 'c', 70), t('b', 'c', 300)], [t('a', 'c', 500)]))!
  expect(c.before(t('a', 'c', 70))).toBeNull()
  expect(c.before(t('b', 'c', 300))).toBeUndefined()
  expect(c.gone).toEqual([])
})
