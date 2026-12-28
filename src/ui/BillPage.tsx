import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { feeLabel, money, parsePercent, today } from '../core/format'
import { isBlank, withNext } from '../core/items'
import { billProblem, calcBill } from '../core/split'
import type { Bill, EventData, Fee, Item, Person } from '../core/types'
import { newId, readDraft, writeDraft } from '../store'
import { Avatar, DangerButton, Icon, MoneyInput, Segmented } from './kit'
import { PasteSheet } from './PasteSheet'
import { offerUndo } from './undo'
import { parseItems, type PastedItem } from '../core/paste'

const everyone = (people: Person[]) => Object.fromEntries(people.map((p) => [p.id, 1]))
const newItem = (shares: Record<string, number>): Item => ({ id: newId(), name: '', cents: 0, hasFee: true, shares })

function blankBill(ev: EventData): Bill {
  const last = ev.bills[ev.bills.length - 1]
  return {
    id: newId(), title: '', date: last?.date ?? (ev.date || today()), fee: { kind: 'none' },
    items: [newItem(everyone(ev.people))], payers: [],
  }
}

const copyBill = (b: Bill): Bill => ({ ...b, id: newId(), items: b.items.map((i) => ({ ...i, id: newId() })) })

/** O rascunho pode ter sido escrito antes de alguém sair do evento. */
function clean(bill: Bill, people: Person[]): Bill {
  const ids = new Set(people.map((p) => p.id))
  return {
    ...bill,
    payers: bill.payers.filter((p) => ids.has(p.personId)),
    items: bill.items.map((i) => ({ ...i, shares: Object.fromEntries(Object.entries(i.shares).filter(([id]) => ids.has(id))) })),
  }
}

function Consumers(props: { people: Person[]; item: Item; onChange: (shares: Record<string, number>) => void }) {
  const { people, item } = props
  const all = people.every((p) => item.shares[p.id])
  const uneven = Object.values(item.shares).some((w) => w !== 1)
  const [steppers, setSteppers] = useState(uneven)
  const set = (id: string, w: number) => {
    const next = { ...item.shares }
    if (w > 0) next[id] = w
    else delete next[id]
    props.onChange(next)
  }
  return (
    <div class="consumers">
      <div class="row-between">
        <span class="label">Quem consumiu</span>
        <span class="links">
        <button type="button" class="link" aria-pressed={steppers} onClick={() => {
          if (steppers) props.onChange(Object.fromEntries(Object.keys(item.shares).map((id) => [id, 1])))
          setSteppers(!steppers)
        }}>{steppers ? 'Partes iguais' : 'Partes diferentes'}</button>
        <button type="button" class="link" onClick={() => props.onChange(all ? {} : { ...everyone(people), ...item.shares })}>
          {all ? 'Limpar' : 'Todos'}
        </button>
        </span>
      </div>
      <div class="chips">
        {people.map((p) => {
          const w = item.shares[p.id] ?? 0
          return (
            <span class={`share${w ? ' on' : ''}${w && steppers ? ' stepped' : ''}`} key={p.id}>
              <button type="button" class="share-name" aria-pressed={w > 0} onClick={() => set(p.id, w ? 0 : 1)}>
                <Avatar person={p} small />{p.name}
              </button>
              {w > 0 && steppers && (
                <span class="stepper">
                  <button type="button" aria-label={`Menos uma parte para ${p.name}`} disabled={w <= 1} onClick={() => set(p.id, w - 1)}>−</button>
                  <output aria-label={`Partes de ${p.name}`}>{w}x</output>
                  <button type="button" aria-label={`Mais uma parte para ${p.name}`} onClick={() => set(p.id, Math.min(w + 1, 99))}>+</button>
                </span>
              )}
            </span>
          )
        })}
      </div>
    </div>
  )
}

