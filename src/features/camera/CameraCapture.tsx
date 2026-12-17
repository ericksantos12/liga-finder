import { useEffect, useRef, useState } from 'react'
import { cropToBlobs, type Capture } from './capture'
import { guideRect, viewToFrame } from './crop'
import { mainBackCamera } from './mainCamera'
import { PhotoAdjust } from './PhotoAdjust'
import { warpCard, type Quad } from './warp'
import './CameraCapture.css'

type Status = 'requesting' | 'active' | 'denied' | 'unsupported' | 'error' | 'bad-image'

const CONSTRAINTS: MediaStreamConstraints = {
  video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
  audio: false,
}

/**
 * The back camera, switched to the main lens when the browser opened another one (often the 0.5×
 * ultra-wide: blurry up close, bent edges). Device names are only listed once access is granted,
 * so the first stream comes first. Many phones cannot run two back cameras at once: the first one
 * stops before the main one opens, and comes back if the main one fails.
 */
async function openBackCamera(): Promise<MediaStream> {
  const media = navigator.mediaDevices
  const first = await media.getUserMedia(CONSTRAINTS)
  const main = await media
    .enumerateDevices?.()
    .then(mainBackCamera)
    .catch(() => null)
  if (!main || main === first.getVideoTracks()[0]?.getSettings?.().deviceId) return first
  first.getTracks().forEach((t) => t.stop())
  const video = { ...(CONSTRAINTS.video as MediaTrackConstraints), deviceId: { exact: main } }
  return media.getUserMedia({ video, audio: false }).catch(() => media.getUserMedia(CONSTRAINTS))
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

const PHOTO_MAX = 2000 // px on the longest side: plenty for OCR, a quarter of a 12 MP photo's memory
const CARD_WIDTH = 1000 // px of the flattened card the regions are cut from

function canvasFor(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return { canvas, ctx: canvas.getContext('2d', { willReadFrequently: true })! }
}

export function CameraCapture({ onCapture, onCancel }: Props) {
  const [status, setStatus] = useState<Status>(hasCamera() ? 'requesting' : 'unsupported')
  const [attempt, setAttempt] = useState(0)
  const [torch, setTorch] = useState<boolean | null>(null) // null: not supported
  const [busy, setBusy] = useState(false)
  const [photo, setPhoto] = useState<ImageData | null>(null)
  const sectionRef = useRef<HTMLElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const trackRef = useRef<MediaStreamTrack | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => sectionRef.current?.focus(), [])

  const photoOpen = photo !== null

  // The camera is off while a photo is being adjusted (battery, camera light) and back on after.
  useEffect(() => {
    if (!hasCamera() || photoOpen) return
    let stream: MediaStream | null = null
    let closed = false
    openBackCamera().then(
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
  }, [attempt, photoOpen])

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
      const scale = Math.min(1, PHOTO_MAX / Math.max(image.width, image.height))
      const w = Math.round(image.width * scale)
      const h = Math.round(image.height * scale)
      const { ctx } = canvasFor(w, h)
      ctx.drawImage(image, 0, 0, w, h)
      setPhoto(ctx.getImageData(0, 0, w, h)) // a photo has no guide: PhotoAdjust finds the card
    } catch {
      setStatus('bad-image')
    } finally {
      image?.close()
      setBusy(false)
    }
  }

  // The card flattened from its four corners, so tilt and perspective no longer reach the OCR.
  async function readAdjusted(corners: Quad) {
    if (!photo) return
    setBusy(true)
    try {
      const { image, card } = warpCard(photo, corners, { width: CARD_WIDTH, margin: 0.08 })
      const { canvas, ctx } = canvasFor(image.width, image.height)
      const pixels = ctx.createImageData(image.width, image.height)
      pixels.data.set(image.data)
      ctx.putImageData(pixels, 0, 0)
      onCapture(await cropToBlobs(canvas, image, card))
    } catch {
      setPhoto(null)
      setStatus('bad-image')
    } finally {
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
      {photo ? (
        <PhotoAdjust
          photo={photo}
          busy={busy}
          onConfirm={readAdjusted}
          onBack={() => {
            setPhoto(null)
            // the video element is new: wait for the stream again before offering "Capturar"
            if (hasCamera()) setStatus('requesting')
          }}
        />
      ) : (
        <>
          <div className="camera-stage">
            <video
              ref={videoRef}
              className="camera-video"
              autoPlay
              playsInline
              muted
              hidden={!live}
            />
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
              <p role={status === 'requesting' ? 'status' : 'alert'}>
                {live ? '' : MESSAGES[status]}
              </p>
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
              <button
                type="button"
                className="btn-secondary"
                onClick={() => fileRef.current?.click()}
              >
                Usar foto
              </button>
            )}
          </div>
        </>
      )}

      <input
        ref={fileRef}
        className="visually-hidden"
        type="file"
        // no `capture`: it would open the camera directly; without it the phone offers its camera
        // and the gallery, so a photo taken earlier can be used too
        accept="image/*"
        aria-label="Foto da carta"
        tabIndex={-1}
        onChange={(e) => readPhoto(e.currentTarget)}
      />
    </section>
  )
}
