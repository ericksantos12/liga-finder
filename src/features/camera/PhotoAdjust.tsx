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

// Keeps the drag when the finger leaves the element; a pointer already gone (lifted before the
// event is handled) makes the browser throw, and the drag simply works without the capture.
function capturePointer(e: PointerEvent<Element>) {
  try {
    e.currentTarget.setPointerCapture(e.pointerId)
  } catch {
    // no capture: moves still arrive while the finger stays over the photo
  }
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

/** A photo of the card (taken or chosen): find the card's corners and let the person correct them. */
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
  // One drag at a time, by the pointer that started it. From a handle the corner goes to the
  // finger; from anywhere else, the corner of that quarter follows the finger's movement from
  // where it was, so the finger never covers the corner being placed.
  const drag = useRef<{
    i: number
    pointerId: number
    handle: boolean
    from: Point
    corner: Point
  } | null>(null)
  const [active, setActive] = useState<number | null>(null)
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

  // The quarters meet at the card's centre: the whole camera frame rarely has the card in the middle.
  const center = {
    x: corners.reduce((sum, p) => sum + p.x, 0) / 4,
    y: corners.reduce((sum, p) => sum + p.y, 0) / 4,
  }
  // 0 top-left, 1 top-right, 2 bottom-right, 3 bottom-left, as the corners
  const quarterOf = (p: Point) =>
    p.y < center.y ? (p.x < center.x ? 0 : 1) : p.x < center.x ? 3 : 2

  const startDrag = (e: PointerEvent<Element>, handle: number | null) => {
    if (!e.isPrimary || e.button !== 0 || drag.current) return // a second finger, a right click
    const from = toPhoto(e)
    const i = handle ?? quarterOf(from)
    touched.current = true // a corner in hand is not moved by a search that finishes now
    drag.current = { i, pointerId: e.pointerId, handle: handle !== null, from, corner: corners[i]! }
    setActive(i)
    capturePointer(e)
  }

  const moveDrag = (e: PointerEvent<Element>) => {
    const d = drag.current
    if (!d || e.pointerId !== d.pointerId) return
    const p = toPhoto(e)
    move(d.i, d.handle ? p : { x: d.corner.x + p.x - d.from.x, y: d.corner.y + p.y - d.from.y })
  }

  const endDrag = (e: PointerEvent<Element>) => {
    if (drag.current?.pointerId !== e.pointerId) return
    drag.current = null
    setActive(null)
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
        <p className="adjust-tip">
          Arraste em qualquer ponto de um quarto da foto para mover o canto dele.
        </p>
        <div
          ref={boxRef}
          className="adjust-photo"
          style={{ '--ratio': photo.width / photo.height } as CSSProperties}
          onPointerDown={(e) => startDrag(e, null)}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onLostPointerCapture={endDrag}
        >
          <canvas
            ref={canvasRef}
            width={photo.width}
            height={photo.height}
            role="img"
            aria-label="Foto da carta"
          />
          <svg
            viewBox={`0 0 ${photo.width} ${photo.height}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <g className="adjust-quarters">
              <line x1={center.x} y1={0} x2={center.x} y2={photo.height} />
              <line x1={0} y1={center.y} x2={photo.width} y2={center.y} />
            </g>
            <polygon points={corners.map((p) => `${p.x},${p.y}`).join(' ')} />
          </svg>
          {corners.map((p, i) => (
            <button
              key={NAMES[i]}
              type="button"
              className={active === i ? 'adjust-handle is-active' : 'adjust-handle'}
              style={pct(p)}
              aria-label={`${NAMES[i]}. Use as setas para mover.`}
              onKeyDown={onKey(i)}
              // moves and the end of the drag bubble up to the photo, which handles them
              onPointerDown={(e) => startDrag(e, i)}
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
