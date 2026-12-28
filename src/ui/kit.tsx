import type { ComponentChildren } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { amount, digitsToCents } from '../core/format'
import type { Cents, Person } from '../core/types'

/** Cores das cédulas do real: cada pessoa ganha a sua. */
export const COLORS = [
  '#2b78b0', '#c4433a', '#1b7f7a', '#7a4fa3', '#b45f24',
  '#4b7f36', '#b23f7c', '#37489c', '#8a6a00', '#5d6a72',
]
export const colorOf = (p: Pick<Person, 'color'>) => COLORS[p.color % COLORS.length]!

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/)
  const first = [...(parts[0] ?? '?')]
  return (parts.length > 1 ? first[0]! + [...parts[parts.length - 1]!][0]! : first.slice(0, 2).join('')).toUpperCase()
}

export const Avatar = ({ person, small }: { person: Person; small?: boolean }) => (
  <span class={small ? 'avatar small' : 'avatar'} style={{ background: colorOf(person) }} aria-hidden="true">
    {initials(person.name)}
  </span>
)

const PATHS = {
  back: 'M15 5l-7 7 7 7',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  copy: 'M9 9h10v11H9zM15 9V4H5v11h4',
  check: 'M5 12.500l4.500 4.500L19 7.500',
  arrow: 'M4 12h15M13 6l6 6-6 6',
  share: 'M12 15V4M8 8l4-4 4 4M5 13v6h14v-6',
  edit: 'M4 20l1-4L16 5l3 3L8 19z',
  search: 'M11 5a6 6 0 1 0 0 12a6 6 0 0 0 0-12M15.500 15.500L20 20',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
}
export const Icon = ({ name }: { name: keyof typeof PATHS }) => (
  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>
)

export function MoneyInput(props: {
  value: Cents; onChange: (c: Cents) => void; label: string; id?: string; autoFocus?: boolean; onKeyDown?: (e: KeyboardEvent) => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => { if (props.autoFocus) ref.current!.focus() }, [])
  return (
    <span class="money-input">
      <span aria-hidden="true">R$</span>
      <input
        ref={ref} id={props.id} type="text" inputMode="numeric" autocomplete="off" aria-label={props.label}
        enterkeyhint="next" onKeyDown={props.onKeyDown}
        placeholder="0,00" value={props.value ? amount(props.value) : ''}
        onInput={(e) => {
          const el = e.currentTarget
          const cents = digitsToCents(el.value)
          el.value = cents ? amount(cents) : ''
          props.onChange(cents)
        }}
      />
    </span>
  )
}

export const SearchInput = (props: { label: string; value: string; onChange: (v: string) => void }) => (
  <label class="search">
    <Icon name="search" />
    <input type="search" value={props.value} placeholder={props.label} aria-label={props.label} autocomplete="off"
      enterkeyhint="search" onInput={(e) => props.onChange(e.currentTarget.value)} />
  </label>
)

export function Segmented<T extends string>(props: {
  label: string; value: T; options: [T, string][]; onChange: (v: T) => void
}) {
  return (
    <div class="segmented" role="group" aria-label={props.label}>
      {props.options.map(([v, text]) => (
        <button type="button" key={v} aria-pressed={v === props.value} onClick={() => props.onChange(v)}>{text}</button>
      ))}
    </div>
  )
}

/*
 * Um painel aberto ocupa um passo do histórico, para o botão voltar do celular
 * fechar o painel em vez de sair da tela. Um painel que abre outro reaproveita
 * o mesmo passo.
 */
let closeSheet: (() => void) | null = null
let returning = false
const onSheetStep = () => !!history.state?.sheet
const pushSheetStep = () => history.pushState({ sheet: true }, '')

addEventListener('popstate', () => {
  if (returning) {
    returning = false
    // Outro painel abriu enquanto o passo anterior era desfeito.
    if (closeSheet) pushSheetStep()
  } else if (!onSheetStep()) closeSheet?.()
})
// Página recarregada com um painel aberto: o painel não volta, o passo dele também não deve ficar.
if (onSheetStep()) history.replaceState(null, '')

function useSheetStep(onClose: () => void) {
  const latest = useRef(onClose)
  latest.current = onClose
  useLayoutEffect(() => {
    const close = () => latest.current()
    closeSheet = close
    if (!returning && !onSheetStep()) pushSheetStep()
    return () => {
      if (closeSheet === close) closeSheet = null
      setTimeout(() => {
        if (closeSheet || returning || !onSheetStep()) return
        returning = true
        history.back()
      })
    }
  }, [])
}

export function Sheet(props: { title: string; onClose: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null)
  const live = useRef(true)
  useSheetStep(props.onClose)
  useLayoutEffect(() => {
    const d = ref.current!
    const opener = document.activeElement as HTMLElement | null
    d.showModal()
    return () => {
      live.current = false
      d.close()
      opener?.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={ref} class="sheet" aria-label={props.title}
      onCancel={(e) => { e.preventDefault(); props.onClose() }}
      // O navegador pode fechar por conta própria, sem passar pelo cancelamento.
      onClose={() => { if (live.current) props.onClose() }}
      onMouseDown={(e) => { if (e.target === ref.current) props.onClose() }}
    >
      <div class="sheet-body">
        <header class="sheet-head">
          <h2>{props.title}</h2>
          <button type="button" class="icon-btn" aria-label="Fechar" onClick={props.onClose}><Icon name="close" /></button>
        </header>
        {props.children}
      </div>
    </dialog>
  )
}

/** Pede um segundo toque antes de apagar. */
export function DangerButton(props: { label: string; confirm: string; onConfirm: () => void }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), 4000)
    return () => clearTimeout(t)
  }, [armed])
  return (
    <button type="button" class={armed ? 'btn danger armed' : 'btn danger'}
      onClick={() => (armed ? props.onConfirm() : setArmed(true))}>
      <Icon name="trash" /> {armed ? props.confirm : props.label}
    </button>
  )
}

export function useNotice(): [string, (text: string) => void] {
  const [text, setText] = useState('')
  useEffect(() => {
    if (!text) return
    const t = setTimeout(() => setText(''), 3500)
    return () => clearTimeout(t)
  }, [text])
  return [text, setText]
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export function download(file: File) {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
