import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { feeLabel, money, parsePercent, today } from '../core/format'
import { billProblem, calcBill } from '../core/split'
import type { Bill, EventData, Fee, Item, Person } from '../core/types'
import { newId, readDraft, writeDraft } from '../store'
import { Avatar, DangerButton, Icon, MoneyInput, Segmented } from './kit'

const everyone = (people: Person[]) => Object.fromEntries(people.map((p) => [p.id, 1]))
const newItem = (shares: Record<string, number>): Item => ({ id: newId(), name: '', cents: 0, hasFee: true, shares })

function blankBill(ev: EventData): Bill {
  const last = ev.bills[ev.bills.length - 1]
  return {
    id: newId(), title: '', date: last?.date ?? (ev.date || today()), fee: { kind: 'none' },
    items: [newItem(everyone(ev.people))], payers: [],
  }
}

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
  ev: EventData; billId?: string; onSave: (b: Bill) => void; onDelete: () => void; onBack: () => void
}) {
  const { ev, billId } = props
  const slot = billId ?? 'new'
  const saved = ev.bills.find((b) => b.id === billId)
  const [draft] = useState(() => readDraft(ev.id, slot))
  const [bill, setBill] = useState<Bill>(() => clean(draft ?? saved ?? blankBill(ev), ev.people))
  const [recovered, setRecovered] = useState(!!draft)
  const [formKey, setFormKey] = useState(0)
  const [error, setError] = useState('')
  const finished = useRef(false)
  const first = useRef(true)
  const focusItem = useRef<string | undefined>(undefined)

  useEffect(() => {
    if (first.current) return void (first.current = false)
    if (!finished.current) writeDraft(ev.id, slot, bill)
  }, [bill])

  const calc = useMemo(() => calcBill(bill), [bill])
  const set = (part: Partial<Bill>) => {
    setBill((b) => ({ ...b, ...part }))
    setError('')
  }
  const setItem = (id: string, part: Partial<Item>) =>
    setBill((b) => ({ ...b, items: b.items.map((i) => (i.id === id ? { ...i, ...part } : i)) }))
  const single = bill.items.length === 1

  const finish = (then: () => void) => {
    finished.current = true
    writeDraft(ev.id, slot, null)
    then()
  }
  const save = () => {
    const title = bill.title.trim()
    const payers = bill.payers.filter((p) => bill.payers.length === 1 || p.cents > 0)
    const next: Bill = { ...bill, title, payers, items: bill.items.map((i) => ({ ...i, name: i.name.trim() })) }
    const problem = title ? billProblem(next) : 'Diga o que foi esse gasto.'
    if (problem) return setError(problem)
    finish(() => props.onSave(next))
  }
  const discard = () => {
    writeDraft(ev.id, slot, null)
    first.current = true
    setBill(saved ?? blankBill(ev))
    setFormKey((k) => k + 1)
    setRecovered(false)
    setError('')
  }

  return (
    <div class="page bill-page">
      <header class="bar">
        <button type="button" class="icon-btn" aria-label="Voltar" onClick={props.onBack}><Icon name="back" /></button>
        <h1>{saved ? 'Editar gasto' : 'Novo gasto'}</h1>
      </header>
      {recovered && (
        <p class="banner">Recuperamos o que você tinha digitado. <button type="button" class="link" onClick={discard}>Descartar</button></p>
      )}
      <form key={formKey} onSubmit={(e) => { e.preventDefault(); save() }}>
        <section class="card two">
          <label>O que foi
            <input value={bill.title} placeholder="Bar, Uber, mercado" autocomplete="off" onInput={(e) => set({ title: e.currentTarget.value })} />
          </label>
          <label>Data
            <input type="date" value={bill.date} onInput={(e) => set({ date: e.currentTarget.value })} />
          </label>
        </section>

        {bill.items.map((item, n) => (
          <section class="card item" key={item.id}>
            <div class="row-between">
              <h2>{single ? 'Valor' : `Item ${n + 1}`}</h2>
              {!single && (
                <button type="button" class="icon-btn" aria-label={`Remover item ${n + 1}`}
                  onClick={() => {
                    const items = bill.items.filter((i) => i.id !== item.id)
                    set({ items: items.length === 1 ? items.map((i) => ({ ...i, hasFee: true })) : items })
                  }}><Icon name="close" /></button>
              )}
            </div>
            <div class="item-fields">
              <input value={item.name} placeholder={single ? 'Item (opcional)' : 'Pizza, suco, couvert'} autocomplete="off"
                aria-label={`Nome do item ${n + 1}`}
                ref={(el) => { if (el && focusItem.current === item.id) { focusItem.current = undefined; el.focus() } }}
                onInput={(e) => setItem(item.id, { name: e.currentTarget.value })} />
              <MoneyInput label={`Valor do item ${n + 1}, sem taxa`} value={item.cents} onChange={(cents) => setItem(item.id, { cents })} />
            </div>
            {bill.fee.kind !== 'none' && !single && (
              <label class="check">
                <input type="checkbox" checked={item.hasFee} onChange={(e) => setItem(item.id, { hasFee: e.currentTarget.checked })} />
                {item.hasFee
                  ? <span>Entra na taxa: {money(item.cents)} vira <b>{money(calc.items[n]!.total)}</b></span>
                  : 'Entra na taxa'}
              </label>
            )}
            <Consumers people={ev.people} item={item} onChange={(shares) => setItem(item.id, { shares })} />
          </section>
        ))}
        <button type="button" class="btn wide add-item" onClick={() => {
          const item = newItem({})
          focusItem.current = item.id
          set({ items: [...bill.items, item] })
        }}><Icon name="plus" /> Adicionar item</button>

        <FeeField fee={bill.fee} onChange={(fee) => set({
          fee,
          // Com um item só não há a opção "entra na taxa": ele sempre entra.
          items: single ? bill.items.map((i) => ({ ...i, hasFee: true })) : bill.items,
        })} />
        <Payers people={ev.people} bill={bill} total={calc.total} onChange={(payers) => set({ payers })} />

        {saved && <DangerButton label="Excluir gasto" confirm="Toque de novo para excluir" onConfirm={() => finish(props.onDelete)} />}

        <footer class="save-bar">
          <p class="error" role="alert">{error}</p>
          <div class="save-row">
            <div>
              <strong>{money(calc.total)}</strong>
              <span>{calc.fee ? `${money(calc.base)} + ${money(calc.fee)} de taxa` : feeLabel({ kind: 'none' })}</span>
            </div>
            <button class="btn primary">Salvar</button>
          </div>
        </footer>
      </form>
    </div>
  )
}
