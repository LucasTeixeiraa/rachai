import { readEvent } from '../core/link'
import type { EventData } from '../core/types'
import { getEvent, keepEvent } from '../store'
import { BrokenLink } from './BrokenLink'
import { EventPage } from './EventPage'
import { offerUndo } from './undo'
import { useLink } from './useLink'

/** Evento aberto por um link: só leitura até a pessoa guardar neste aparelho. */
export function SharedEvent({ data, tab }: { data: string; tab: 'gastos' | 'resumo' }) {
  const ev = useLink(data, readEvent)
  if (ev === 'error') return <BrokenLink />
  if (!ev) return null
  const mine = getEvent(ev.id)
  const open = () => location.replace(`#/e/${ev.id}`)
  const keep = (next: EventData) => { keepEvent(next); open() }
  const replace = () => {
    const old = mine!
    // O link pode ter vindo sem as chaves Pix: não perde as que já estavam aqui.
    const people = ev.people.map((p) => (p.pix ? p : { ...p, pix: old.people.find((o) => o.name === p.name)?.pix }))
    keep({ ...ev, people })
    offerUndo('Evento trocado pela versão do link.', () => keepEvent(old))
  }
  const note = !mine ? (
    <>
      <p><b>Você está só vendo.</b> Guarde neste aparelho para continuar lançando gastos. As cópias não se atualizam sozinhas.</p>
      <button type="button" class="btn" onClick={() => keep(ev)}>Guardar neste aparelho</button>
    </>
  ) : mine.updatedAt === ev.updatedAt ? (
    <>
      <p>Este evento já está neste aparelho.</p>
      <button type="button" class="btn" onClick={open}>Abrir o meu</button>
    </>
  ) : (
    <>
      <p><b>Você já tem este evento,</b> em uma versão {mine.updatedAt > ev.updatedAt ? 'mais nova' : 'mais antiga'} que a do link. Trocar apaga o que só existe na sua.</p>
      <span class="actions">
        <button type="button" class="btn" onClick={open}>Abrir o meu</button>
        <button type="button" class="btn" onClick={replace}>Trocar pelo do link</button>
      </span>
    </>
  )
  return <EventPage ev={ev} tab={tab} view={{ base: `#/ver/${data}`, note }} />
}
