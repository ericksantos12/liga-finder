import { useEffect, useRef, useState } from 'react'
import { parseCollectorLine, snapSetCode } from '../../lib/collector'
import { scryfall, type ScryfallClient } from '../../lib/scryfall'
import { cleanName } from '../ocr/cleanName'
import { recognizer, type OcrResult, type Regions } from '../ocr/recognizer'
import { recognize as recognizeCard, type Found } from '../recognition/recognize'
import type { Capture } from './capture'

type Props = {
  capture: Capture
  onRetry: () => void
  onDone: () => void
  onFound: (found: Found) => void
  recognize?: (regions: Regions, signal?: AbortSignal) => Promise<OcrResult>
  client?: ScryfallClient
}

// The footer OCR may misread letters ("FON" for FDN): show the real set code it stands for.

function collectorLabel(text: string) {
  const c = parseCollectorLine(text)
  if (!c) return 'Rodapé não reconhecido'
  const code = c.set && (snapSetCode(c.set)?.set ?? c.set)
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

/** Shows the capture while OCR reads it (F5) and the card is looked up (F6), then hands it over. */
export function CapturePreview({
  capture,
  onRetry,
  onDone,
  onFound,
  recognize = recognizer.recognizeRegions,
  client = scryfall,
}: Props) {
  const titleRef = useRef<HTMLHeadingElement>(null)
  const [ocr, setOcr] = useState<OcrResult | 'reading' | 'failed'>('reading')
  const [lookup, setLookup] = useState<'searching' | 'unrecognized' | 'offline'>('searching')
  const [attempt, setAttempt] = useState(0)
  const onFoundRef = useRef(onFound)
  useEffect(() => {
    onFoundRef.current = onFound
  }, [onFound])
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
  useEffect(() => {
    if (!read) return
    let stale = false
    void recognizeCard({ client })(read).then((r) => {
      if (stale) return
      if (r.status === 'failed') setLookup(r.reason)
      else onFoundRef.current(r)
    })
    return () => {
      stale = true
    }
  }, [read, client, attempt])
  function searchAgain() {
    setLookup('searching')
    titleRef.current?.focus() // the button pressed goes away
    setAttempt((n) => n + 1)
  }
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
            ? `Lido: ${cleanName(read.nameText) || 'nome não reconhecido'}, ${collectorLabel(read.collectorText)}${lookup === 'searching' ? '. Buscando a edição…' : ''}`
            : ''}
      </p>
      {ocr === 'failed' && (
        <p className="capture-note" role="alert">
          Não foi possível ler a carta.
        </p>
      )}
      {read && lookup === 'unrecognized' && (
        <p className="capture-note" role="alert">
          Não reconheci a carta. Capture de novo ou digite o nome.
        </p>
      )}
      {read && lookup === 'offline' && (
        <div className="picker-error" role="alert">
          <p>Sem conexão para buscar a carta.</p>
          <button type="button" className="btn-secondary" onClick={searchAgain}>
            Tentar de novo
          </button>
        </div>
      )}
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