/** Item já preenchido, recolhido em uma linha. Toque para abrir. */
function ItemLine(props: { item: Item; n: number; people: Person[]; noFee: boolean; onOpen: () => void }) {
  const { item, people } = props
  const who = people.filter((p) => item.shares[p.id])
  const text = who.length === people.length && who.every((p) => item.shares[p.id] === 1)
    ? 'Todos'
    : who.map((p) => (item.shares[p.id] === 1 ? p.name : `${p.name} ${item.shares[p.id]}x`)).join(', ')
  return (
    <section class="item">
      <button type="button" class="item-line" onClick={props.onOpen}>
        <span class="bill-main"><b>{item.name || `Item ${props.n + 1}`}</b><small>{text}{props.noFee && ', fora da taxa'}</small></span>
        <b>{money(item.cents)}</b><Icon name="edit" />
      </button>
    </section>
  )
}

function FeeField({ fee, onChange }: { fee: Fee; onChange: (f: Fee) => void }) {
  const [text, setText] = useState(fee.kind === 'percent' ? String(fee.percent).replace('.', ',') : '10')
  const setPercent = (t: string) => {
    setText(t)
    onChange({ kind: 'percent', percent: parsePercent(t) })
  }
  return (
    <section class="card">
      <h2>Taxa ou gorjeta</h2>
      <Segmented<Fee['kind']> label="Taxa ou gorjeta" value={fee.kind}
        options={[['none', 'Sem taxa'], ['percent', 'Percentual'], ['fixed', 'Valor em R$']]}
        onChange={(k) => k === 'none' ? onChange({ kind: 'none' }) : k === 'fixed' ? onChange({ kind: 'fixed', cents: 0 }) : setPercent(text)} />
      {fee.kind === 'percent' && (
        <div class="fee-row">
          {['10', '11', '12', '13'].map((p) => (
            <button type="button" key={p} class={fee.percent === Number(p) ? 'chip on' : 'chip'} onClick={() => setPercent(p)}>{p}%</button>
          ))}
          <span class="percent-input">
            <input inputMode="decimal" aria-label="Percentual da taxa" value={text} onInput={(e) => setPercent(e.currentTarget.value)} />%
          </span>
        </div>
      )}
      {fee.kind === 'fixed' && (
        <div class="fee-row"><MoneyInput label="Valor da taxa" value={fee.cents} onChange={(cents) => onChange({ kind: 'fixed', cents })} /></div>
      )}
    </section>
  )
}

function Payers({ people, bill, total, onChange }: {
  people: Person[]; bill: Bill; total: number; onChange: (p: Bill['payers']) => void
}) {
  const [multi, setMulti] = useState(bill.payers.length > 1)
  const paid = bill.payers.reduce((s, p) => s + p.cents, 0)
  const left = total - paid
  const toggle = (id: string) => {
    if (!multi) return onChange([{ personId: id, cents: 0 }])
    if (bill.payers.some((p) => p.personId === id)) return onChange(bill.payers.filter((p) => p.personId !== id))
    onChange([...bill.payers, { personId: id, cents: Math.max(left, 0) }])
  }
  const change = (on: boolean) => {
    setMulti(on)
    onChange(on ? bill.payers.map((p) => ({ ...p, cents: total })) : bill.payers.slice(0, 1))
  }
  return (
    <section class="card">
      <h2>Quem pagou</h2>
      <div class="chips">
        {people.map((p) => {
          const on = bill.payers.some((x) => x.personId === p.id)
          return (
            <button type="button" key={p.id} class={on ? 'chip person on' : 'chip person'} aria-pressed={on} onClick={() => toggle(p.id)}>
              <Avatar person={p} small />{p.name}
            </button>
          )
        })}
      </div>
      <label class="check">
        <input type="checkbox" checked={multi} onChange={(e) => change(e.currentTarget.checked)} />
        Mais de uma pessoa pagou esta conta
      </label>
      {multi && bill.payers.length > 0 && (
        <div class="payers">
          {bill.payers.map((x) => {
            const p = people.find((q) => q.id === x.personId)!
            const setCents = (cents: number) =>
              onChange(bill.payers.map((y) => (y.personId === x.personId ? { ...y, cents } : y)))
            return (
              <div class="payer" key={x.personId}>
                <span>{p.name}</span>
                {left !== 0 && x.cents + left > 0 && (
                  <button type="button" class="link" onClick={() => setCents(x.cents + left)}>Ajustar para {money(x.cents + left)}</button>
                )}
                <MoneyInput label={`Quanto ${p.name} pagou`} value={x.cents} onChange={setCents} />
              </div>
            )
          })}
          <p class={left ? 'hint warn' : 'hint ok'}>
            {left > 0 ? `Faltam ${money(left)}` : left < 0 ? `Passou ${money(-left)} do total` : 'Os pagamentos fecham com o total'}
          </p>
        </div>
      )}
    </section>
  )
}

