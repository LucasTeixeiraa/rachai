import { useMemo, useState } from 'preact/hooks'
import { encode } from 'uqr'
import { money } from '../core/format'
import { displayKey, isValidKey, pixCode } from '../core/pix'
import type { Person, Transfer } from '../core/types'
import { Avatar, copyText, Icon, MoneyInput, Sheet, useNotice } from './kit'

function QrCode({ text }: { text: string }) {
  const { data, size } = useMemo(() => encode(text, { ecc: 'M', border: 3 }), [text])
  const d = data.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ''))).join('')
  return (
    <svg class="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="QR code Pix" shape-rendering="crispEdges">
      <rect width={size} height={size} fill="#fff" /><path d={d} fill="#000" />
    </svg>
  )
}

export function TransferSheet(props: {
  transfer: Transfer; from: Person; to: Person; fromName: string; toName: string
  onPaid: (cents: number) => void; onAddPix: () => void; onClose: () => void
}) {
  const { transfer, from, to } = props
  const [notice, notify] = useNotice()
  const [part, setPart] = useState<number | null>(null)
  const pix = to.pix && isValidKey(to.pix) ? to.pix : null
  const code = pix && pixCode(pix, to.name, transfer.cents)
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
          </div>
        </>
      ) : (
        <div class="empty">
          <p>Cadastre a chave Pix de {to.name} para gerar o QR e o copia e cola com o valor certo.</p>
          <button type="button" class="btn" onClick={props.onAddPix}>Cadastrar chave</button>
        </div>
      )}
      {part === null ? (
        <div class="actions">
          <button type="button" class="btn" onClick={() => props.onPaid(transfer.cents)}><Icon name="check" /> Marcar como pago</button>
          <button type="button" class="btn" onClick={() => setPart(0)}>Pagou só uma parte</button>
        </div>
      ) : (
        <form class="part" onSubmit={(e) => { e.preventDefault(); if (part) props.onPaid(part) }}>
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
