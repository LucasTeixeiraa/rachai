import { useState } from 'preact/hooks'
import { join, split } from '../core/groups'
import { isValidKey, PIX_TYPES } from '../core/pix'
import type { EventData, Person, PixInfo } from '../core/types'
import { knownPeople, newId } from '../store'
import { Groups } from './Groups'
import { Avatar, COLORS, Icon, Sheet } from './kit'

function PixFields({ person, onChange }: { person: Person; onChange: (pix?: PixInfo) => void }) {
  const pix = person.pix ?? { type: 'phone' as const, key: '' }
  const info = PIX_TYPES.find((t) => t.type === pix.type)!
  const set = (part: Partial<PixInfo>) => {
    const next = { ...pix, ...part }
    onChange(next.key.trim() || next.holder?.trim() || next.type !== 'phone' ? next : undefined)
  }
  return (
    <div class="pix-fields">
      <label>Tipo de chave
        <select value={pix.type} onChange={(e) => set({ type: e.currentTarget.value as PixInfo['type'] })}>
          {PIX_TYPES.map((t) => <option key={t.type} value={t.type}>{t.label}</option>)}
        </select>
      </label>
      <label>Chave
        <input value={pix.key} placeholder={info.hint} autocomplete="off" autocapitalize="off" spellcheck={false}
          inputMode={pix.type === 'cpf' ? 'numeric' : pix.type === 'phone' ? 'tel' : pix.type === 'email' ? 'email' : 'text'}
          onInput={(e) => set({ key: e.currentTarget.value })} />
      </label>
      <label class="full">Nome do titular (opcional)
        <input value={pix.holder ?? ''} placeholder={person.name} autocomplete="off"
          onInput={(e) => set({ holder: e.currentTarget.value })} />
      </label>
      {pix.key.trim() && !isValidKey(pix) && <p class="hint warn full">Essa chave não parece ser {info.label} válida. Confira antes de compartilhar.</p>}
    </div>
  )
}

