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

// Regions relative to the card (F5 option 1). Measured on Counterspell DSC 114, the text sits at
// 0–45% × 92–98% (collector) and 5–45% × 4–10% (name). The collector region reaches past the card
// so a photo shifted ~5% or a card shot smaller still holds it; OCR finds the pattern inside.
// The name region stays tight: more slack pulled art into the OCR. Tuned on tilted and shifted
// variants: footer read in 7/9, name in 5/9; ≥10° rotation still fails (needs option 2).
const COLLECTOR = { x: -0.04, y: 0.84, width: 0.66, height: 0.22 }
const NAME = { x: 0.01, y: 0.01, width: 0.84, height: 0.13 }

export function cropRegions(frame: Size, card: Rect) {
  const clamp = (r: Rect) => {
    const x = Math.max(0, r.x)
    const y = Math.max(0, r.y)
    return round({
      x,
      y,
      width: Math.max(0, Math.min(frame.width, r.x + r.width) - x),
      height: Math.max(0, Math.min(frame.height, r.y + r.height) - y),
    })
  }
  // Regions may reach past the card edge (slack for a photo that is off); the frame bounds them.
  const part = (p: Rect) =>
    clamp({
      x: card.x + p.x * card.width,
      y: card.y + p.y * card.height,
      width: p.width * card.width,
      height: p.height * card.height,
    })
  return { full: clamp(card), collector: part(COLLECTOR), name: part(NAME) }
}
