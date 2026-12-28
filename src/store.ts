import { useEffect, useState } from 'preact/hooks'
import { today } from './core/format'
import type { Bill, EventData, Person } from './core/types'

const KEY = 'rachai:v1'
const draftKey = (eventId: string, billId: string) => `rachai:draft:${eventId}:${billId}`

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const isCents = (v: unknown) => typeof v === 'number' && Number.isInteger(v)

function isBill(b: unknown): boolean {
  return (
    isObj(b) && typeof b.id === 'string' && typeof b.title === 'string' && isObj(b.fee) &&
    Array.isArray(b.items) &&
    b.items.every((i) => isObj(i) && typeof i.id === 'string' && isCents(i.cents) && isObj(i.shares)) &&
    Array.isArray(b.payers) &&
    b.payers.every((p) => isObj(p) && typeof p.personId === 'string' && isCents(p.cents))
  )
}

function isEvent(e: unknown): e is EventData {
  return (
    isObj(e) && typeof e.id === 'string' && typeof e.name === 'string' && typeof e.updatedAt === 'number' &&
    Array.isArray(e.people) &&
    e.people.every((p) => isObj(p) && typeof p.id === 'string' && typeof p.name === 'string') &&
    Array.isArray(e.bills) && e.bills.every(isBill) &&
    Array.isArray(e.done) && e.done.every((t) => isObj(t) && isCents(t.cents)) &&
    (e.told === undefined ||
      (isObj(e.told) && Array.isArray(e.told.transfers) && e.told.transfers.every((t) => isObj(t) && isCents(t.cents))))
  )
}

let events: EventData[] = load()
let saveError = false
const listeners = new Set<() => void>()

function load(): EventData[] {
  const raw = localStorage.getItem(KEY)
  if (!raw) return []
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    data = null
  }
  const list = Array.isArray(data) ? data : []
  const valid = list.filter(isEvent)
  // Nunca descarta em silêncio: o próximo salvamento sobrescreveria o original.
  if (!Array.isArray(data) || valid.length < list.length) localStorage.setItem(`${KEY}:ilegivel`, raw)
  return valid
}

function commit(next: EventData[]) {
  events = next
  try {
    localStorage.setItem(KEY, JSON.stringify(events))
    saveError = false
  } catch {
    saveError = true
  }
  listeners.forEach((l) => l())
}

// Outra aba do app mudou os dados.
addEventListener('storage', (e) => {
  if (e.key !== KEY) return
  events = load()
  listeners.forEach((l) => l())
})

export function useEvents(): { events: EventData[]; saveError: boolean } {
  const [, force] = useState(0)
  useEffect(() => {
    const l = () => force((n) => n + 1)
    listeners.add(l)
    return () => void listeners.delete(l)
  }, [])
  return { events, saveError }
}

export const getEvent = (id: string) => events.find((e) => e.id === id)

/** Começa com letra: chave só de números iria para a frente do objeto e mudaria quem fica com o centavo que sobra. */
export const newId = () => `i${crypto.randomUUID().slice(0, 8)}`

export function saveEvent(ev: EventData) {
  const next = { ...ev, updatedAt: Date.now() }
  commit(events.some((e) => e.id === ev.id) ? events.map((e) => (e.id === ev.id ? next : e)) : [next, ...events])
  // Pede ao navegador para não apagar os dados quando faltar espaço.
  void navigator.storage?.persist?.().catch(() => {})
}

/** Guarda sem mudar a data: para cópia vinda de link e para anotações que não alteram as contas. */
export function keepEvent(ev: EventData) {
  commit(events.some((e) => e.id === ev.id) ? events.map((e) => (e.id === ev.id ? ev : e)) : [ev, ...events])
}

export function deleteEvent(id: string) {
  commit(events.filter((e) => e.id !== id))
  const drafts = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!)
  drafts.filter((k) => k.startsWith(draftKey(id, ''))).forEach((k) => localStorage.removeItem(k))
}

export const newEvent = (): EventData => ({
  id: newId(), name: '', date: today(), people: [], bills: [], mode: 'direct', done: [], updatedAt: 0,
})

/** Pessoas de eventos anteriores, para não digitar nome e chave Pix de novo. */
export function knownPeople(): Person[] {
  const seen = new Map<string, Person>()
  for (const p of [...events].sort((a, b) => b.updatedAt - a.updatedAt).flatMap((e) => e.people)) {
    const k = p.name.toLowerCase()
    const old = seen.get(k)
    if (!old) seen.set(k, p)
    else if (!old.pix && p.pix) seen.set(k, { ...old, pix: p.pix })
  }
  return [...seen.values()]
}

/* Rascunho da conta aberta: voltar sem querer não perde o que foi digitado. */
export function readDraft(eventId: string, billId: string): Bill | null {
  try {
    return JSON.parse(localStorage.getItem(draftKey(eventId, billId)) ?? 'null')
  } catch {
    return null
  }
}
export function writeDraft(eventId: string, billId: string, bill: Bill | null) {
  try {
    if (bill) localStorage.setItem(draftKey(eventId, billId), JSON.stringify(bill))
    else localStorage.removeItem(draftKey(eventId, billId))
  } catch {
    /* sem espaço: segue sem rascunho */
  }
}

/* Backup */
export function backupFile(): File {
  const body = JSON.stringify({ app: 'rachai', version: 1, events }, null, 1)
  return new File([body], `rachai-backup-${today()}.json`, { type: 'application/json' })
}

const BACKUP = 'rachai:backup'
const backedUp = (): string[] => {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(BACKUP) ?? '[]')
    return Array.isArray(ids) ? ids.filter((i) => typeof i === 'string') : []
  } catch {
    return []
  }
}

/** Eventos com gastos que nunca entraram em um backup. */
export function withoutBackup(): EventData[] {
  const ids = backedUp()
  return events.filter((e) => e.bills.length > 0 && !ids.includes(e.id))
}

/** O backup foi salvo, ou a pessoa dispensou o lembrete: não insiste nos mesmos eventos. */
export function markBackedUp() {
  try {
    localStorage.setItem(BACKUP, JSON.stringify(events.map((e) => e.id)))
  } catch {
    /* sem espaço: o lembrete volta na próxima vez */
  }
}

/** Junta o backup com o que já existe. Em conflito, vale a versão mais recente. */
export function restoreBackup(text: string): number {
  const data: unknown = JSON.parse(text)
  if (!isObj(data) || data.app !== 'rachai' || !Array.isArray(data.events) || !data.events.every(isEvent))
    throw new Error('formato')
  const merged = new Map(events.map((e) => [e.id, e]))
  let changed = 0
  for (const e of data.events) {
    const mine = merged.get(e.id)
    if (mine && mine.updatedAt >= e.updatedAt) continue
    merged.set(e.id, e)
    changed++
  }
  commit([...merged.values()])
  return changed
}
