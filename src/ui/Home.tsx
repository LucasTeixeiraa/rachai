import { useEffect, useRef, useState } from 'preact/hooks'
import { dateLabel, money, plural } from '../core/format'
import { settle } from '../core/settle'
import { calcEvent } from '../core/split'
import type { EventData } from '../core/types'
import { backupFile, newEvent, restoreBackup, saveEvent } from '../store'
import { EventSheet } from './EventSheet'
import { Avatar, download, Icon, useNotice } from './kit'

interface InstallPrompt extends Event { prompt: () => Promise<unknown> }
let installPrompt: InstallPrompt | null = null
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  installPrompt = e as InstallPrompt
  dispatchEvent(new Event('rachai:install'))
})

function status(ev: EventData): string {
  const calc = calcEvent(ev)
  if (!calc.total) return 'sem gastos'
  const n = settle(ev, calc).pending.length
  return n ? `falta${n > 1 ? 'm' : ''} ${n} Pix` : 'quitado'
}

export function Home({ events }: { events: EventData[] }) {
  const [creating, setCreating] = useState<EventData | null>(null)
  const [install, setInstall] = useState(installPrompt)
  const [notice, notify] = useNotice()
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const l = () => setInstall(installPrompt)
    addEventListener('rachai:install', l)
    return () => removeEventListener('rachai:install', l)
  }, [])

  const restore = async (f?: File) => {
    if (!f) return
    try {
      const n = restoreBackup(await f.text())
      notify(n ? `${plural(n, 'evento restaurado', 'eventos restaurados')}.` : 'Você já tem a versão mais recente de tudo.')
    } catch {
      notify('Esse arquivo não é um backup do Rachaí.')
    }
  }

  return (
    <div class="page home">
      <header class="brand">
        <img src="./icon.svg" alt="" width="64" height="64" />
        <div><h1>Rachaí</h1><p>Lance os gastos. O app diz quem manda Pix para quem.</p></div>
      </header>
      <main>
        <button type="button" class="btn primary wide" onClick={() => setCreating(newEvent())}><Icon name="plus" /> Novo evento</button>
        {events.length === 0 ? (
          <div class="empty card">
            <h2>Comece pelo evento</h2>
            <p>Uma viagem, um bar, um churrasco. Dê um nome e diga quem estava lá.</p>
          </div>
        ) : (
          <ul class="events">
            {[...events].sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt).map((ev) => (
              <li key={ev.id}>
                <a href={`#/e/${ev.id}`}>
                  <span class="bill-main">
                    <b>{ev.name}</b><small>{dateLabel(ev.date, true)}</small>
                    <span class="stack">{ev.people.slice(0, 8).map((p) => <Avatar key={p.id} person={p} small />)}</span>
                  </span>
                  <span class="bill-sum"><b>{money(calcEvent(ev).total)}</b><small>{status(ev)}</small></span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </main>
      <footer class="home-foot">
        <p>Seus dados ficam só neste aparelho. Salve um backup para guardar ou levar para outro.</p>
        <div class="actions">
          {install && <button type="button" class="btn" onClick={() => { void install.prompt(); installPrompt = null; setInstall(null) }}>Instalar app</button>}
          {events.length > 0 && <button type="button" class="btn" onClick={() => download(backupFile())}>Salvar backup</button>}
          <button type="button" class="btn" onClick={() => file.current!.click()}>Restaurar backup</button>
          <input ref={file} type="file" accept=".json,application/json" hidden
            onChange={(e) => { const el = e.currentTarget; void restore(el.files?.[0]).then(() => (el.value = '')) }} />
        </div>
        <p class="notice" role="status">{notice}</p>
      </footer>
      {creating && (
        <EventSheet event={creating} isNew onClose={() => setCreating(null)} onDelete={() => {}}
          onSave={(ev) => { saveEvent(ev); location.hash = `#/e/${ev.id}` }} />
      )}
    </div>
  )
}
