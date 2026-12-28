import type { ComponentChildren } from 'preact'
import { useMemo, useState } from 'preact/hooks'
import { agreed, changesSince } from '../core/changes'
import { amount, dateLabel, money, plural } from '../core/format'
import { accountRows, pixName, units } from '../core/groups'
import { billTexts, billTitle, matches } from '../core/search'
import { settle } from '../core/settle'
import { calcEvent, type BillCalc } from '../core/split'
import type { EventData, Transfer } from '../core/types'
import { keepEvent, saveEvent } from '../store'
import { DeleteEventSheet, deleteWithUndo } from './DeleteEventSheet'
import { EventSheet } from './EventSheet'
import { Avatar, Icon, SearchInput, Segmented } from './kit'
import { PaymentSheet } from './PaymentSheet'
import { ShareSheet } from './ShareSheet'
import { TransferSheet } from './TransferSheet'

/** Com poucos gastos a lista toda já está à vista. */
const SEARCH_FROM = 8

type Open = { kind: 'share' } | { kind: 'payment' } | { kind: 'delete' } | { kind: 'event'; pix?: string } | { kind: 'transfer'; t: Transfer }

/** Conferência de um gasto por quem recebeu o link: item por item, quem deve quanto. */
function BillDetails({ bill, ev }: { bill: BillCalc; ev: EventData }) {
  return (
    <ul class="bill-details">
      {bill.items.map((i) => (
        <li key={i.item.id}>
          <div class="row-between"><b>{i.item.name || bill.bill.title}</b><b>{money(i.total)}</b></div>
          <small>{ev.people.filter((p) => i.perPerson.has(p.id)).map((p) => `${p.name} ${amount(i.perPerson.get(p.id)!)}`).join(', ')}</small>
        </li>
      ))}
    </ul>
  )
}

