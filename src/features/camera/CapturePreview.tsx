import { useEffect, useState } from 'react'
import type { Capture } from './capture'

type Props = { capture: Capture; onRetry: () => void; onDone: () => void }

function useObjectUrl(blob: Blob) {
  const [url] = useState(() => URL.createObjectURL(blob))
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  return url
}

/** Shows what the camera cut out; recognition (F5) will read the name and collector regions. */
export function CapturePreview({ capture, onRetry, onDone }: Props) {
  const full = useObjectUrl(capture.full)
  const name = useObjectUrl(capture.nameRegion)
  const collector = useObjectUrl(capture.collectorRegion)
  return (
    <section className="capture-preview">
      <h2 className="capture-title">Carta capturada</h2>
      <img className="capture-card" src={full} alt="Carta capturada" />
      <div className="capture-regions">
        <figure>
          <img src={name} alt="Recorte do nome" />
          <figcaption>Nome</figcaption>
        </figure>
        <figure>
          <img src={collector} alt="Recorte do rodapé" />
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
