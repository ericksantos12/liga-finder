export type Size = { width: number; height: number }
export type Rect = { x: number; y: number; width: number; height: number }

const CARD_RATIO = 88 / 63 // height / width of a Magic card

const round = (r: Rect): Rect => ({
  x: Math.round(r.x),
  y: Math.round(r.y),
  width: Math.round(r.width),
  height: Math.round(r.height),
})

/** The card guide: a centred 63:88 rect, 85% of the width or 75% of the height. */
export function guideRect(view: Size): Rect {
  const width = Math.min(view.width * 0.85, (view.height * 0.75) / CARD_RATIO)
  const height = width * CARD_RATIO
  return round({ x: (view.width - width) / 2, y: (view.height - height) / 2, width, height })
}

/** Maps a rect on a video shown with `object-fit: cover` to the video frame's pixels. */
export function viewToFrame(rect: Rect, view: Size, frame: Size): Rect {
  const scale = Math.max(view.width / frame.width, view.height / frame.height)
  const offX = (view.width - frame.width * scale) / 2
  const offY = (view.height - frame.height * scale) / 2
  return round({
    x: (rect.x - offX) / scale,
    y: (rect.y - offY) / scale,
    width: rect.width / scale,
    height: rect.height / scale,
  })
}

// Regions relative to the card. shortcut: guessed from card layout, tune with real photos in F5.
const COLLECTOR = { x: 0, y: 0.92, width: 0.45, height: 0.08 }
const NAME = { x: 0.05, y: 0.035, width: 0.7, height: 0.075 } // tuned on Counterspell DSC 114

export function cropRegions(frame: Size, card: Rect) {
  const x = Math.max(0, card.x)
  const y = Math.max(0, card.y)
  const full = round({
    x,
    y,
    width: Math.min(frame.width, card.x + card.width) - x,
    height: Math.min(frame.height, card.y + card.height) - y,
  })
  const part = (p: Rect) =>
    round({
      x: full.x + p.x * full.width,
      y: full.y + p.y * full.height,
      width: p.width * full.width,
      height: p.height * full.height,
    })
  return { full, collector: part(COLLECTOR), name: part(NAME) }
}
