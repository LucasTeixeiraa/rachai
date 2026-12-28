import { money, plural } from '../core/format'
import { calcEvent } from '../core/split'
import type { EventData } from '../core/types'
import { deleteEvent, saveEvent } from '../store'
import { Icon, Sheet } from './kit'
import { offerUndo } from './undo'

export function deleteWithUndo(ev: EventData) {
  deleteEvent(ev.id)
  offerUndo('Evento excluído.', () => saveEvent(ev))
}

export function DeleteEventSheet({ ev, onConfirm, onClose }: { ev: EventData; onConfirm: () => void; onClose: () => void }) {
  return (
    <Sheet title="Excluir evento?" onClose={onClose}>
      <p class="delete-text">
        <b>{ev.name}</b> será apagado deste aparelho
        {ev.bills.length > 0 && <>, com {plural(ev.bills.length, 'gasto', 'gastos')} no total de {money(calcEvent(ev).total)}</>}.
        Dá para desfazer só nos primeiros segundos.
      </p>
      <div class="actions">
        <button type="button" class="btn" onClick={onClose}>Cancelar</button>
        <button type="button" class="btn danger-solid" onClick={onConfirm}><Icon name="trash" /> Excluir</button>
      </div>
    </Sheet>
  )
}
