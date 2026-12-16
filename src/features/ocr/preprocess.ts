export type Pixels = { data: Uint8ClampedArray; width: number; height: number }

/** Rec. 601 luma, one byte per pixel. */
export function toGray(rgba: Uint8ClampedArray): Uint8Array {
  const gray = new Uint8Array(rgba.length / 4)
  for (let i = 0; i < gray.length; i++) {
    const o = i * 4
    gray[i] = Math.round(0.299 * rgba[o]! + 0.587 * rgba[o + 1]! + 0.114 * rgba[o + 2]!)
  }
  return gray
}

/** Otsu's threshold: pixels ≤ t are one class, > t the other. */
export function otsuThreshold(gray: Uint8Array): number {
  const hist = new Array<number>(256).fill(0)
  for (const v of gray) hist[v]!++
  const total = gray.length
  let sumAll = 0
  for (let v = 0; v < 256; v++) sumAll += v * hist[v]!
  let sumLow = 0
  let countLow = 0
  let best = 0
  let threshold = 0
  for (let t = 0; t < 256; t++) {
    countLow += hist[t]!
    if (countLow === 0) continue
    const countHigh = total - countLow
    if (countHigh === 0) break
    sumLow += t * hist[t]!
    const meanLow = sumLow / countLow
    const meanHigh = (sumAll - sumLow) / countHigh
    const between = countLow * countHigh * (meanLow - meanHigh) ** 2
    if (between > best) {
      best = between
      threshold = t
    }
  }
  return threshold
}

/**
 * Black-and-white image with dark text on white, which Tesseract reads best.
 * The collector line is light text on a black border, so a mostly dark result is inverted.
 */
export function binarize({ data, width, height }: Pixels): Pixels {
  const gray = toGray(data)
  const t = otsuThreshold(gray)
  let dark = 0
  for (const v of gray) if (v <= t) dark++
  const invert = dark > gray.length / 2
  const out = new Uint8ClampedArray(data.length)
  gray.forEach((v, i) => {
    const white = v > t !== invert
    out.fill(white ? 255 : 0, i * 4, i * 4 + 3)
    out[i * 4 + 3] = 255
  })
  return { data: out, width, height }
}
