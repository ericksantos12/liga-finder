// @vitest-environment node
/// <reference types="node" />
import { beforeAll, describe, expect, it } from 'vitest'
import { findCardQuad } from './detectCard'
import type { CV } from './opencv'
import { createRequire } from 'node:module'
import type { Quad } from './warp'

let cv: CV

beforeAll(async () => {
  // require, not import: Vitest's ESM interop chokes on a CommonJS export that is a Promise
  const m = createRequire(import.meta.url)('@techstark/opencv-js') as CV | Promise<CV>
  cv = m instanceof Promise ? await m : m
}, 60_000)

// Dark textured photo with a light card, slightly rotated: corners known by construction.
function photoWith(card: Quad | null, width = 600, height = 900) {
  const data = new Uint8ClampedArray(width * height * 4)
  const inside = (x: number, y: number) =>
    !!card &&
    card.every((a, i) => {
      const b = card[(i + 1) % 4]!
      return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) >= 0
    })
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const v = inside(x, y) ? 220 : 30 + ((x * 7 + y * 13) % 20) // faint background texture
      data.set([v, v, v, 255], (y * width + x) * 4)
    }
  return { width, height, data }
}

describe('findCardQuad', () => {
  it('finds the corners of a tilted card', () => {
    const card: Quad = [
      { x: 140, y: 150 },
      { x: 470, y: 180 },
      { x: 440, y: 640 },
      { x: 110, y: 610 },
    ]
    const found = findCardQuad(cv, photoWith(card))
    expect(found).not.toBeNull()
    found!.forEach((p, i) => {
      expect(Math.abs(p.x - card[i]!.x)).toBeLessThan(8)
      expect(Math.abs(p.y - card[i]!.y)).toBeLessThan(8)
    })
  })

  it('ignores a shape that is not card-like (a wide box)', () => {
    const box: Quad = [
      { x: 50, y: 300 },
      { x: 550, y: 300 },
      { x: 550, y: 600 },
      { x: 50, y: 600 },
    ]
    expect(findCardQuad(cv, photoWith(box))).toBeNull()
  })

  it('returns null with no card in the photo', () => {
    expect(findCardQuad(cv, photoWith(null))).toBeNull()
  })
})
