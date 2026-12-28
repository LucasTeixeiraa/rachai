import { useEffect, useState } from 'preact/hooks'
import { money } from '../core/format'
import { packCharges, type Charge, type ChargeLink } from '../core/link'
import { copyText } from './kit'

const site = () => `${location.origin}${location.pathname}`
/** O final fixo garante que o endereço não termine em sinal que o WhatsApp deixe fora do link. */
export const chargeUrl = async (c: ChargeLink) => `${site()}#/pix/${await packCharges(c)}/abrir`
export const eventUrl = (data: string) => `${site()}#/ver/${data}/resumo`

/** O link fica pronto antes do toque: o menu de compartilhar só abre logo depois do gesto. */
export function useReady<T>(make: () => Promise<T>, deps: unknown[]): T | null {
  const [value, setValue] = useState<T | null>(null)
  useEffect(() => {
    let live = true
    setValue(null)
    make().then((v) => live && setValue(v), () => {})
    return () => void (live = false)
  }, deps)
  return value
}

const line = (c: Charge) => `${c.from} → ${c.to}: ${money(c.cents)}`

/** Mensagem longa aparece recolhida no WhatsApp: nela o link vem antes da lista. */
const FOLDED = 700

export function chargeText({ event, charges }: ChargeLink, url: string): string {
  const list = charges.map(line).join('\n')
  const call = `Toque no link${charges.length > 1 ? ', escolha seu nome e copie o Pix' : ' para copiar o Pix'}:\n${url}`
  const text = `*${event}*\n${list}\n\n${call}`
  return text.length > FOLDED ? `*${event}*\n${call}\n\n${list}` : text
}

/** Abre o menu de compartilhar; onde ele não existe, copia a mensagem. Devolve falso se a pessoa desistiu. */
export async function sendText(text: string, notify: (s: string) => void): Promise<boolean> {
  if (navigator.share) {
    try {
      await navigator.share({ text })
      return true
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false
    }
  }
  const ok = await copyText(text)
  notify(ok ? 'Mensagem copiada. Cole na conversa.' : 'Não deu para copiar.')
  return ok
}
