import type { Rect, Size } from './crop'

export type Point = { x: number; y: number }
/** Card corners on the photo: top-left, top-right, bottom-right, bottom-left. */
export type Quad = [Point, Point, Point, Point]
type Pixels = { width: number; height: number; data: Uint8ClampedArray }

const CARD_RATIO = 88 / 63

export const cardSize = (width: number): Size => ({
  width,
  height: Math.round(width * CARD_RATIO),
})

/** Maps (u, v) on the flat card, 0–1 each, to the photo (square-to-quad homography). */
export function quadToCard([p0, p1, p2, p3]: Quad) {
  const dx1 = p1.x - p2.x
  const dx2 = p3.x - p2.x
  const dx3 = p0.x - p1.x + p2.x - p3.x
  const dy1 = p1.y - p2.y
  const dy2 = p3.y - p2.y
  const dy3 = p0.y - p1.y + p2.y - p3.y
  const den = dx1 * dy2 - dx2 * dy1
  const g = (dx3 * dy2 - dx2 * dy3) / den
  const h = (dx1 * dy3 - dx3 * dy1) / den
  const a = p1.x - p0.x + g * p1.x
  const b = p3.x - p0.x + h * p3.x
  const d = p1.y - p0.y + g * p1.y
  const e = p3.y - p0.y + h * p3.y
  return (u: number, v: number): Point => {
    const w = g * u + h * v + 1
    return { x: (a * u + b * v + p0.x) / w, y: (d * u + e * v + p0.y) / w }
  }
}

/** Puts four corners in card order: top-left, top-right, bottom-right, bottom-left. */
export function orderCorners(points: Point[]): Quad {
  const by = (f: (p: Point) => number, max: boolean) =>
    points.reduce((best, p) => ((max ? f(p) > f(best) : f(p) < f(best)) ? p : best))
  const sum = (p: Point) => p.x + p.y
  const diff = (p: Point) => p.x - p.y
  return [by(sum, false), by(diff, true), by(sum, true), by(diff, false)]
}

/**
 * Flattens the card inside `quad` to a 63:88 image `width` wide. A `margin` (share of the card) is
 * kept around it, so the OCR regions that reach past the card edge still see what lies there.
 */
export function warpCard(
  photo: Pixels,
  quad: Quad,
  { width, margin }: { width: number; margin: number },
): { image: Pixels; card: Rect } {
  const size = cardSize(width)
  const card = {
    x: Math.round(size.width * margin),
    y: Math.round(size.height * margin),
    ...size,
  }
  const out = { width: size.width + 2 * card.x, height: size.height + 2 * card.y }
  const data = new Uint8ClampedArray(out.width * out.height * 4)
  const map = quadToCard(quad)
  const { width: pw, height: ph, data: src } = photo

  for (let y = 0; y < out.height; y++) {
    const v = (y + 0.5 - card.y) / size.height
    for (let x = 0; x < out.width; x++) {
      const p = map((x + 0.5 - card.x) / size.width, v)
      const sx = p.x - 0.5
      const sy = p.y - 0.5
      const o = (y * out.width + x) * 4
      data[o + 3] = 255
      if (sx < 0 || sy < 0 || sx > pw - 1 || sy > ph - 1) continue // outside the photo: black
      // bilinear sample: the OCR upscales this image, nearest neighbour would leave jagged text
      const x0 = Math.floor(sx)
      const y0 = Math.floor(sy)
      const x1 = Math.min(x0 + 1, pw - 1)
      const y1 = Math.min(y0 + 1, ph - 1)
      const fx = sx - x0
      const fy = sy - y0
      for (let c = 0; c < 3; c++) {
        const top = src[(y0 * pw + x0) * 4 + c]! * (1 - fx) + src[(y0 * pw + x1) * 4 + c]! * fx
        const bottom = src[(y1 * pw + x0) * 4 + c]! * (1 - fx) + src[(y1 * pw + x1) * 4 + c]! * fx
        data[o + c] = top * (1 - fy) + bottom * fy
      }
    }
  }
  return { image: { ...out, data }, card }
}
