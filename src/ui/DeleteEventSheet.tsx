import { money, plural } from '../core/format'
import { calcEvent } from '../core/split'
import type { EventData } from '../core/types'
import { Icon, Sheet } from './kit'

export function DeleteEventSheet({ ev, onConfirm, onClose }: { ev: EventData; onConfirm: () => void; onClose: () => void }) {
  return (
    <Sheet title="Excluir evento?" onClose={onClose}>
      <p class="delete-text">
        <b>{ev.name}</b> será apagado deste aparelho
        {ev.bills.length > 0 && <>, com {plural(ev.bills.length, 'gasto', 'gastos')} no total de {money(calcEvent(ev).total)}</>}.
        Não dá para desfazer.
      </p>
      <div class="actions">
        <button type="button" class="btn" onClick={onClose}>Cancelar</button>
        <button type="button" class="btn danger-solid" onClick={onConfirm}><Icon name="trash" /> Excluir</button>
      </div>
    </Sheet>
  )
}
