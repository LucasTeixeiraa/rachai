import '@fontsource-variable/figtree/index.css'
import '@fontsource-variable/gabarito/index.css'
import { render } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import type { Bill } from './core/types'
import { getEvent, saveEvent, useEvents } from './store'
import './style.css'
import { BillPage } from './ui/BillPage'
import { EventPage } from './ui/EventPage'
import { Home } from './ui/Home'
import { PixPage } from './ui/PixPage'
import { SharedEvent } from './ui/SharedEvent'
import { offerUndo, UndoToast } from './ui/undo'

function useRoute(): string[] {
  const read = () => location.hash.replace(/^#\/?/, '').split('/')
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const l = () => { setRoute(read()); scrollTo(0, 0) }
    addEventListener('hashchange', l)
    return () => removeEventListener('hashchange', l)
  }, [])
  return route
}

function deleteBill(eventId: string, bill: Bill) {
  const ev = getEvent(eventId)!
  const at = ev.bills.findIndex((b) => b.id === bill.id)
  saveEvent({ ...ev, bills: ev.bills.filter((b) => b.id !== bill.id) })
  offerUndo('Gasto excluído.', () => {
    const now = getEvent(eventId)
    if (!now) return
    // Se alguém saiu do evento nesse meio-tempo, o gasto não tem mais como voltar.
    const ids = [...bill.payers.map((p) => p.personId), ...bill.items.flatMap((i) => Object.keys(i.shares))]
    if (!ids.every((id) => now.people.some((p) => p.id === id))) return
    saveEvent({ ...now, bills: [...now.bills.slice(0, at), bill, ...now.bills.slice(at)] })
  })
}

function App() {
  const { events, saveError } = useEvents()
  const [root, id, page, billId] = useRoute()
  const ev = root === 'e' ? events.find((e) => e.id === id) : undefined
  let view = <Home events={events} />
  if (root === 'pix' && id) view = <PixPage key={id} data={id} at={page} />
  if (root === 'ver' && id) view = <SharedEvent key={id} data={id} tab={page === 'resumo' ? 'resumo' : 'gastos'} />
  if (ev && (page === 'novo' || (page === 'g' && ev.bills.some((b) => b.id === billId)))) {
    // replace: o botão voltar do celular não reabre o formulário já salvo.
    const leave = () => location.replace(`#/e/${ev.id}`)
    const save = (b: Bill, another: boolean) => {
      const exists = ev.bills.some((x) => x.id === b.id)
      saveEvent({ ...ev, bills: exists ? ev.bills.map((x) => (x.id === b.id ? b : x)) : [...ev.bills, b] })
      if (!another) leave()
    }
    view = (
      <BillPage key={`${page}${billId ?? ''}`} ev={ev} billId={page === 'g' ? billId : undefined}
        copyOf={page === 'novo' ? ev.bills.find((b) => b.id === billId) : undefined} onSave={save} onBack={leave}
        onDuplicate={() => location.replace(`#/e/${ev.id}/novo/${billId}`)}
        onDelete={() => { deleteBill(ev.id, ev.bills.find((b) => b.id === billId)!); leave() }} />
    )
  } else if (ev) view = <EventPage key={ev.id} ev={ev} tab={page === 'resumo' ? 'resumo' : 'gastos'} />
  return (
    <>
      {saveError && <p class="banner bad">Não deu para salvar neste navegador. Libere espaço ou saia do modo anônimo antes de continuar.</p>}
      {view}
      <UndoToast />
    </>
  )
}

render(<App />, document.getElementById('app')!)
