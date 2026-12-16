import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { guideRect } from './crop'
import { detectCard } from './detectCard'
import { isUsableQuad, type Point, type Quad } from './warp'

type Detect = (photo: ImageData) => Promise<Quad | null>
type Props = {
  photo: ImageData
  onConfirm: (corners: Quad) => void
  onBack: () => void
  busy?: boolean
  detect?: Detect
}

const NAMES = [
  'Canto superior esquerdo',
  'Canto superior direito',
  'Canto inferior direito',
  'Canto inferior esquerdo',
]

function guideCorners(photo: ImageData): Quad {
  const r = guideRect(photo)
  return [
    { x: r.x, y: r.y },
    { x: r.x + r.width, y: r.y },
    { x: r.x + r.width, y: r.y + r.height },
    { x: r.x, y: r.y + r.height },
  ]
}

type Search = 'searching' | 'found' | 'not-found'
const STATUS: Record<Search, string> = {
  searching: 'Procurando a carta…',
  found: 'Confira se os cantos estão na borda da carta.',
  'not-found': 'Não achei a carta. Arraste os cantos até a borda dela.',
}

/** A chosen photo has no guide: find the card's corners and let the person correct them. */
export function PhotoAdjust({
  photo,
  onConfirm,
  onBack,
  busy = false,
  detect = detectCard,
}: Props) {
  const [corners, setCorners] = useState<Quad>(() => guideCorners(photo))
  const [search, setSearch] = useState<Search>('searching')
  const touched = useRef(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const dragging = useRef<number | null>(null)
  const statusRef = useRef<HTMLParagraphElement>(null)
  // a card covers far more than 2% of a photo; less, or crossed corners, cannot be read
  const usable = isUsableQuad(corners, photo.width * photo.height * 0.02)

  useEffect(() => statusRef.current?.focus(), []) // the "Usar foto" button that had focus is gone

  useEffect(() => {
    canvasRef.current?.getContext('2d')?.putImageData(photo, 0, 0)
    let stale = false
    detect(photo).then(
      (quad) => {
        if (stale) return
        setSearch(quad ? 'found' : 'not-found')
        if (quad && !touched.current) setCorners(quad) // never undo a corner the person moved
      },
      () => !stale && setSearch('not-found'),
    )
    return () => {
      stale = true
    }
  }, [photo, detect])

  const move = (i: number, p: Point) => {
    touched.current = true
    const clamp = (v: number, max: number) => Math.min(max, Math.max(0, v))
    setCorners((c) => {
      const next = [...c] as Quad
      next[i] = { x: clamp(p.x, photo.width), y: clamp(p.y, photo.height) }
      return next
    })
  }

  const toPhoto = (e: PointerEvent): Point => {
    const box = boxRef.current!.getBoundingClientRect()
    return {
      x: ((e.clientX - box.left) / box.width) * photo.width,
      y: ((e.clientY - box.top) / box.height) * photo.height,
    }
  }

  const onKey = (i: number) => (e: KeyboardEvent) => {
    const step = (e.shiftKey ? 0.02 : 0.005) * photo.width
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (!d) return
    e.preventDefault()
    move(i, { x: corners[i]!.x + d[0]! * step, y: corners[i]!.y + d[1]! * step })
  }

  const pct = (p: Point) => ({
    left: `${(p.x / photo.width) * 100}%`,
    top: `${(p.y / photo.height) * 100}%`,
  })

  return (
    <>
      <div className="camera-stage adjust-stage">
        <p ref={statusRef} className="camera-hint" role="status" tabIndex={-1}>
          {usable
            ? STATUS[search]
            : 'Os cantos se cruzaram. Arraste cada um para o seu canto da carta.'}
        </p>
        <div
          ref={boxRef}
          className="adjust-photo"
          style={{ '--ratio': photo.width / photo.height } as CSSProperties}
        >
          <canvas
            ref={canvasRef}
            width={photo.width}
            height={photo.height}
            role="img"
            aria-label="Foto escolhida"
          />
          <svg
            viewBox={`0 0 ${photo.width} ${photo.height}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <polygon points={corners.map((p) => `${p.x},${p.y}`).join(' ')} />
          </svg>
          {corners.map((p, i) => (
            <button
              key={NAMES[i]}
              type="button"
              className="adjust-handle"
              style={pct(p)}
              aria-label={`${NAMES[i]}. Use as setas para mover.`}
              onKeyDown={onKey(i)}
              onPointerDown={(e) => {
                dragging.current = i
                e.currentTarget.setPointerCapture?.(e.pointerId)
              }}
              onPointerMove={(e) => dragging.current === i && move(i, toPhoto(e))}
              onPointerUp={() => (dragging.current = null)}
              onPointerCancel={() => (dragging.current = null)}
            />
          ))}
        </div>
      </div>
      <div className="camera-bar">
        <button type="button" className="btn-secondary" onClick={onBack} disabled={busy}>
          Voltar
        </button>
        <button
          type="button"
          className="camera-shutter"
          onClick={() => onConfirm(corners)}
          disabled={busy || !usable}
        >
          Ler carta
        </button>
      </div>
    </>
  )
}
