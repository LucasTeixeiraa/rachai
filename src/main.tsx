import '@fontsource-variable/figtree/index.css'
import '@fontsource-variable/gabarito/index.css'
import { render } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import type { Bill } from './core/types'
import { saveEvent, useEvents } from './store'
import './style.css'
import { BillPage } from './ui/BillPage'
import { EventPage } from './ui/EventPage'
import { Home } from './ui/Home'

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

function App() {
  const { events, saveError } = useEvents()
  const [root, id, page, billId] = useRoute()
  const ev = root === 'e' ? events.find((e) => e.id === id) : undefined
  let view = <Home events={events} />
  if (ev && (page === 'novo' || (page === 'g' && ev.bills.some((b) => b.id === billId)))) {
    // replace: o botão voltar do celular não reabre o formulário já salvo.
    const leave = () => location.replace(`#/e/${ev.id}`)
    const save = (b: Bill, another: boolean) => {
      const exists = ev.bills.some((x) => x.id === b.id)
      saveEvent({ ...ev, bills: exists ? ev.bills.map((x) => (x.id === b.id ? b : x)) : [...ev.bills, b] })
      if (!another) leave()
    }
    view = (
      <BillPage key={billId ?? 'novo'} ev={ev} billId={billId} onSave={save} onBack={leave}
        onDelete={() => { saveEvent({ ...ev, bills: ev.bills.filter((b) => b.id !== billId) }); leave() }} />
    )
  } else if (ev) view = <EventPage key={ev.id} ev={ev} tab={page === 'resumo' ? 'resumo' : 'gastos'} />
  return (
    <>
      {saveError && <p class="banner bad">Não deu para salvar neste navegador. Libere espaço ou saia do modo anônimo antes de continuar.</p>}
      {view}
    </>
  )
}

render(<App />, document.getElementById('app')!)
