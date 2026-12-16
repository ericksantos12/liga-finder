import { useEffect, useRef, useState } from 'react'
import { parseCollectorLine, snapSetCode } from '../../lib/collector'
import { LIGA_EDITION_IDS } from '../../lib/ligamagic/edition-ids'
import { cleanName } from '../ocr/cleanName'
import { recognizer, type OcrResult, type Regions } from '../ocr/recognizer'
import type { Capture } from './capture'

type Props = {
  capture: Capture
  onRetry: () => void
  onDone: () => void
  recognize?: (regions: Regions, signal?: AbortSignal) => Promise<OcrResult>
}

// The footer OCR misreads letters ("FON" for FDN): show the known set code it stands for.
const KNOWN_SETS = new Set(Object.keys(LIGA_EDITION_IDS))

function collectorLabel(text: string) {
  const c = parseCollectorLine(text)
  if (!c) return 'Rodapé não reconhecido'
  const code = c.set && (snapSetCode(c.set, KNOWN_SETS)?.set ?? c.set)
  const set = code ? `${code.toUpperCase()} ` : 'nº '
  return `${set}${c.number}${c.lang ? ` · ${c.lang.toUpperCase()}` : ''}`
}

/** An <img> for a Blob; the object URL lives exactly as long as the element (StrictMode-safe). */
function BlobImage({ blob, alt, className }: { blob: Blob; alt: string; className?: string }) {
  const ref = useRef<HTMLImageElement>(null)
  useEffect(() => {
    const url = URL.createObjectURL(blob)
    if (ref.current) ref.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [blob])
  return <img ref={ref} className={className} alt={alt} />
}

/** Shows what the camera cut out and what OCR read from it (F5); the card lookup is F6. */
export function CapturePreview({
  capture,
  onRetry,
  onDone,
  recognize = recognizer.recognizeRegions,
}: Props) {
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [ocr, setOcr] = useState<OcrResult | 'reading' | 'failed'>('reading')
  useEffect(() => titleRef.current?.focus(), [])
  useEffect(() => {
    const closed = new AbortController()
    recognize(capture, closed.signal).then(
      (r) => !closed.signal.aborted && setOcr(r),
      () => !closed.signal.aborted && setOcr('failed'),
    )
    return () => closed.abort()
  }, [capture, recognize])
  const read = typeof ocr === 'object' ? ocr : null
  return (
    <section className="capture-preview">
      <h2 ref={titleRef} className="capture-title" tabIndex={-1}>
        Carta capturada
      </h2>
      <BlobImage className="capture-card" blob={capture.full} alt="Carta capturada" />
      <div className="capture-regions">
        <figure>
          <BlobImage blob={capture.nameRegion} alt="Recorte do nome" />
          <figcaption>
            Nome{read && <b>{cleanName(read.nameText) || 'Nome não reconhecido'}</b>}
          </figcaption>
        </figure>
        <figure>
          <BlobImage blob={capture.collectorRegion} alt="Recorte do rodapé" />
          <figcaption>Rodapé{read && <b>{collectorLabel(read.collectorText)}</b>}</figcaption>
        </figure>
      </div>
      {/* Always mounted, so screen readers announce the change from "reading" to the result. */}
      <p className="capture-note" role="status">
        {ocr === 'reading'
          ? 'Lendo a carta…'
          : read
            ? `Lido: ${cleanName(read.nameText) || 'nome não reconhecido'}, ${collectorLabel(read.collectorText)}`
            : ''}
      </p>
      {ocr === 'failed' && (
        <p className="capture-note" role="alert">
          Não foi possível ler a carta.
        </p>
      )}
      <p className="capture-note">
        A busca automática pela carta lida chega na próxima etapa. Por enquanto, digite o nome.
      </p>
      <div className="capture-actions">
        <button type="button" className="btn-secondary" onClick={onRetry}>
          Capturar de novo
        </button>
        <button type="button" className="camera-shutter" onClick={onDone}>
          Buscar pelo nome
        </button>
      </div>
    </section>
  )
}