export function BillPage(props: {
  ev: EventData; billId?: string
  /** Gasto que serve de modelo para um novo. */
  copyOf?: Bill
  onDuplicate: () => void; onSave: (b: Bill, another: boolean) => void; onDelete: () => void; onBack: () => void
}) {
  const { ev, billId, copyOf } = props
  const [slot, setSlot] = useState(billId ?? (copyOf ? `copia-${copyOf.id}` : 'new'))
  const [copied, setCopied] = useState(!!copyOf)
  const [pasting, setPasting] = useState<string | null>(null)
  const saved = ev.bills.find((b) => b.id === billId)
  const [draft] = useState(() => readDraft(ev.id, slot))
  const start = (b: Bill): Bill => ({ ...b, items: withNext(b.items, () => newItem({})) })
  const [bill, setBill] = useState<Bill>(() => start(clean(draft ?? saved ?? (copyOf ? copyBill(copyOf) : blankBill(ev)), ev.people)))
  // Só um item fica aberto por vez; os preenchidos viram uma linha.
  const [active, setActive] = useState<string>()
  const [launched, setLaunched] = useState('')
  const [recovered, setRecovered] = useState(!!draft)
  const [formKey, setFormKey] = useState(0)
  const [error, setError] = useState('')
  const finished = useRef(false)
  const first = useRef(true)
  const sections = useRef<Record<string, HTMLElement>>({})
  const anchor = useRef<{ el: HTMLElement; top: number } | null>(null)
  const opening = useRef(false)
  const titleFocus = useRef(false)
  const dropUndo = useRef(() => {})
  useLayoutEffect(() => () => dropUndo.current(), [])

  // Grava antes de pintar a tela: fechar o app logo após digitar não perde nada.
  useLayoutEffect(() => {
    if (first.current) return void (first.current = false)
    if (!finished.current) writeDraft(ev.id, slot, bill)
  }, [bill])

  const calc = useMemo(() => calcBill(bill), [bill])
  const set = (part: Partial<Bill>) => {
    setBill((b) => ({ ...b, ...part }))
    setError('')
  }
  const setItems = (change: (items: Item[]) => Item[]) => {
    setBill((b) => start({ ...b, items: change(b.items) }))
    setError('')
  }
  const setItem = (id: string, part: Partial<Item>) =>
    setItems((items) => items.map((i) => (i.id === id ? { ...i, ...part } : i)))
  const removeItem = (item: Item, at: number) => {
    setItems((items) => items.filter((i) => i.id !== item.id))
    dropUndo.current = offerUndo(`${item.name.trim() || 'Item'} removido.`, () =>
      setItems((items) => [...items.slice(0, at), item, ...items.slice(at)]))
  }
  const addPasted = (pasted: PastedItem[]) => {
    setItems((items) => [...items.filter((i) => !isBlank(i)), ...pasted.map((p) => ({ ...newItem(everyone(ev.people)), ...p }))])
    setActive(undefined)
    setPasting(null)
  }
  /** Colou várias linhas em um campo só: oferece separar em itens. */
  const onPaste = (e: ClipboardEvent) => {
    const text = e.clipboardData?.getData('text') ?? ''
    if (!/\n./.test(text) || parseItems(text).items.length < 2) return
    e.preventDefault()
    setPasting(text)
  }
  const single = bill.items.filter((i) => !isBlank(i)).length <= 1

  // Ao recolher um item acima, a página encolhe. Rola a diferença para que o
  // campo tocado não fuja do dedo.
  const activate = (id: string, el: HTMLElement) => {
    if (id === active) return
    anchor.current = { el, top: el.getBoundingClientRect().top }
    setActive(id)
  }
  const openItem = (id: string) => {
    const el = document.activeElement as HTMLElement
    anchor.current = { el, top: el.getBoundingClientRect().top }
    opening.current = true
    setActive(id)
  }
  useLayoutEffect(() => {
    const a = anchor.current
    anchor.current = null
    if (!active || !a) return
    const section = sections.current[active]
    const el = opening.current ? section : a.el
    if (el?.isConnected) scrollBy(0, el.getBoundingClientRect().top - a.top)
    if (opening.current) section?.querySelector('h2')?.focus({ preventScroll: true })
    opening.current = false
  }, [active])

  /** Enter anda para o próximo campo em vez de salvar a conta pela metade. */
  const onEnter = (e: KeyboardEvent, item: Item, field: 'name' | 'value') => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const own = sections.current[item.id]
    if (field === 'name') return own?.querySelectorAll<HTMLElement>('.item-fields input')[1]?.focus()
    if (!Object.values(item.shares).some((w) => w > 0)) return own?.querySelector<HTMLElement>('.share-name')?.focus()
    const next = bill.items[bill.items.length - 1]!
    sections.current[next.id]?.querySelector('input')?.focus()
  }

  const finish = (then: () => void) => {
    finished.current = true
    writeDraft(ev.id, slot, null)
    then()
  }
  const reset = (b: Bill) => {
    dropUndo.current()
    first.current = true
    finished.current = false
    setBill(start(b))
    setActive(undefined)
    setFormKey((k) => k + 1)
    setRecovered(false)
    setError('')
  }
  const save = (another = false) => {
    const title = bill.title.trim()
    const payers = bill.payers.filter((p) => bill.payers.length === 1 || p.cents > 0)
    const next: Bill = { ...bill, title, payers, items: bill.items.filter((i) => !isBlank(i)).map((i) => ({ ...i, name: i.name.trim() })) }
    const problem = !title ? 'Diga o que foi esse gasto.' : next.items.length ? billProblem(next) : 'Informe o valor do gasto.'
    if (problem) return setError(problem)
    finish(() => props.onSave(next, another))
    if (!another) return
    setLaunched(`${title} salvo, ${money(calcBill(next).total)}. Pode lançar o próximo.`)
    // Ao sair de uma cópia, um gasto novo já começado volta em vez de ser apagado.
    const waiting = slot === 'new' ? null : readDraft(ev.id, 'new')
    setSlot('new')
    setCopied(false)
    reset(waiting ? clean(waiting, ev.people) : { ...blankBill(ev), date: next.date })
    setRecovered(!!waiting)
    scrollTo(0, 0)
    titleFocus.current = true
  }
  const discard = () => {
    writeDraft(ev.id, slot, null)
    reset(saved ?? (copyOf && copied ? copyBill(copyOf) : blankBill(ev)))
  }

  return (
    <div class="page bill-page">
      <header class="bar">
        <button type="button" class="icon-btn" aria-label="Voltar" onClick={props.onBack}><Icon name="back" /></button>
        <h1>{saved ? 'Editar gasto' : 'Novo gasto'}</h1>
      </header>
      <main>
      {recovered && (
        <p class="banner">Recuperamos o que você tinha digitado. <button type="button" class="link" onClick={discard}>Descartar</button></p>
      )}
      {copied && !recovered && <p class="banner">Cópia de {copyOf!.title}. Mude o que for diferente e salve.</p>}
      {launched && <p class="banner" role="status">{launched}</p>}
      <form key={formKey} onSubmit={(e) => { e.preventDefault(); save() }}>
        <div class="col">
        <section class="card two">
          <label>O que foi
            <input value={bill.title} placeholder="Bar, Uber, mercado" autocomplete="off" enterkeyhint="next"
              ref={(el) => { if (el && titleFocus.current) { titleFocus.current = false; el.focus() } }}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return
                e.preventDefault()
                sections.current[bill.items[0]!.id]?.querySelectorAll<HTMLElement>('.item-fields input')[1]?.focus()
              }}
              onInput={(e) => { setLaunched(''); set({ title: e.currentTarget.value }) }} />
          </label>
          <label>Data
            <input type="date" value={bill.date} onInput={(e) => set({ date: e.currentTarget.value })} />
          </label>
        </section>

        {bill.items.map((item, n) => {
          const waiting = n > 0 && n === bill.items.length - 1 && isBlank(item)
          const done = item.cents > 0 && Object.values(item.shares).some((w) => w > 0)
          if (!single && done && item.id !== active)
            return <ItemLine key={item.id} item={item} n={n} people={ev.people} noFee={calc.fee > 0 && !item.hasFee} onOpen={() => openItem(item.id)} />
          return (
            <section class={waiting ? 'card item waiting' : 'card item'} key={item.id} ref={(el) => void (el && (sections.current[item.id] = el))}
              // Botões ativam só depois do clique: se a página mexesse antes, o toque se perderia.
              onFocusCapture={(e) => { if ((e.target as HTMLElement).matches('input:not([type=checkbox])')) activate(item.id, e.target as HTMLElement) }}
              onClickCapture={(e) => activate(item.id, e.target as HTMLElement)}>
              {!waiting && (
                <div class="row-between">
                  <h2 tabIndex={-1}>{single ? 'Valor' : `Item ${n + 1}`}</h2>
                  {!single && (
                    <button type="button" class="icon-btn" aria-label={`Remover item ${n + 1}`}
                      onClick={() => removeItem(item, n)}><Icon name="close" /></button>
                  )}
                </div>
              )}
              <div class="item-fields">
                <input value={item.name} autocomplete="off" enterkeyhint="next"
                  placeholder={waiting ? 'Próximo item' : single ? 'Item (opcional)' : 'Pizza, suco, couvert'}
                  aria-label={`Nome do item ${n + 1}`} onPaste={onPaste} onKeyDown={(e) => onEnter(e, item, 'name')}
                  onInput={(e) => setItem(item.id, { name: e.currentTarget.value })} />
                <MoneyInput label={`Valor do item ${n + 1}, sem taxa`} value={item.cents}
                  onKeyDown={(e) => onEnter(e, item, 'value')} onChange={(cents) => setItem(item.id, { cents })} />
              </div>
              {!waiting && bill.fee.kind !== 'none' && !single && (
                <label class="check">
                  <input type="checkbox" checked={item.hasFee} onChange={(e) => setItem(item.id, { hasFee: e.currentTarget.checked })} />
                  {item.hasFee
                    ? <span>Entra na taxa: {money(item.cents)} vira <b>{money(calc.items[n]!.total)}</b></span>
                    : 'Entra na taxa'}
                </label>
              )}
              {!waiting && <Consumers people={ev.people} item={item} onChange={(shares) => setItem(item.id, { shares })} />}
            </section>
          )
        })}

        <button type="button" class="link paste" onClick={() => setPasting('')}>Colar lista de itens</button>
        </div>
        <div class="col side">
        <FeeField fee={bill.fee} onChange={(fee) => set({ fee })} />
        <Payers people={ev.people} bill={bill} total={calc.total} onChange={(payers) => set({ payers })} />

        {saved && <button type="button" class="btn wide" onClick={props.onDuplicate}><Icon name="copy" /> Duplicar gasto</button>}
        {saved && <DangerButton label="Excluir gasto" confirm="Toque de novo para excluir" onConfirm={() => finish(props.onDelete)} />}

        <footer class="save-bar">
          <p class="error" role="alert">{error}</p>
          <div class="save-row">
            <div class="save-total">
              <strong>{money(calc.total)}</strong>
              <span>{calc.fee ? `${money(calc.base)} + ${money(calc.fee)} de taxa` : feeLabel({ kind: 'none' })}</span>
            </div>
            {!saved && <button type="button" class="btn" onClick={() => save(true)}>Salvar e lançar outro</button>}
            <button class="btn primary">Salvar</button>
          </div>
        </footer>
        </div>
      </form>
      </main>
      {pasting !== null && <PasteSheet initial={pasting} onAdd={addPasted} onClose={() => setPasting(null)} />}
    </div>
  )
}
