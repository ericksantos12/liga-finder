import { useEffect, useRef } from 'react'
import type { Capture } from './capture'

type Props = { capture: Capture; onRetry: () => void; onDone: () => void }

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

/** Shows what the camera cut out; recognition (F5) will read the name and collector regions. */
export function CapturePreview({ capture, onRetry, onDone }: Props) {
  const titleRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => titleRef.current?.focus(), [])
  return (
    <section className="capture-preview">
      <h2 ref={titleRef} className="capture-title" tabIndex={-1}>
        Carta capturada
      </h2>
      <BlobImage className="capture-card" blob={capture.full} alt="Carta capturada" />
      <div className="capture-regions">
        <figure>
          <BlobImage blob={capture.nameRegion} alt="Recorte do nome" />
          <figcaption>Nome</figcaption>
        </figure>
        <figure>
          <BlobImage blob={capture.collectorRegion} alt="Recorte do rodapé" />
          <figcaption>Rodapé</figcaption>
        </figure>
      </div>
      <p className="capture-note">
        O reconhecimento automático ainda não está pronto. Digite o nome da carta para buscar.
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
