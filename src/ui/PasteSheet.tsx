import { useMemo, useState } from 'preact/hooks'
import { money, plural } from '../core/format'
import { parseItems, type PastedItem } from '../core/paste'
import { Sheet } from './kit'

export function PasteSheet(props: { initial: string; onAdd: (items: PastedItem[]) => void; onClose: () => void }) {
  const [text, setText] = useState(props.initial)
  const { items, skipped } = useMemo(() => parseItems(text), [text])
  return (
    <Sheet title="Colar lista de itens" onClose={props.onClose}>
      <label>Um item por linha, com o valor no fim
        <textarea rows={6} value={text} placeholder={'Pizza 45,90\nSuco 12\nCerveja 3 x 9,50'} onInput={(e) => setText(e.currentTarget.value)} />
      </label>
      {items.length > 0 && (
        <ul class="pasted" aria-label="Itens encontrados">
          {items.map((i, n) => <li key={n}><span>{i.name || 'Sem nome'}</span><b>{money(i.cents)}</b></li>)}
        </ul>
      )}
      {skipped.length > 0 && <p class="hint warn">Ficou de fora: {skipped.join('; ')}.</p>}
      <p class="hint">Todos entram como consumidores. Depois, toque em um item para mudar quem consumiu. A taxa é informada no próprio gasto.</p>
      <button type="button" class="btn primary wide" disabled={!items.length} onClick={() => props.onAdd(items)}>
        {items.length ? `Adicionar ${plural(items.length, 'item', 'itens')}, ${money(items.reduce((s, i) => s + i.cents, 0))}` : 'Adicionar'}
      </button>
    </Sheet>
  )
}
