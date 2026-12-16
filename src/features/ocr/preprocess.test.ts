import { describe, expect, it } from 'vitest'
import { binarize, otsuThreshold, toGray } from './preprocess'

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
