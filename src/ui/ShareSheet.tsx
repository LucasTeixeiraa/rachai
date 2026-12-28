import { useEffect, useMemo, useState } from 'preact/hooks'
import { money, plural } from '../core/format'
import { pixName } from '../core/groups'
import { isValidKey, pixCode } from '../core/pix'
import type { Settlement } from '../core/settle'
import type { EventCalc } from '../core/split'
import type { EventData } from '../core/types'
import { renderImages, type ImageKind } from '../share/image'
import { copyText, download, Icon, Segmented, Sheet, useNotice } from './kit'

export function ShareSheet(props: { ev: EventData; calc: EventCalc; settlement: Settlement; onSent: () => void; onClose: () => void }) {
  const { ev, calc, settlement } = props
  const [kind, setKind] = useState<ImageKind>('summary')
  const [pix, setPix] = useState<'no' | 'yes'>('no')
  const [files, setFiles] = useState<File[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [notice, notify] = useNotice()

  // As imagens ficam prontas antes do toque: o navegador só abre o menu de
  // compartilhar se a chamada vier logo depois do gesto da pessoa.
  useEffect(() => {
    let live = true
    setFiles(null)
    setFailed(false)
    renderImages({ ev, calc, settlement, kind, withPix: pix === 'yes' }).then(
      (f) => live && setFiles(f),
      () => live && setFailed(true),
    )
    return () => void (live = false)
  }, [ev.name, ev.date, ev.people, calc, settlement, kind, pix])

  const urls = useMemo(() => files?.map((f) => URL.createObjectURL(f)) ?? [], [files])
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls])

  const canShare = !!files && !!navigator.canShare?.({ files })
  const person = (id: string) => ev.people.find((p) => p.id === id)!
  const name = pixName(ev.people)
  const missing = [...new Set(settlement.pending.map((t) => t.to))].map(person)
    .filter((p) => !p.pix || !isValidKey(p.pix))
  const codes = settlement.pending.flatMap((t) => {
    const to = person(t.to)
    return to.pix && isValidKey(to.pix)
      ? [`*${name(t.from)}* ${name(t.from) === person(t.from).name ? 'manda' : 'mandam'} ${money(t.cents)} para *${name(t.to)}*\n${pixCode(to.pix, to.name, t.cents)}`]
      : []
  })

  const share = async () => {
    if (!files) return
    try {
      await navigator.share({ files })
      props.onSent()
    } catch (e) {
      if ((e as Error).name !== 'AbortError') notify('Não deu para abrir o compartilhamento. Baixe a imagem.')
    }
  }
  const copyImage = async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': files![0]! })])
      props.onSent()
      notify('Imagem copiada. Cole na conversa do WhatsApp.')
    } catch {
      notify('Não deu para copiar. Baixe a imagem.')
    }
  }

  return (
    <Sheet title="Compartilhar" onClose={props.onClose}>
      <div class="field">
        <span class="label">O que enviar</span>
        <Segmented label="O que enviar" value={kind} onChange={setKind}
          options={[['summary', 'Resumo'], ['detail', 'Detalhado']]} />
        <p class="hint">{kind === 'summary'
          ? 'Quem manda para quem e o total de cada um.'
          : 'O resumo e todas as contas, item por item, para todo mundo conferir.'}</p>
      </div>
      <div class="field">
        <span class="label">Pix</span>
        <Segmented label="Pix" value={pix} onChange={setPix}
          options={[['no', 'Só nomes e valores'], ['yes', 'Com chave Pix']]} />
        {pix === 'yes' && missing.length > 0 && (
          <p class="hint warn">Sem chave válida: {missing.map((p) => p.name).join(', ')}. Cadastre em Pessoas.</p>
        )}
      </div>

      <div class="preview" aria-busy={!files && !failed} role="group" aria-label="Prévia" tabIndex={urls.length > 1 ? 0 : undefined}>
        {failed ? <p>Não deu para gerar a imagem. Feche e tente de novo.</p>
          : files ? urls.map((u, i) => <img key={u} src={u} alt={`Imagem ${i + 1} de ${urls.length}`} />)
          : <p>Gerando imagem…</p>}
      </div>
      {files && files.length > 1 && <p class="hint">{plural(files.length, 'imagem', 'imagens')}, para o texto continuar legível no WhatsApp.</p>}

      <div class="actions">
        {canShare && <button type="button" class="btn primary" onClick={share}><Icon name="share" /> Enviar imagem</button>}
        {files?.length === 1 && <button type="button" class={canShare ? 'btn' : 'btn primary'} onClick={copyImage}>Copiar imagem</button>}
        <button type="button" class="btn" disabled={!files} onClick={() => { files?.forEach(download); props.onSent() }}>Baixar</button>
        {pix === 'yes' && codes.length > 0 && (
          <button type="button" class="btn" onClick={async () =>
            notify((await copyText(codes.join('\n\n'))) ? 'Códigos copiados. Cole na conversa.' : 'Não deu para copiar.')}>
            Copiar códigos Pix
          </button>
        )}
      </div>
      <p class="notice" role="status">{notice}</p>
    </Sheet>
  )
}
