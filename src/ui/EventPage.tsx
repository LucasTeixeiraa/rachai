import { useMemo, useState } from 'preact/hooks'
import { agreed, changesSince } from '../core/changes'
import { amount, dateLabel, money, plural } from '../core/format'
import { settle } from '../core/settle'
import { calcEvent } from '../core/split'
import type { EventData, Transfer } from '../core/types'
import { deleteEvent, saveEvent } from '../store'
import { DeleteEventSheet } from './DeleteEventSheet'
import { EventSheet } from './EventSheet'
import { Avatar, Icon, Segmented } from './kit'
import { ShareSheet } from './ShareSheet'
import { TransferSheet } from './TransferSheet'

type Open = { kind: 'share' } | { kind: 'delete' } | { kind: 'event'; pix?: string } | { kind: 'transfer'; t: Transfer }

export function EventPage({ ev, tab }: { ev: EventData; tab: 'gastos' | 'resumo' }) {
  const [open, setOpen] = useState<Open | null>(null)
  const calc = useMemo(() => calcEvent(ev), [ev.people, ev.bills])
  const settlement = useMemo(() => settle(ev, calc), [ev.mode, ev.hubId, ev.done, calc])
  const changes = useMemo(() => changesSince(ev.told, settlement), [ev.told, settlement])
  const told = (by: 'sent' | 'paid') => ({ by, transfers: agreed(settlement) })
  const person = (id: string) => ev.people.find((p) => p.id === id)!
  const base = `#/e/${ev.id}`
  const close = () => setOpen(null)

  const longest = Math.max(0, ...[...calc.people.values()].flatMap((t) => [t.paid, t.consumed, Math.abs(t.balance)]).map((c) => amount(c).length))

  const expenses = (
    <section class="pane" data-active={tab === 'gastos'} aria-label="Gastos">
      {ev.bills.length === 0 ? (
        <div class="empty card">
          <h2>Nenhum gasto ainda</h2>
          <p>Lance o primeiro: quanto foi, quem consumiu e quem pagou.</p>
        </div>
      ) : (
        <ul class="bills">
          {[...calc.bills].reverse().map(({ bill, base: value, fee, total, paid }) => (
            <li key={bill.id}>
              <a href={`${base}/g/${bill.id}`}>
                <span class="bill-main">
                  <b>{bill.title}</b>
                  <small>{[...paid.keys()].map((id) => person(id).name).join(' e ')} {paid.size > 1 ? 'pagaram' : 'pagou'}, {dateLabel(bill.date)}
                    {bill.items.length > 1 && `, ${bill.items.length} itens`}</small>
                </span>
                <span class="bill-sum">
                  <b>{money(total)}</b>
                  <small>{fee ? `${amount(value)} + ${amount(fee)} taxa` : 'sem taxa'}</small>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
      <a class="btn primary fab" href={`${base}/novo`}><Icon name="plus" /> Novo gasto</a>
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
              <p>Não precisa mais: {changes.gone.map((t) => `${ev.people.find((p) => p.id === t.from)?.name ?? '?'} para ${ev.people.find((p) => p.id === t.to)?.name ?? '?'}, ${money(t.cents)}`).join('; ')}.</p>
            )}
            <button type="button" class="link" onClick={() => saveEvent({ ...ev, told: told('sent') })}>Já avisei o grupo</button>
          </div>
        )}
        {settlement.pending.length === 0 && (
          <p class="settled">{calc.total === 0 ? 'Os Pix aparecem aqui quando houver gastos.' : 'Tudo certo, ninguém deve nada.'}</p>
        )}
        <ul class="transfers">
          {settlement.pending.map((t) => {
            const before = changes?.before(t)
            return <li key={`${t.from}${t.to}`}>
              <button type="button" onClick={() => setOpen({ kind: 'transfer', t })}>
                <Avatar person={person(t.from)} />
                <span class="route"><b>{person(t.from).name}</b><Icon name="arrow" /><b>{person(t.to).name}</b></span>
                <span class="owed">
                  <strong>{money(t.cents)}</strong>
                  {before !== undefined && <small>{before !== null ? `era ${money(before)}` : settlement.done.some((d) => d.from === t.from && d.to === t.to) ? 'a mais' : 'novo'}</small>}
                </span>
              </button>
            </li>
          })}
          {settlement.done.map((t, i) => (
            <li key={`d${i}`} class="done">
              <span class="done-row">
                <Icon name="check" />
                <span class="route">{person(t.from).name}<Icon name="arrow" />{person(t.to).name}</span>
                <span>{money(t.cents)}</span>
                <button type="button" class="link" onClick={() => saveEvent({ ...ev, done: ev.done.filter((_, k) => k !== i) })}>Desfazer</button>
              </span>
            </li>
          ))}
        </ul>
        {calc.total > 0 && (
          <>
            <button type="button" class="btn primary wide" onClick={() => setOpen({ kind: 'share' })}><Icon name="share" /> Compartilhar</button>
            <div class="mode">
              <Segmented label="Como compensar" value={ev.mode} onChange={(mode) => saveEvent({ ...ev, mode })}
                options={[['direct', 'Pagar direto'], ['hub', 'Centralizar em um']]} />
              {ev.mode === 'hub' ? (
                <label class="inline">Quem centraliza
                  <select value={settlement.hubId} onChange={(e) => saveEvent({ ...ev, hubId: e.currentTarget.value })}>
                    {ev.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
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
              {ev.people.map((p) => {
                const t = calc.people.get(p.id)!
                return (
                  <tr key={p.id}>
                    <th scope="row">{p.name}</th><td>{amount(t.paid)}</td><td>{amount(t.consumed)}</td>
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
          <button type="button" class="people-btn" onClick={() => setOpen({ kind: 'event' })} aria-label="Editar evento e pessoas">
            {ev.people.slice(0, 4).map((p) => <Avatar key={p.id} person={p} small />)}
            {ev.people.length > 4 && <small>+{ev.people.length - 4}</small>}
            <Icon name="edit" />
          </button>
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
      <main class="panes">{expenses}{summary}</main>

      {open?.kind === 'share' && <ShareSheet ev={ev} calc={calc} settlement={settlement} onClose={close}
        onSent={() => saveEvent({ ...ev, told: told('sent') })} />}
      {open?.kind === 'event' && (
        <EventSheet event={ev} isNew={false} openPix={open.pix} onClose={close}
          onSave={(next) => { saveEvent(next); close() }}
          onDelete={() => setOpen({ kind: 'delete' })} />
      )}
      {open?.kind === 'delete' && (
        <DeleteEventSheet ev={ev} onClose={close} onConfirm={() => { deleteEvent(ev.id); location.replace('#/') }} />
      )}
      {open?.kind === 'transfer' && (
        <TransferSheet transfer={open.t} from={person(open.t.from)} to={person(open.t.to)} onClose={close}
          onAddPix={() => setOpen({ kind: 'event', pix: open.t.to })}
          onDone={() => { saveEvent({ ...ev, done: [...ev.done, open.t], told: ev.told ?? told('paid') }); close() }} />
      )}
    </div>
  )
}
