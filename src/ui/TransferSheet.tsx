import { useMemo } from 'preact/hooks'
import { encode } from 'uqr'
import { money } from '../core/format'
import { displayKey, isValidKey, pixCode } from '../core/pix'
import type { Person, Transfer } from '../core/types'
import { Avatar, copyText, Icon, Sheet, useNotice } from './kit'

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
  transfer: Transfer; from: Person; to: Person; onDone: () => void; onAddPix: () => void; onClose: () => void
}) {
  const { transfer, from, to } = props
  const [notice, notify] = useNotice()
  const pix = to.pix && isValidKey(to.pix) ? to.pix : null
  const code = pix && pixCode(pix, to.name, transfer.cents)
  const copy = async (text: string, ok: string) => notify((await copyText(text)) ? ok : 'Não deu para copiar.')

  return (
    <Sheet title={`${from.name} paga ${to.name}`} onClose={props.onClose}>
      <div class="transfer-hero">
        <Avatar person={from} /><Icon name="arrow" /><Avatar person={to} />
        <strong>{money(transfer.cents)}</strong>
      </div>
      {code && pix ? (
        <>
          <QrCode text={code} />
          <p class="center">Chave: {displayKey(pix)}</p>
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
      <button type="button" class="btn wide" onClick={props.onDone}><Icon name="check" /> Marcar como pago</button>
      <p class="notice" role="status">{notice}</p>
    </Sheet>
  )
}
