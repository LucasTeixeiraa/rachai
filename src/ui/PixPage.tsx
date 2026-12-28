import { useRef, useState } from 'preact/hooks'
import { money } from '../core/format'
import { readCharges, type Charge } from '../core/link'
import { displayKey, pixCode } from '../core/pix'
import { BrokenLink } from './BrokenLink'
import { copyText, Icon, useNotice } from './kit'
import { QrCode } from './QrCode'
import { useLink } from './useLink'

function Pay({ charge }: { charge: Charge }) {
  const { pix } = charge
  const [copied, setCopied] = useState<'code' | 'key' | null>(null)
  const [failed, setFailed] = useState(false)
  const [notice, notify] = useNotice()
  const field = useRef<HTMLTextAreaElement>(null)
  const code = pix && pixCode(pix, charge.owner, charge.cents)
  const copy = async (what: 'code' | 'key', text: string) => {
    const ok = await copyText(text)
    setCopied(ok ? what : null)
    setFailed(!ok)
    if (ok) notify(what === 'code' ? 'Código copiado.' : 'Chave copiada.')
  }
  return (
    <section class="card pay">
      <p>{charge.from} {charge.from.includes(' e ') || charge.from.includes(' + ') ? 'mandam' : 'manda'}</p>
      <strong>{money(charge.cents)}</strong>
      <p>para <b>{charge.to}</b></p>
      {pix && code ? (
        <>
          <button type="button" class="btn primary wide big" onClick={() => copy('code', code)}>
            <Icon name={copied === 'code' ? 'check' : 'copy'} /> {copied === 'code' ? 'Código copiado' : 'Copiar código Pix'}
          </button>
          {copied !== 'key' && <p class="hint">No app do banco, abra <b>Pix</b>, escolha <b>Copia e Cola</b> e cole. O valor já vai preenchido.</p>}
          {copied === 'key' && <p class="hint">No app do banco, abra <b>Pix</b>, cole a chave e digite o valor de {money(charge.cents)}.</p>}
          {failed && (
            <label class="manual">Não deu para copiar sozinho. Toque no código, selecione tudo e copie:
              <textarea ref={field} readOnly rows={4} value={code} onFocus={() => field.current!.select()} />
            </label>
          )}
          <p class="hint">Antes de confirmar, confira no banco se quem recebe é <b>{pix.holder || charge.owner}</b>.</p>
          <button type="button" class="btn wide" onClick={() => copy('key', displayKey(pix))}>
            Copiar só a chave: {displayKey(pix)}
          </button>
          <details><summary>Pagar por outro aparelho com QR code</summary><QrCode text={code} /></details>
        </>
      ) : <p class="hint warn">A chave Pix de {charge.owner} não veio no link. Peça para quem enviou.</p>}
      <p class="notice" role="status">{notice}</p>
    </section>
  )
}

/** Aberta por quem recebeu o link no WhatsApp: um botão copia o código inteiro. */
export function PixPage({ data, at }: { data: string; at?: string }) {
  const link = useLink(data, readCharges)
  if (link === 'error') return <BrokenLink />
  if (!link) return null
  const { event, charges } = link
  const chosen = charges.length === 1 ? charges[0] : charges[Number(at)]
  return (
    <div class="page pix-page">
      <header class="bar">
        {charges.length > 1 && chosen
          ? <a class="icon-btn" href={`#/pix/${data}/abrir`} aria-label="Voltar para a lista"><Icon name="back" /></a>
          : <img src="./icon.svg" alt="" width="40" height="40" />}
        <h1>{event}</h1>
      </header>
      <main>
        {chosen ? <Pay key={at} charge={chosen} /> : (
          <section class="card">
            <h2>{charges.length ? 'Toque no seu nome para pagar' : 'Não há nenhum Pix pendente.'}</h2>
            <ul class="transfers">
              {charges.map((c, i) => (
                <li key={i}>
                  <a href={`#/pix/${data}/${i}`}>
                    <span class="route"><b>{c.from}</b><small>para {c.to}</small></span>
                    <span class="owed"><strong>{money(c.cents)}</strong></span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
        <p class="made hint">Feito com <a class="link" href="#/">Rachaí</a></p>
      </main>
    </div>
  )
}
