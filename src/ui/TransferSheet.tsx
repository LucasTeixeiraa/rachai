import { useState } from 'preact/hooks'
import { money } from '../core/format'
import type { ChargeLink } from '../core/link'
import { displayKey, isValidKey, pixCode } from '../core/pix'
import type { Person, Transfer } from '../core/types'
import { Avatar, copyText, Icon, MoneyInput, Sheet, useNotice } from './kit'
import { QrCode } from './QrCode'
import { chargeText, chargeUrl, sendText, useReady } from './send'

export function TransferSheet(props: {
  transfer: Transfer; from: Person; to: Person; fromName: string; toName: string
  event: string
  /** Ausentes quando o evento foi aberto por link, só para ver. */
  onPaid?: (cents: number) => void; onAddPix?: () => void; onClose: () => void
}) {
  const { transfer, from, to } = props
  const [notice, notify] = useNotice()
  const [part, setPart] = useState<number | null>(null)
  const pix = to.pix && isValidKey(to.pix) ? to.pix : null
  const code = pix && pixCode(pix, to.name, transfer.cents)
  const link: ChargeLink = { event: props.event, charges: [{ from: props.fromName, to: props.toName, cents: transfer.cents, owner: to.name, pix: pix ?? undefined }] }
  const message = useReady(async () => chargeText(link, await chargeUrl(link)), [transfer, to.pix])
  const copy = async (text: string, ok: string) => notify((await copyText(text)) ? ok : 'Não deu para copiar.')

  return (
    <Sheet title={`${props.fromName} ${props.fromName === from.name ? 'paga' : 'pagam'} ${props.toName}`} onClose={props.onClose}>
      <div class="transfer-hero">
        <Avatar person={from} /><Icon name="arrow" /><Avatar person={to} />
        <strong>{money(transfer.cents)}</strong>
      </div>
      {code && pix ? (
        <>
          <QrCode text={code} />
          <p class="center">Chave{props.toName !== to.name && ` de ${to.name}`}: {displayKey(pix)}</p>
          <div class="actions">
            <button type="button" class="btn primary" onClick={() => copy(code, 'Código copiado.')}>Copiar Pix copia e cola</button>
            <button type="button" class="btn" onClick={() => copy(displayKey(pix), 'Chave copiada.')}>Copiar só a chave</button>
            <button type="button" class="btn" disabled={!message} onClick={() => sendText(message!, notify)}><Icon name="share" /> Cobrar com link</button>
            <button type="button" class="btn" onClick={() => sendText(code, notify)}>Enviar só o código</button>
          </div>
          <p class="hint">No link, {props.fromName} {props.fromName === from.name ? 'copia' : 'copiam'} o Pix com um toque.</p>
        </>
      ) : (
        <div class="empty">
          {props.onAddPix ? (
            <>
              <p>Cadastre a chave Pix de {to.name} para gerar o QR e o copia e cola com o valor certo.</p>
              <button type="button" class="btn" onClick={props.onAddPix}>Cadastrar chave</button>
            </>
          ) : <p>A chave Pix de {to.name} não veio no link. Peça para quem enviou.</p>}
        </div>
      )}
      {!props.onPaid ? null : part === null ? (
        <div class="actions">
          <button type="button" class="btn" onClick={() => props.onPaid!(transfer.cents)}><Icon name="check" /> Marcar como pago</button>
          <button type="button" class="btn" onClick={() => setPart(0)}>Pagou só uma parte</button>
        </div>
      ) : (
        <form class="part" onSubmit={(e) => { e.preventDefault(); if (part) props.onPaid!(part) }}>
          <span class="label">Quanto já foi pago</span>
          <div class="add-row">
            <MoneyInput label="Quanto já foi pago" value={part} onChange={setPart} autoFocus />
            <button class="btn primary" disabled={!part}>Registrar</button>
          </div>
          {part > 0 && (
            <p class="hint">{part < transfer.cents ? `Ficam faltando ${money(transfer.cents - part)}.`
              : part === transfer.cents ? 'É o valor todo: o Pix fica quitado.'
              : `São ${money(part - transfer.cents)} a mais. A diferença volta para ${props.fromName} na divisão.`}</p>
          )}
        </form>
      )}
      <p class="notice" role="status">{notice}</p>
    </Sheet>
  )
}
