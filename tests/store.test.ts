import { beforeEach, expect, it, vi } from 'vitest'
import { viagem } from './viagem'

const data = new Map<string, string>()
beforeEach(() => {
  data.clear()
  vi.resetModules()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  })
  vi.stubGlobal('addEventListener', () => {})
})
const open = () => import('../src/store')
const saved = () => JSON.parse(data.get('rachai:v1')!) as { id: string; name: string }[]

it('reabrir o app mantém os eventos ao salvar outro', async () => {
  ;(await open()).saveEvent(viagem)
  vi.resetModules()
  const store = await open()
  store.saveEvent({ ...store.newEvent(), name: 'Outro' })
  expect(saved().map((e) => e.name).sort()).toEqual(['Festival', 'Outro'])
})

it('guarda uma cópia do que não conseguir ler', async () => {
  for (const raw of ['{quebrado', JSON.stringify([{ id: 'x' }])]) {
    data.clear()
    data.set('rachai:v1', raw)
    vi.resetModules()
    await open()
    expect(data.get('rachai:v1:ilegivel')).toBe(raw)
  }
})

it('backup vai e volta, e não sobrescreve versão mais nova', async () => {
  let store = await open()
  store.saveEvent(viagem)
  const text = await store.backupFile().text()
  data.clear()
  vi.resetModules()
  store = await open()
  expect(store.restoreBackup(text)).toBe(1)
  expect(saved()[0]!.id).toBe('viagem')
  expect(store.restoreBackup(text)).toBe(0)
  expect(() => store.restoreBackup('{"app":"outro"}')).toThrow()
})
