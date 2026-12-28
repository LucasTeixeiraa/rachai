import { headOf, pixName } from './groups'
import { isValidKey } from './pix'
import type { Settlement } from './settle'
import type { Bill, EventData, Fee, Person, PixInfo, PixKeyType, Transfer } from './types'

/*
 * Os dados vão depois do "#", parte do endereço que o navegador nunca envia ao
 * servidor: quem abre o link lê tudo ali mesmo, no próprio aparelho.
 */

async function through(data: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream) {
  return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer())
}

async function pack(value: unknown): Promise<string> {
  const raw = new TextEncoder().encode(JSON.stringify(value))
  // "1" marca conteúdo comprimido. Navegador antigo, sem compressão, manda como está.
  const zipped = await (async () => through(raw, new CompressionStream('deflate-raw')))().catch(() => null)
  const [mark, bytes] = zipped && zipped.length < raw.length ? ['1', zipped] : ['0', raw]
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return mark + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function unpack(text: string): Promise<unknown> {
  if (!/^[01][\w-]+$/.test(text) || text.length > 100_000) throw new Error('link')
  const binary = atob(text.slice(1).replace(/-/g, '+').replace(/_/g, '/'))
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
  const raw = text[0] === '1' ? await through(bytes, new DecompressionStream('deflate-raw')) : bytes
  return JSON.parse(new TextDecoder().decode(raw))
}

/* Um link pode vir de qualquer pessoa: nada entra sem conferir tipo e limite. */
const list = (v: unknown): unknown[] => {
  if (!Array.isArray(v)) throw new Error('link')
  return v
}
const str = (v: unknown, max = 200): string => {
  if (typeof v !== 'string' || v.length > max) throw new Error('link')
  return v
}
const int = (v: unknown, max = Number.MAX_SAFE_INTEGER): number => {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > max) throw new Error('link')
  return v
}
const cents = (v: unknown) => int(v, 100_000_000_00)

/** A ordem faz parte do formato dos links já enviados: só acrescente no fim. */
const TYPES: PixKeyType[] = ['phone', 'cpf', 'email', 'random', 'cnpj']
const packPix = (p?: PixInfo) => (p ? [TYPES.indexOf(p.type), p.key, p.holder ?? ''] : 0)
const readPix = (v: unknown): PixInfo | undefined => {
  if (v === 0) return undefined
  const [type, key, holder] = list(v)
  const pix = { type: TYPES[int(type, TYPES.length - 1)]!, key: str(key), holder: str(holder) || undefined }
  return pix
}

/* Cobrança: só quem manda, quanto, para quem e a chave. */

export interface Charge {
  from: string
  to: string
  cents: number
  /** Dono da chave; no casal, só um dos dois. */
  owner: string
  pix?: PixInfo
}
export interface ChargeLink {
  event: string
  charges: Charge[]
}

export function chargesOf(ev: Pick<EventData, 'people'>, transfers: Transfer[]): Charge[] {
  const name = pixName(ev.people)
  return transfers.map((t) => {
    const to = ev.people.find((p) => p.id === t.to)
    return { from: name(t.from), to: name(t.to), cents: t.cents, owner: to?.name ?? '?', pix: to?.pix && isValidKey(to.pix) ? to.pix : undefined }
  })
}

export const packCharges = ({ event, charges }: ChargeLink): Promise<string> =>
  pack([event, charges.map((c) => [c.from, c.to, c.cents, c.owner === c.to ? '' : c.owner, packPix(c.pix)])])

export async function readCharges(text: string): Promise<ChargeLink> {
  const [event, charges] = list(await unpack(text))
  return {
    event: str(event),
    charges: list(charges).map((c) => {
      const [from, to, value, owner, pix] = list(c)
      const key = readPix(pix)
      return { from: str(from, 400), to: str(to, 400), cents: cents(value), owner: str(owner) || str(to, 400), pix: key && isValidKey(key) ? key : undefined }
    }),
  }
}

/* Evento inteiro, com pessoas trocadas por posição para o link ficar curto. */

