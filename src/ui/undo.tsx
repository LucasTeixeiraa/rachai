import { useEffect, useState } from 'preact/hooks'

interface Offer { text: string; undo: () => void }

const SECONDS = 10
let offer: Offer | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let refresh = () => {}

function show(next: Offer | null) {
  clearTimeout(timer)
  offer = next
  if (next) timer = setTimeout(() => show(null), SECONDS * 1000)
  refresh()
}

/** Mostra "Desfazer" por alguns segundos. Devolve uma função que retira a oferta. */
export function offerUndo(text: string, undo: () => void): () => void {
  const mine = { text, undo }
  show(mine)
  return () => { if (offer === mine) show(null) }
}

export function UndoToast() {
  const [, force] = useState(0)
  useEffect(() => {
    refresh = () => force((n) => n + 1)
    return () => void (refresh = () => {})
  }, [])
  return (
    <div class="toast-area" role="status">
      {offer && (
        <div class="toast">
          <span>{offer.text}</span>
          <button type="button" class="link" onClick={() => { const { undo } = offer!; show(null); undo() }}>Desfazer</button>
        </div>
      )}
    </div>
  )
}
