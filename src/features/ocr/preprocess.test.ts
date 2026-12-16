import { describe, expect, it } from 'vitest'
import { binarize, binarizeLightText, otsuThreshold, toGray } from './preprocess'

const rgba = (...px: [number, number, number][]) =>
  new Uint8ClampedArray(px.flatMap(([r, g, b]) => [r, g, b, 255]))

describe('toGray', () => {
  it('uses Rec. 601 luma weights', () => {
    // 0.299·255 = 76.2, 0.587·255 = 149.7, 0.114·255 = 29.1
    expect([...toGray(rgba([255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]))]).toEqual([
      76, 150, 29, 255,
    ])
  })
})

describe('otsuThreshold', () => {
  it('splits a two-tone image between its tones', () => {
    const gray = new Uint8Array([...Array(60).fill(30), ...Array(40).fill(200)])
    const t = otsuThreshold(gray)
    expect(t).toBeGreaterThanOrEqual(30)
    expect(t).toBeLessThan(200)
  })
})

describe('otsuThreshold on three tones', () => {
  it('picks the split with the largest between-class variance', () => {
    // 50×0, 25×100, 25×200. t<100: 50·50·150² = 56.25M; 100≤t<200: 75·25·166.7² = 52.08M → t = 0
    const gray = new Uint8Array([
      ...Array(50).fill(0),
      ...Array(25).fill(100),
      ...Array(25).fill(200),
    ])
    expect(otsuThreshold(gray)).toBe(0)
  })
})

describe('binarize', () => {
  it('turns light text on a dark footer into dark text on white', () => {
    // 3 dark pixels (background) and 1 light pixel (text)
    const out = binarize({
      data: rgba([10, 10, 10], [10, 10, 10], [240, 240, 240], [10, 10, 10]),
      width: 4,
      height: 1,
    })
    expect([...out.data].filter((_, i) => i % 4 === 0)).toEqual([255, 255, 0, 255])
    expect(out.data[3]).toBe(255)
  })

  it('keeps dark text on a light name bar dark', () => {
    const out = binarize({
      data: rgba([230, 230, 220], [20, 20, 20], [230, 230, 220], [230, 230, 220]),
      width: 4,
      height: 1,
    })
    expect([...out.data].filter((_, i) => i % 4 === 0)).toEqual([255, 0, 255, 255])
  })

  it('maps a uniform image to plain white', () => {
    const out = binarize({ data: rgba([128, 128, 128], [128, 128, 128]), width: 2, height: 1 })
    expect([...out.data]).toEqual([255, 255, 255, 255, 255, 255, 255, 255])
  })

  it('is deterministic', () => {
    const img = {
      data: rgba(
        ...Array.from({ length: 64 }, (_, i) => [i * 4, i * 3, i * 2] as [number, number, number]),
      ),
      width: 8,
      height: 8,
    }
    expect([...binarize(img).data]).toEqual([...binarize(img).data])
  })
})

describe('binarizeLightText', () => {
  // 200×100: light text box on the top half, black border below with one light stroke (footer
  // text) and one dark letter inside the text box
  function card() {
    const w = 200
    const h = 100
    const data = new Uint8ClampedArray(w * h * 4)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let v = y < 50 ? 220 : 20
        if (y >= 70 && y < 73 && x >= 40 && x < 160) v = 120 // dim footer text
        if (y >= 20 && y < 23 && x >= 40 && x < 160) v = 30 // text-box letter
        data.fill(v, (y * w + x) * 4, (y * w + x) * 4 + 3)
        data[(y * w + x) * 4 + 3] = 255
      }
    return { data, width: w, height: h }
  }
  const at = (p: { data: Uint8ClampedArray; width: number }, x: number, y: number) =>
    p.data[(y * p.width + x) * 4]

  it('turns dim light text on the dark border black', () => {
    const out = binarizeLightText(card())
    expect(at(out, 100, 71)).toBe(0)
    expect(at(out, 100, 85)).toBe(255) // border around it stays white
  })

  it('leaves the light text box out, letters and all', () => {
    const out = binarizeLightText(card())
    for (const y of [10, 21, 24, 40]) expect(at(out, 100, y)).toBe(255)
  })
})
