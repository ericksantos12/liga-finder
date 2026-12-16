import type { CV } from './opencv'
import { orderCorners, type Point, type Quad } from './warp'

type Pixels = { width: number; height: number; data: Uint8ClampedArray }

const WORK_SIZE = 600 // longest side the search runs at: fast, and enough for a card's outline

/**
 * Finds the card's outline: the largest convex four-sided edge contour shaped like a card.
 * On busy backgrounds the card edge merges with the background, so this often returns the card's
 * inner frame (2–5% inside its border); the OCR regions have slack for that, and the person can
 * drag the corners. Null when nothing card-shaped is found.
 */
export function findCardQuad(cv: CV, photo: Pixels): Quad | null {
  const scale = Math.min(1, WORK_SIZE / Math.max(photo.width, photo.height))
  const mats: { delete(): void }[] = []
  const keep = <T extends { delete(): void }>(m: T) => (mats.push(m), m)
  try {
    const src = keep(cv.matFromImageData(photo as ImageData))
    const small = keep(new cv.Mat())
    cv.resize(
      src,
      small,
      new cv.Size(Math.round(photo.width * scale), Math.round(photo.height * scale)),
      0,
      0,
      cv.INTER_AREA,
    )
    const gray = keep(new cv.Mat())
    cv.cvtColor(small, gray, cv.COLOR_RGBA2GRAY)
    cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0)
    const edges = keep(new cv.Mat())
    cv.Canny(gray, edges, 40, 120)
    cv.dilate(edges, edges, keep(cv.Mat.ones(3, 3, cv.CV_8U)))
    const contours = keep(new cv.MatVector())
    cv.findContours(edges, contours, keep(new cv.Mat()), cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE)

    const minArea = small.rows * small.cols * 0.1
    let best: { area: number; quad: Quad } | null = null
    for (let i = 0; i < contours.size(); i++) {
      const hull = keep(new cv.Mat())
      cv.convexHull(keep(contours.get(i)), hull)
      const area = cv.contourArea(hull)
      if (area < minArea || (best && area <= best.area)) continue
      const approx = keep(new cv.Mat())
      cv.approxPolyDP(hull, approx, 0.03 * cv.arcLength(hull, true), true)
      if (approx.rows !== 4) continue
      const points: Point[] = []
      for (let j = 0; j < 4; j++)
        points.push({ x: approx.data32S[j * 2]! / scale, y: approx.data32S[j * 2 + 1]! / scale })
      const quad = orderCorners(points)
      if (cardShaped(quad)) best = { area, quad }
    }
    return best?.quad ?? null
  } finally {
    mats.forEach((m) => m.delete()) // OpenCV.js memory lives in the wasm heap, not the GC
  }
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

// Upright card, 63:88 = 1.40; allow for perspective and for the inner frame (a bit taller).
function cardShaped([tl, tr, br, bl]: Quad): boolean {
  const width = (dist(tl, tr) + dist(bl, br)) / 2
  const height = (dist(tl, bl) + dist(tr, br)) / 2
  const ratio = height / width
  return ratio > 1.2 && ratio < 1.65
}

let opencv: Promise<CV> | null = null

/** OpenCV.js (~3.8 MB gzipped), loaded on first use and kept. */
function loadOpenCv(): Promise<CV> {
  opencv ??= import('./opencv')
    .then((m) => m.ready())
    .catch((e: unknown) => {
      opencv = null // let the next photo retry
      throw e
    })
  return opencv
}

const TIMEOUT_MS = 10_000

/**
 * The card's corners on a photo, or null when not found, when OpenCV failed to load, or after
 * 10 s: the person can always place the corners by hand.
 * shortcut: OpenCV parses, compiles and runs on the main thread (a few seconds on a mid-range
 * phone the first time); move it to a Web Worker if the golden set shows the UI freezing.
 */
export async function detectCard(photo: Pixels): Promise<Quad | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), TIMEOUT_MS)))
  try {
    return await Promise.race([loadOpenCv().then((cv) => findCardQuad(cv, photo)), late])
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}
