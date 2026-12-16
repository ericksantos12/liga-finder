import { useEffect, useRef, useState } from 'react'
import { cropToBlobs, type Capture } from './capture'
import { guideRect, viewToFrame } from './crop'
import './CameraCapture.css'

type Status = 'requesting' | 'active' | 'denied' | 'unsupported' | 'error'

const CONSTRAINTS: MediaStreamConstraints = {
  video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
  audio: false,
}

const hasCamera = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

type Props = { onCapture: (capture: Capture) => void; onCancel: () => void }

export function CameraCapture({ onCapture, onCancel }: Props) {
  const [status, setStatus] = useState<Status>(hasCamera() ? 'requesting' : 'unsupported')
  const [attempt, setAttempt] = useState(0)
  const [torch, setTorch] = useState<boolean | null>(null) // null: not supported
  const [busy, setBusy] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const trackRef = useRef<MediaStreamTrack | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!hasCamera()) return
    let stream: MediaStream | null = null
    let closed = false
    navigator.mediaDevices.getUserMedia(CONSTRAINTS).then(
      (s) => {
        stream = s
        if (closed) return s.getTracks().forEach((t) => t.stop())
        const [track] = s.getVideoTracks()
        trackRef.current = track ?? null
        const caps = (track?.getCapabilities?.() ?? {}) as { torch?: boolean }
        setTorch(caps.torch ? false : null)
        const video = videoRef.current
        if (video) {
          video.srcObject = s
          video.play().catch(() => {})
        }
        setStatus('active')
      },
      (e: unknown) => {
        if (closed) return
        const name = e instanceof DOMException ? e.name : ''
        setStatus(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'error')
      },
    )
    return () => {
      closed = true
      stream?.getTracks().forEach((t) => t.stop())
      trackRef.current = null
    }
  }, [attempt])

  function retry() {
    setStatus('requesting')
    setAttempt((n) => n + 1)
  }

  async function toggleTorch() {
    const next = !torch
    await trackRef.current
      ?.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] })
      .then(() => setTorch(next))
      .catch(() => setTorch(null))
  }

  async function capture() {
    const video = videoRef.current
    if (!video || !video.videoWidth) return
    setBusy(true)
    const view = video.getBoundingClientRect()
    const frame = { width: video.videoWidth, height: video.videoHeight }
    const card = viewToFrame(guideRect(view), view, frame)
    try {
      onCapture(await cropToBlobs(video, frame, card))
    } catch {
      setStatus('error')
    } finally {
      setBusy(false)
    }
  }

  async function readPhoto(file: File | undefined) {
    if (!file) return
    setBusy(true)
    try {
      const image = await createImageBitmap(file)
      const frame = { width: image.width, height: image.height }
      onCapture(await cropToBlobs(image, frame, guideRect(frame)))
      image.close()
    } catch {
      setStatus('error')
    } finally {
      setBusy(false)
    }
  }

  const photoButton = (
    <button type="button" className="btn-secondary" onClick={() => fileRef.current?.click()}>
      Escolher foto
    </button>
  )

  return (
    <section className="camera" aria-label="Escanear carta" aria-busy={busy}>
      <div className="camera-stage">
        <video
          ref={videoRef}
          className="camera-video"
          playsInline
          muted
          hidden={status !== 'active'}
        />
        {status === 'active' ? (
          <>
            <div className="camera-guide" data-testid="card-guide" aria-hidden="true" />
            <p className="camera-hint">Enquadre a carta inteira na moldura</p>
          </>
        ) : (
          <div className="camera-message">
            {status === 'requesting' && <p role="status">Pedindo acesso à câmera…</p>}
            {status === 'denied' && (
              <p role="alert">
                Sem acesso à câmera. Libere nas configurações do navegador ou use uma foto da carta.
              </p>
            )}
            {status === 'unsupported' && (
              <p role="alert">Este navegador não abre a câmera aqui. Use uma foto da carta.</p>
            )}
            {status === 'error' && (
              <>
                <p role="alert">Não foi possível abrir a câmera.</p>
                <button type="button" className="btn-secondary" onClick={retry}>
                  Tentar de novo
                </button>
              </>
            )}
            {status !== 'requesting' && photoButton}
          </div>
        )}
      </div>

      <div className="camera-bar">
        <button type="button" className="btn-secondary" onClick={onCancel}>
          Voltar
        </button>
        {status === 'active' && (
          <>
            <button type="button" className="camera-shutter" onClick={capture} disabled={busy}>
              Capturar
            </button>
            {torch === null ? (
              photoButton
            ) : (
              <button
                type="button"
                className="btn-secondary"
                aria-pressed={torch}
                onClick={toggleTorch}
              >
                Lanterna
              </button>
            )}
          </>
        )}
      </div>

      <input
        ref={fileRef}
        className="visually-hidden"
        type="file"
        accept="image/*"
        capture="environment"
        aria-label="Foto da carta"
        tabIndex={-1}
        onChange={(e) => readPhoto(e.target.files?.[0])}
      />
    </section>
  )
}
