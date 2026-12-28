import { money } from '../core/format'
import { packEvent, pendingCharges } from '../core/link'
import { pixCode } from '../core/pix'
import type { Settlement } from '../core/settle'
import type { EventData } from '../core/types'
import { copyText, Icon, Segmented } from './kit'
import { chargeText, chargeUrl, eventUrl, sendText, useReady } from './send'
import { useState } from 'preact/hooks'

interface Props { ev: EventData; settlement: Settlement; onSent: () => void; notify: (s: string) => void }

function Send({ text, notify, onSent }: { text: string | null; notify: (s: string) => void; onSent: () => void }) {
  return (
    <div class="actions">
      <button type="button" class="btn primary" disabled={!text} onClick={async () => { if (await sendText(text!, notify)) onSent() }}>
        <Icon name="share" /> Enviar link
      </button>
      <button type="button" class="btn" disabled={!text} onClick={async () => {
        const ok = await copyText(text!)
        notify(ok ? 'Mensagem copiada. Cole na conversa.' : 'Não deu para copiar.')
        if (ok) onSent()
      }}>Copiar mensagem</button>
    </div>
  )
}

/** Um link para o grupo: cada um acha seu nome e copia o Pix com um toque. */
export function SharePix({ ev, settlement, onSent, notify }: Props) {
  const link = pendingCharges(ev, settlement)
  const text = useReady(async () => chargeText(link, await chargeUrl(link)), [ev.name, ev.people, settlement])
  const [codes, setCodes] = useState(false)
  const ready = link.charges.filter((c) => c.pix)
  const missing = [...new Set(link.charges.filter((c) => !c.pix).map((c) => c.owner))]
  if (!link.charges.length) return <p class="hint">Não há nenhum Pix pendente.</p>
  return (
    <>
      <p class="hint">Quem receber toca no link, escolhe o próprio nome e copia o Pix com um botão. Não precisa selecionar texto nem ter o app.</p>
      {missing.length > 0 && <p class="hint warn">Sem chave válida: {missing.join(', ')}. Cadastre em Pessoas antes de enviar.</p>}
      {ready.length > 0 && (
        <>
          <pre class="message" tabIndex={0} aria-label="Mensagem que será enviada">{text?.replace(/(#\/pix\/).*/, '$1…')}</pre>
          <Send text={text} notify={notify} onSent={onSent} />
          {codes ? (
            <div class="codes">
              <p class="hint">Cada código vai sozinho em uma mensagem. No WhatsApp, segure a mensagem e toque em Copiar.</p>
              {ready.map((c, i) => (
                <button type="button" class="btn wide" key={i} onClick={() => sendText(pixCode(c.pix!, c.owner, c.cents), notify)}>
                  {c.from} para {c.to}: {money(c.cents)}
                </button>
              ))}
            </div>
          ) : <button type="button" class="link" onClick={() => setCodes(true)}>Prefiro enviar o código sem link</button>}
        </>
      )}
    </>
  )
}

/** Acima disto, a mensagem fica grande demais para confiar que o link chegue inteiro. */
const LONGEST = 8000

export function ShareEvent({ ev, onSent, notify }: Props) {
  const [pix, setPix] = useState<'no' | 'yes'>('no')
  const url = useReady(async () => eventUrl(await packEvent(ev, pix === 'yes')), [ev.name, ev.date, ev.people, ev.bills, ev.done, ev.mode, ev.hubId, pix])
  const long = !!url && url.length > LONGEST
  return (
    <>
      <p class="hint">Abre o evento inteiro em outro aparelho, para conferir ou continuar lançando. É uma cópia deste momento: mudanças depois não aparecem para os outros.</p>
      <div class="field first">
        <span class="label">Pix</span>
        <Segmented label="Pix no link" value={pix} onChange={setPix} options={[['no', 'Sem chaves Pix'], ['yes', 'Com chaves Pix']]} />
      </div>
      <p class="hint warn">Quem tiver o link vê todos os gastos{pix === 'yes' && ' e as chaves Pix'}. Envie só para quem é do grupo.</p>
      {long ? <p class="hint">Este evento é grande demais para um link. Use "Salvar backup" na tela inicial e envie o arquivo.</p>
        : <Send text={url && `*${ev.name}*\nVeja todos os gastos e a divisão:\n${url}`} notify={notify} onSent={onSent} />}
    </>
  )
}
