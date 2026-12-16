import { useEffect, useRef, useState } from 'react'
import { cropToBlobs, type Capture } from './capture'
import { guideRect, viewToFrame } from './crop'
import './CameraCapture.css'

type Status = 'requesting' | 'active' | 'denied' | 'unsupported' | 'error' | 'bad-image'

const CONSTRAINTS: MediaStreamConstraints = {
  video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
  audio: false,
}

const hasCamera = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

const MESSAGES: Record<Exclude<Status, 'active'>, string> = {
  requesting: 'Pedindo acesso à câmera…',
  denied: 'Sem acesso à câmera. Libere nas configurações do navegador ou use uma foto da carta.',
  unsupported: 'Este navegador não abre a câmera aqui. Use uma foto da carta.',
  error: 'Não foi possível abrir a câmera.',
  'bad-image': 'Não foi possível usar essa imagem. Tente de novo ou use outra foto.',
}

type Props = { onCapture: (capture: Capture) => void; onCancel: () => void }

export function CameraCapture({ onCapture, onCancel }: Props) {
  const [status, setStatus] = useState<Status>(hasCamera() ? 'requesting' : 'unsupported')
  const [attempt, setAttempt] = useState(0)
  const [torch, setTorch] = useState<boolean | null>(null) // null: not supported
  const [busy, setBusy] = useState(false)
  const sectionRef = useRef<HTMLElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const trackRef = useRef<MediaStreamTrack | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => sectionRef.current?.focus(), [])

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
        // iOS ends the track when the tab goes to the background; offer a retry instead of a frozen frame.
        track?.addEventListener?.('ended', () => setStatus('error'))
        const caps = (track?.getCapabilities?.() ?? {}) as { torch?: boolean }
        setTorch(caps.torch ? false : null)
        if (videoRef.current) videoRef.current.srcObject = s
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

  // Play once visible: WebKit refuses to start inline video while it is hidden.
  useEffect(() => {
    // Older WebKit returns undefined instead of a promise.
    if (status === 'active') Promise.resolve(videoRef.current?.play()).catch(() => {})
  }, [status])

  function retry() {
    if (!hasCamera()) return setStatus('unsupported')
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
      setStatus('bad-image')
    } finally {
      setBusy(false)
    }
  }

  async function readPhoto(input: HTMLInputElement) {
    const file = input.files?.[0]
    input.value = '' // picking the same file again must fire change
    if (!file) return
    setBusy(true)
    let image: ImageBitmap | null = null
    try {
      image = await createImageBitmap(file, { imageOrientation: 'from-image' })
      const frame = { width: image.width, height: image.height }
      // shortcut: a photo has no on-screen guide, so the centred guide is assumed; F5 may detect the card.
      onCapture(await cropToBlobs(image, frame, guideRect(frame)))
    } catch {
      setStatus('bad-image')
    } finally {
      image?.close()
      setBusy(false)
    }
  }

  const live = status === 'active'

  return (
    <section
      ref={sectionRef}
      className="camera"
      aria-label="Escanear carta"
      aria-busy={busy}
      tabIndex={-1}
    >
      <div className="camera-stage">
        <video ref={videoRef} className="camera-video" autoPlay playsInline muted hidden={!live} />
        {live && (
          <>
            <div className="camera-guide" data-testid="card-guide" aria-hidden="true" />
            <p className="camera-hint">Enquadre a carta inteira na moldura</p>
            {torch !== null && (
              <button
                type="button"
                className="btn-secondary camera-torch"
                aria-pressed={torch}
                onClick={toggleTorch}
              >
                Lanterna
              </button>
            )}
          </>
        )}
        <div className="camera-message" hidden={live}>
          <p role={status === 'requesting' ? 'status' : 'alert'}>{live ? '' : MESSAGES[status]}</p>
          {(status === 'error' || (status === 'bad-image' && hasCamera())) && (
            <button type="button" className="btn-secondary" onClick={retry}>
              Tentar de novo
            </button>
          )}
        </div>
      </div>

      <div className="camera-bar">
        <button type="button" className="btn-secondary" onClick={onCancel}>
          Voltar
        </button>
        {live && (
          <button type="button" className="camera-shutter" onClick={capture} disabled={busy}>
            Capturar
          </button>
        )}
        {status !== 'requesting' && (
          <button type="button" className="btn-secondary" onClick={() => fileRef.current?.click()}>
            Usar foto
          </button>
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
        onChange={(e) => readPhoto(e.currentTarget)}
      />
    </section>
  )
}
