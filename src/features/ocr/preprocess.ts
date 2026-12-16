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

// Mean of the (2r+1)² window around each pixel, clipped at the edges (summed-area table).
function boxMean(gray: Uint8Array, width: number, height: number, r: number): Float32Array {
  const w1 = width + 1
  const sum = new Float64Array(w1 * (height + 1))
  for (let y = 0; y < height; y++) {
    let row = 0
    for (let x = 0; x < width; x++) {
      row += gray[y * width + x]!
      sum[(y + 1) * w1 + x + 1] = sum[y * w1 + x + 1]! + row
    }
  }
  const mean = new Float32Array(gray.length)
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - r)
    const y1 = Math.min(height, y + r + 1)
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - r)
      const x1 = Math.min(width, x + r + 1)
      const s = sum[y1 * w1 + x1]! - sum[y0 * w1 + x1]! - sum[y1 * w1 + x0]! + sum[y0 * w1 + x0]!
      mean[y * width + x] = s / ((y1 - y0) * (x1 - x0))
    }
  }
  return mean
}

/**
 * Light text on a dark border (the collector footer) as dark text on white. Each pixel is compared
 * with its neighbourhood, so thin, blurred footer text survives where one global threshold, pulled
 * up by the light text box above, erases it; light areas (text box, sleeve) are left out.
 */
export function binarizeLightText({ data, width, height }: Pixels): Pixels {
  const gray = toGray(data)
  const dark = otsuThreshold(gray)
  const near = boxMean(gray, width, height, 15)
  const area = boxMean(gray, width, height, 40)
  const out = new Uint8ClampedArray(data.length)
  gray.forEach((v, i) => {
    const text = v > near[i]! + 12 && area[i]! < dark
    out.fill(text ? 0 : 255, i * 4, i * 4 + 3)
    out[i * 4 + 3] = 255
  })
  return { data: out, width, height }
}