const packFee = (f: Fee) => (f.kind === 'none' ? 0 : f.kind === 'percent' ? [1, f.percent] : [2, f.cents])
const readFee = (v: unknown): Fee => {
  if (v === 0) return { kind: 'none' }
  const [kind, value] = list(v)
  if (kind === 2) return { kind: 'fixed', cents: cents(value) }
  if (kind !== 1 || typeof value !== 'number' || !(value >= 0 && value <= 100)) throw new Error('link')
  return { kind: 'percent', percent: value }
}

export function packEvent(ev: EventData, withPix: boolean): Promise<string> {
  const at = new Map(ev.people.map((p, i) => [p.id, i]))
  const head = headOf(ev.people)
  // A ordem de quem consumiu decide quem fica com o centavo que sobra: não pode mudar.
  const shares = (s: Record<string, number>) => {
    const pairs = Object.entries(s).filter(([id, w]) => w > 0 && at.has(id)).map(([id, w]) => [at.get(id)!, w])
    return pairs.length === ev.people.length && pairs.every(([i, w], n) => i === n && w === 1) ? 1 : pairs.flat()
  }
  return pack([
    1, ev.id, ev.name, ev.date, ev.updatedAt, ev.mode === 'hub' ? 1 : 0, ev.hubId !== undefined && at.has(ev.hubId) ? at.get(ev.hubId)! + 1 : 0,
    ev.people.map((p) => [p.name, p.color, head(p.id) === p.id ? 0 : at.get(head(p.id))! + 1, withPix ? packPix(p.pix) : 0]),
    ev.bills.map((b) => [b.title, b.date, packFee(b.fee), b.payers.flatMap((p) => [at.get(p.personId)!, p.cents]),
      b.items.map((i) => [i.name, i.cents, i.hasFee ? 1 : 0, shares(i.shares)])]),
    ev.done.map((t) => [at.get(t.from)!, at.get(t.to)!, t.cents]),
  ])
}

const pairsOf = (v: unknown): [unknown, unknown][] => {
  const flat = list(v)
  return Array.from({ length: Math.ceil(flat.length / 2) }, (_, i) => [flat[2 * i], flat[2 * i + 1]])
}

export async function readEvent(text: string): Promise<EventData> {
  const [version, id, name, date, updatedAt, hub, hubAt, people, bills, done] = list(await unpack(text))
  if (version !== 1) throw new Error('link')
  const size = list(people).length
  const pid = (v: unknown) => `p${int(v, size - 1)}`
  return {
    id: str(id, 40).replace(/[^\w-]/g, '') || 'link', name: str(name), date: str(date, 10), updatedAt: int(updatedAt),
    mode: hub === 1 ? 'hub' : 'direct', hubId: int(hubAt, size) ? pid(int(hubAt) - 1) : undefined,
    people: list(people).map((p, i): Person => {
      const [n, color, head, pix] = list(p)
      return { id: `p${i}`, name: str(n), color: int(color), pix: readPix(pix), with: int(head, size) ? pid(int(head) - 1) : undefined }
    }),
    bills: list(bills).map((b, i): Bill => {
      const [title, day, fee, payers, items] = list(b)
      return {
        id: `b${i}`, title: str(title), date: str(day, 10), fee: readFee(fee),
        payers: pairsOf(payers).map(([p, c]) => ({ personId: pid(p), cents: cents(c) })),
        items: list(items).map((x, n) => {
          const [label, value, hasFee, shares] = list(x)
          return {
            id: `b${i}i${n}`, name: str(label), cents: cents(value), hasFee: hasFee === 1,
            shares: shares === 1
              ? Object.fromEntries(Array.from({ length: size }, (_, k) => [`p${k}`, 1]))
              : Object.fromEntries(pairsOf(shares).map(([p, w]) => [pid(p), int(w, 1000)])),
          }
        }),
      }
    }),
    done: list(done).map((t) => {
      const [from, to, value] = list(t)
      return { from: pid(from), to: pid(to), cents: cents(value) }
    }),
  }
}

/** Pix ainda pendentes, prontos para virar cobrança. */
export const pendingCharges = (ev: EventData, s: Settlement): ChargeLink => ({ event: ev.name, charges: chargesOf(ev, s.pending) })
