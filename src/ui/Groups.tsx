import { join, split, unitName, units } from '../core/groups'
import type { Person } from '../core/types'
import { Icon } from './kit'

/** Casais e famílias: quem consome separado, mas acerta com um Pix só. */
export function Groups(props: {
  people: Person[]; onChange: (people: Person[]) => void
  /** Pessoas marcadas para juntar; nulo enquanto ninguém está escolhendo. */
  picking: string[] | null; onPick: (ids: string[] | null) => void
}) {
  const { people, picking } = props
  const all = units(people)
  const groups = all.filter((u) => u.members.length > 1)
  const alone = all.filter((u) => u.members.length === 1).map((u) => u.head)
  if (people.length < 3 && groups.length === 0) return null
  return (
    <>
      <h3>Casal ou família</h3>
      {groups.map((u) => (
        <div class="group-row" key={u.head.id}>
          <b>{u.members.length > 2 ? u.members.map((m) => m.name).join(', ') : unitName(u)}</b>
          <label class="inline">Pix com
            <select value={u.head.id} onChange={(e) => {
              const id = e.currentTarget.value
              props.onChange(join(people, [id, ...u.members.map((m) => m.id).filter((m) => m !== id)]))
            }}>
              {u.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
          <button type="button" class="icon-btn" aria-label={`Separar ${u.members.map((m) => m.name).join(' e ')}`}
            onClick={() => props.onChange(split(people, u.head.id))}><Icon name="close" /></button>
        </div>
      ))}
      {picking ? (
        <div class="group-pick">
          <p class="hint">Quem paga junto? O consumo continua separado, mas sai um Pix só.</p>
          <div class="chips" role="group" aria-label="Quem paga junto">
            {alone.map((p) => {
              const on = picking.includes(p.id)
              return (
                <button type="button" key={p.id} class={on ? 'chip on' : 'chip'} aria-pressed={on}
                  onClick={() => props.onPick(on ? picking.filter((i) => i !== p.id) : [...picking, p.id])}>{p.name}</button>
              )
            })}
          </div>
          <div class="actions">
            <button type="button" class="btn" onClick={() => props.onPick(null)}>Cancelar</button>
            <button type="button" class="btn" disabled={picking.length < 2}
              onClick={() => { props.onChange(join(people, picking)); props.onPick(null) }}>Juntar</button>
          </div>
        </div>
      ) : alone.length > 1 && (
        <button type="button" class="btn wide" onClick={() => props.onPick([])}><Icon name="plus" /> Juntar quem paga junto</button>
      )}
    </>
  )
}
