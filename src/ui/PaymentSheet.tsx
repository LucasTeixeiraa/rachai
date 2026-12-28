import { useState } from 'preact/hooks'
import { pixName, units } from '../core/groups'
import type { EventData, Transfer } from '../core/types'
import { MoneyInput, Sheet } from './kit'

/** Pix que não estava no plano: um adiantamento ou um acerto por fora. */
export function PaymentSheet({ ev, onSave, onClose }: { ev: EventData; onSave: (t: Transfer) => void; onClose: () => void }) {
  const [t, setT] = useState<Transfer>({ from: '', to: '', cents: 0 })
  const [error, setError] = useState('')
  const name = pixName(ev.people)
  const set = (part: Partial<Transfer>) => { setT({ ...t, ...part }); setError('') }
  const save = () => {
    if (!t.from || !t.to) return setError('Diga quem mandou e quem recebeu.')
    if (t.from === t.to) return setError('Quem mandou e quem recebeu precisam ser diferentes.')
    if (!t.cents) return setError('Informe o valor.')
    onSave(t)
  }
  const who = (label: string, key: 'from' | 'to') => (
    <label>{label}
      <select value={t[key]} onChange={(e) => set({ [key]: e.currentTarget.value })}>
        <option value="">Escolha</option>
        {units(ev.people).map((u) => <option key={u.head.id} value={u.head.id}>{name(u.head.id)}</option>)}
      </select>
    </label>
  )
  return (
    <Sheet title="Registrar pagamento" onClose={onClose}>
      <form class="payment" onSubmit={(e) => { e.preventDefault(); save() }}>
        <p class="hint">Um adiantamento ou um Pix feito por fora. O valor é descontado da divisão.</p>
        <div class="halves">{who('Quem mandou', 'from')}{who('Quem recebeu', 'to')}</div>
        <div class="field"><span class="label">Valor</span><MoneyInput label="Valor do pagamento" value={t.cents} onChange={(cents) => set({ cents })} /></div>
        <p class="error" role="alert">{error}</p>
        <button class="btn primary wide">Registrar</button>
      </form>
    </Sheet>
  )
}