export function EventPage({ ev, tab, view }: {
  ev: EventData; tab: 'gastos' | 'resumo'
  /** Presente quando o evento veio por link: nada pode ser alterado. */
  view?: { base: string; note: ComponentChildren }
}) {
  const [open, setOpen] = useState<Open | null>(null)
  const calc = useMemo(() => calcEvent(ev), [ev.people, ev.bills])
  const settlement = useMemo(() => settle(ev, calc), [ev.mode, ev.hubId, ev.done, ev.people, calc])
  const changes = useMemo(() => changesSince(ev.told, settlement), [ev.told, settlement])
  const told = () => ({ by: 'sent' as const, transfers: agreed(settlement) })
  const person = (id: string) => ev.people.find((p) => p.id === id)!
  const name = pixName(ev.people)
  const rows = accountRows(ev.people, calc)
  const pay = (t: Transfer) => {
    const next = { ...ev, done: [...ev.done, t] }
    saveEvent({ ...next, told: ev.told ?? { by: 'paid', transfers: agreed(settle(next, calc)) } })
    close()
  }
  const sentPart = (t: Transfer) =>
    settlement.done.reduce((s, d) => (d.from === t.from && d.to === t.to ? s + d.cents : s), 0)
  const [query, setQuery] = useState('')
  const found = query.trim() ? calc.bills.filter((b) => matches(query, billTexts(b.bill, ev.people))) : calc.bills
  const base = view?.base ?? `#/e/${ev.id}`
  const close = () => setOpen(null)

  const longest = Math.max(0, ...rows.flatMap(({ totals: t }) => [t.paid, t.consumed, Math.abs(t.balance)]).map((c) => amount(c).length))

  const expenses = (
    <section class="pane" data-active={tab === 'gastos'} aria-label="Gastos">
      {ev.bills.length >= SEARCH_FROM && (
        <div>
          <SearchInput label="Buscar gasto, item ou quem pagou" value={query} onChange={setQuery} />
          <p class="hint" role="status">{query.trim() && (found.length
            ? `${plural(found.length, 'gasto', 'gastos')}, ${money(found.reduce((s, b) => s + b.total, 0))}`
            : 'Nenhum gasto com essa busca.')}</p>
        </div>
      )}
      {ev.bills.length === 0 ? (
        <div class="empty card">
          <h2>Nenhum gasto ainda</h2>
          <p hidden={!!view}>Lance o primeiro: quanto foi, quem consumiu e quem pagou.</p>
        </div>
      ) : (
        <ul class="bills">
          {[...found].reverse().map((b) => {
            const { bill, base: value, fee, total, paid } = b
            const row = (
              <>
                <span class="bill-main">
                  <b>{billTitle(bill)}</b>
                  <small>{[...paid.keys()].map((id) => person(id).name).join(' e ')} {paid.size > 1 ? 'pagaram' : 'pagou'}, {dateLabel(bill.date)}
                    {bill.items.length > 1 && `, ${bill.items.length} itens`}</small>
                </span>
                <span class="bill-sum">
                  <b>{money(total)}</b>
                  <small>{fee ? `${amount(value)} + ${amount(fee)} taxa` : 'sem taxa'}</small>
                </span>
              </>
            )
            return (
              <li key={bill.id}>
                {view ? <details><summary>{row}</summary><BillDetails bill={b} ev={ev} /></details>
                  : <a href={`${base}/g/${bill.id}`}>{row}</a>}
              </li>
            )
          })}
        </ul>
      )}
      {!view && <a class="btn primary fab" href={`${base}/novo`}><Icon name="plus" /> Novo gasto</a>}
    </section>
  )

  const summary = (
    <section class="pane" data-active={tab === 'resumo'} aria-label="Resumo">
      <div class="card">
        <h2>Quem manda para quem</h2>
        {changes && (
          <div class="banner changed" role="status">
            <p><b>{ev.told!.by === 'sent' ? 'Os valores mudaram desde o último envio.' : 'Os valores mudaram depois que um Pix foi pago.'}</b>{' '}
              {settlement.done.length > 0 && 'Os valores abaixo já descontam o que foi pago. '}
              Envie a imagem de novo para o grupo.</p>
            {changes.gone.length > 0 && (
              <p>Não precisa mais: {changes.gone.map((t) => `${name(t.from)} para ${name(t.to)}, ${money(t.cents)}`).join('; ')}.</p>
            )}
            <button type="button" class="link" onClick={() => keepEvent({ ...ev, told: told() })}>Já avisei o grupo</button>
          </div>
        )}
        {settlement.pending.length === 0 && (
          <p class="settled">{calc.total === 0 ? 'Os Pix aparecem aqui quando houver gastos.' : 'Tudo certo, ninguém deve nada.'}</p>
        )}
        {calc.total === 0 && settlement.pending.length > 0 && (
          <p class="settled">Ainda não há gastos. Por enquanto, o adiantamento voltaria para quem mandou.</p>
        )}
        <ul class="transfers">
          {settlement.pending.map((t) => {
            const before = changes?.before(t)
            return <li key={`${t.from}${t.to}`}>
              <button type="button" onClick={() => setOpen({ kind: 'transfer', t })}>
                <Avatar person={person(t.from)} />
                <span class="route"><b>{name(t.from)}</b><Icon name="arrow" /><b>{name(t.to)}</b></span>
                <span class="owed">
                  <strong>{money(t.cents)}</strong>
                  {before !== undefined
                    ? <small>{before !== null ? `era ${money(before)}` : sentPart(t) ? 'a mais' : 'novo'}</small>
                    : sentPart(t) > 0 && <small>já mandou {money(sentPart(t))}</small>}
                </span>
              </button>
            </li>
          })}
          {settlement.done.map((t, i) => (
            <li key={`d${i}`} class="done">
              <span class="done-row">
                <Icon name="check" />
                <span class="route">{name(t.from)}<Icon name="arrow" />{name(t.to)}</span>
                <span>{money(t.cents)}</span>
                {view ? <span>pago</span> : <button type="button" class="link" onClick={() => saveEvent({ ...ev, done: ev.done.filter((_, k) => k !== i) })}>Desfazer</button>}
              </span>
            </li>
          ))}
        </ul>
        {!view && <button type="button" class="btn wide" onClick={() => setOpen({ kind: 'payment' })}>Registrar adiantamento ou Pix por fora</button>}
        {!view && calc.total > 0 && (
          <>
            <button type="button" class="btn primary wide" onClick={() => setOpen({ kind: 'share' })}><Icon name="share" /> Compartilhar</button>
            <div class="mode">
              <Segmented label="Como compensar" value={ev.mode} onChange={(mode) => saveEvent({ ...ev, mode })}
                options={[['direct', 'Pagar direto'], ['hub', 'Centralizar em um']]} />
              {ev.mode === 'hub' ? (
                <label class="inline">Quem centraliza
                  <select value={settlement.hubId} onChange={(e) => saveEvent({ ...ev, hubId: e.currentTarget.value })}>
                    {units(ev.people).map((u) => <option key={u.head.id} value={u.head.id}>{name(u.head.id)}</option>)}
                  </select>
                </label>
              ) : <p class="hint">Menor número possível de Pix. Quem tem a receber não precisa enviar nada.</p>}
            </div>
          </>
        )}
      </div>

      {calc.total > 0 && (
        <div class="card accounts">
          <h2>Conta de cada um</h2>
          <table class={longest > 8 ? 'long' : ''}>
            <thead><tr><th scope="col">Pessoa</th><th scope="col">Pagou</th><th scope="col">Consumiu</th><th scope="col">Saldo</th></tr></thead>
            <tbody>
              {rows.map(({ name: label, person: p, totals: t }) => {
                return (
                  <tr key={p?.id ?? label} class={p ? '' : 'together'}>
                    <th scope="row">{label}</th><td>{amount(t.paid)}</td><td>{amount(t.consumed)}</td>
                    <td class={t.balance > 0 ? 'credit' : t.balance < 0 ? 'debit' : ''}>
                      {t.balance > 0 ? '+' : t.balance < 0 ? '−' : ''}{amount(Math.abs(t.balance))}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p class="hint">Saldo positivo tem a receber, negativo tem a pagar.</p>
        </div>
      )}
    </section>
  )

  return (
    <div class="page event-page">
      <header class="hero">
        <div class="hero-top">
          <a class="icon-btn" href="#/" aria-label="Voltar para os eventos"><Icon name="back" /></a>
          <h1>{ev.name}</h1>
          {!view && <button type="button" class="people-btn" onClick={() => setOpen({ kind: 'event' })} aria-label="Editar evento e pessoas">
            {ev.people.slice(0, 4).map((p) => <Avatar key={p.id} person={p} small />)}
            {ev.people.length > 4 && <small>+{ev.people.length - 4}</small>}
            <Icon name="edit" />
          </button>}
        </div>
        <dl class="totals">
          <div><dt>Valor</dt><dd>{money(calc.base)}</dd></div>
          <div><dt>Taxas</dt><dd>{money(calc.fee)}</dd></div>
          <div class="grand"><dt>Total</dt><dd>{money(calc.total)}</dd></div>
        </dl>
        <nav class="tabs" aria-label="Seções do evento">
          <a href={base} aria-current={tab === 'gastos' ? 'page' : undefined}>Gastos</a>
          <a href={`${base}/resumo`} aria-current={tab === 'resumo' ? 'page' : undefined}>
            Resumo{settlement.pending.length > 0 && <small>{plural(settlement.pending.length, 'Pix', 'Pix')}</small>}
          </a>
        </nav>
      </header>
      {view && <aside class="view-note" aria-label="Evento aberto por link"><div class="banner">{view.note}</div></aside>}
      <main class="panes">{expenses}{summary}</main>

      {open?.kind === 'share' && <ShareSheet ev={ev} calc={calc} settlement={settlement} onClose={close}
        onSent={() => keepEvent({ ...ev, told: told() })} />}
      {open?.kind === 'event' && (
        <EventSheet event={ev} isNew={false} openPix={open.pix} onClose={close}
          onSave={(next) => { saveEvent(next); close() }}
          onDelete={() => setOpen({ kind: 'delete' })} />
      )}
      {open?.kind === 'delete' && (
        <DeleteEventSheet ev={ev} onClose={close} onConfirm={() => { deleteWithUndo(ev); location.replace('#/') }} />
      )}
      {open?.kind === 'transfer' && (
        <TransferSheet transfer={open.t} from={person(open.t.from)} to={person(open.t.to)} onClose={close}
          fromName={name(open.t.from)} toName={name(open.t.to)}
          event={ev.name}
          onAddPix={view ? undefined : () => setOpen({ kind: 'event', pix: open.t.to })}
          onPaid={view ? undefined : (cents) => pay({ ...open.t, cents })} />
      )}
      {open?.kind === 'payment' && <PaymentSheet ev={ev} onSave={pay} onClose={close} />}
    </div>
  )
}