export function EventSheet(props: {
  event: EventData; isNew: boolean; openPix?: string
  onSave: (ev: EventData) => void; onDelete?: () => void; onClose: () => void
}) {
  const [ev, setEv] = useState(props.event)
  const [name, setName] = useState('')
  const [pixOpen, setPixOpen] = useState(props.openPix)
  const [error, setError] = useState('')
  const [picking, setPicking] = useState<string[] | null>(null)
  const has = (n: string) => ev.people.some((p) => p.name.toLowerCase() === n.toLowerCase())
  const suggestions = knownPeople().filter((p) => !has(p.name)).slice(0, 12)

  const withPerson = (base: EventData, raw: string, pix?: PixInfo): EventData => {
    const n = raw.trim().replace(/\s+/g, ' ')
    if (!n || base.people.some((p) => p.name.toLowerCase() === n.toLowerCase())) return base
    const used = new Set(base.people.map((p) => p.color))
    const free = COLORS.findIndex((_, i) => !used.has(i))
    return { ...base, people: [...base.people, { id: newId(), name: n, color: free < 0 ? base.people.length : free, pix }] }
  }
  // Vários nomes de uma vez: "Ana, Bia, Caio".
  const withTyped = (base: EventData) => name.split(/[,;\n]/).reduce((e, n) => withPerson(e, n), base)
  const add = () => {
    setEv(withTyped(ev))
    setName('')
    setError('')
  }
  const patch = (id: string, part: Partial<Person>) =>
    setEv({ ...ev, people: ev.people.map((p) => (p.id === id ? { ...p, ...part } : p)) })
  const remove = (p: Person) => {
    const used = ev.bills.some((b) => b.payers.some((x) => x.personId === p.id) || b.items.some((i) => i.shares[p.id])) ||
      ev.done.some((t) => t.from === p.id || t.to === p.id)
    if (used) return setError(`${p.name} já aparece em gastos. Tire a pessoa dos gastos antes de remover.`)
    setPicking(picking?.filter((id) => id !== p.id) ?? null)
    // Quem dependia desta pessoa para o Pix volta a acertar sozinho.
    const people = ev.people.some((x) => x.with === p.id) ? split(ev.people, p.id) : ev.people
    setEv({ ...ev, people: people.filter((x) => x.id !== p.id), hubId: ev.hubId === p.id ? undefined : ev.hubId })
  }
  const save = () => {
    const next = withTyped(ev)
    const names = next.people.map((p) => p.name.trim().toLowerCase())
    if (!next.name.trim()) return setError('Dê um nome ao evento.')
    if (names.some((n) => !n)) return setError('Há uma pessoa sem nome.')
    if (new Set(names).size < names.length) return setError('Há duas pessoas com o mesmo nome.')
    if (next.people.length < 2) return setError('Adicione pelo menos duas pessoas.')
    // Marcou o casal e salvou sem tocar em "Juntar": a intenção é a mesma.
    const people = picking && picking.length > 1 ? join(next.people, picking) : next.people
    props.onSave({
      ...next, name: next.name.trim(),
      people: people.map((p) => ({ ...p, name: p.name.trim(), pix: p.pix?.key.trim() ? p.pix : undefined })),
    })
  }

  return (
    <Sheet title={props.isNew ? 'Novo evento' : 'Evento e pessoas'} onClose={props.onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save() }}>
        <div class="two">
          <label>Nome do evento
            <input value={ev.name} placeholder="Viagem, bar, churrasco" autocomplete="off"
              onInput={(e) => setEv({ ...ev, name: e.currentTarget.value })} />
          </label>
          <label>Data
            <input type="date" value={ev.date} onInput={(e) => setEv({ ...ev, date: e.currentTarget.value })} />
          </label>
        </div>

        <h3>Pessoas</h3>
        <ul class="people-edit">
          {ev.people.map((p) => (
            <li key={p.id}>
              <div class="person-row">
                <Avatar person={p} />
                <input value={p.name} aria-label={`Nome de ${p.name}`} autocomplete="off"
                  onInput={(e) => patch(p.id, { name: e.currentTarget.value })} />
                <button type="button" class={p.pix?.key ? 'chip on' : 'chip'} aria-expanded={pixOpen === p.id}
                  onClick={() => setPixOpen(pixOpen === p.id ? undefined : p.id)}>{p.pix?.key ? 'Pix' : '+ Pix'}</button>
                <button type="button" class="icon-btn" aria-label={`Remover ${p.name}`} onClick={() => remove(p)}><Icon name="close" /></button>
              </div>
              {pixOpen === p.id && <PixFields person={p} onChange={(pix) => patch(p.id, { pix })} />}
            </li>
          ))}
        </ul>
        <div class="add-row">
          <input value={name} placeholder="Nome (ou vários: Ana, Bia, Caio)" aria-label="Adicionar pessoa" autocomplete="off"
            onInput={(e) => setName(e.currentTarget.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && name.trim()) { e.preventDefault(); add() } }} />
          <button type="button" class="btn" onClick={add}>Adicionar</button>
        </div>
        {suggestions.length > 0 && (
          <div class="chips" aria-label="Pessoas de outros eventos">
            {suggestions.map((p) => (
              <button type="button" class="chip" key={p.id} onClick={() => setEv(withPerson(ev, p.name, p.pix))}>+ {p.name}</button>
            ))}
          </div>
        )}
        <Groups people={ev.people} picking={picking} onPick={setPicking} onChange={(people) => setEv({ ...ev, people })} />
        <p class="error" role="alert">{error}</p>
        <button class="btn primary wide">{props.isNew ? 'Criar evento' : 'Salvar'}</button>
      </form>
      {props.onDelete && <button type="button" class="btn danger" onClick={props.onDelete}><Icon name="trash" /> Excluir evento</button>}
    </Sheet>
  )
}
