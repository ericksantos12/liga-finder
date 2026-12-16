import { describe, expect, it } from 'vitest'
import { cardSize, isUsableQuad, orderCorners, quadToCard, warpCard, type Quad } from './warp'

const square: Quad = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
]

describe('quadToCard', () => {
  it('sends the card corners to the quad corners', () => {
    const quad: Quad = [
      { x: 10, y: 20 },
      { x: 110, y: 30 },
      { x: 130, y: 170 },
      { x: 5, y: 160 },
    ]
    const map = quadToCard(quad)
    square.forEach((c, i) => {
      expect(map(c.x, c.y).x).toBeCloseTo(quad[i]!.x, 6)
      expect(map(c.x, c.y).y).toBeCloseTo(quad[i]!.y, 6)
    })
  })

  it('keeps the middle of a parallelogram in its middle (affine case)', () => {
    // parallelogram: centre = midpoint of a diagonal = (60, 45)
    const map = quadToCard([
      { x: 0, y: 0 },
      { x: 100, y: 10 },
      { x: 120, y: 90 },
      { x: 20, y: 80 },
    ])
    expect(map(0.5, 0.5).x).toBeCloseTo(60, 6)
    expect(map(0.5, 0.5).y).toBeCloseTo(45, 6)
  })
})

describe('orderCorners', () => {
  const tl = { x: 12, y: 10 }
  const tr = { x: 98, y: 14 }
  const br = { x: 102, y: 130 }
  const bl = { x: 8, y: 126 }

  it('turns an outline in any start and direction into top-left, top-right, bottom-right, bottom-left', () => {
    expect(orderCorners([br, bl, tl, tr])).toEqual([tl, tr, br, bl]) // clockwise from bottom-right
    expect(orderCorners([bl, br, tr, tl])).toEqual([tl, tr, br, bl]) // counter-clockwise
  })

  it('never repeats a corner for a card in perspective turned 40°', () => {
    // trapezoid (top edge half the bottom) rotated 40° about (0, 0), listed clockwise
    const rot = (x: number, y: number) => {
      const c = Math.cos((40 * Math.PI) / 180)
      const s = Math.sin((40 * Math.PI) / 180)
      return { x: x * c - y * s + 500, y: x * s + y * c + 500 }
    }
    const outline = [rot(-50, -140), rot(50, -140), rot(100, 140), rot(-100, 140)]
    const quad = orderCorners(outline)
    expect(new Set(quad).size).toBe(4)
    // still the same outline, clockwise, starting where x + y is smallest
    const start = outline.indexOf(quad[0])
    expect(quad).toEqual([0, 1, 2, 3].map((k) => outline[(start + k) % 4]))
  })
})

describe('warpCard', () => {
  // 20×20 dark photo with a light 63:88-ish block from (4,2) to (16,18)
  const photo = { width: 20, height: 20, data: new Uint8ClampedArray(20 * 20 * 4) }
  for (let y = 0; y < 20; y++)
    for (let x = 0; x < 20; x++) {
      const v = x >= 4 && x < 16 && y >= 2 && y < 18 ? 200 : 10
      photo.data.set([v, v, v, 255], (y * 20 + x) * 4)
    }
  const quad: Quad = [
    { x: 4, y: 2 },
    { x: 16, y: 2 },
    { x: 16, y: 18 },
    { x: 4, y: 18 },
  ]
  const px = (img: { width: number; data: Uint8ClampedArray }, x: number, y: number) =>
    img.data[(y * img.width + x) * 4]

  it('fills the card area with the card and keeps a margin around it', () => {
    const { image, card } = warpCard(photo, quad, { width: 63, margin: 0.1 })
    expect(card).toEqual({ x: 6, y: 9, width: 63, height: 88 })
    expect(image.width).toBe(75)
    expect(image.height).toBe(106)
    expect(px(image, card.x + 31, card.y + 44)).toBe(200) // card middle
    expect(px(image, card.x + 3, card.y + 3)).toBe(200) // just inside the card corner
    expect(px(image, 2, 50)).toBe(10) // margin: photo outside the quad
  })

  it('paints outside the photo dark', () => {
    const { image } = warpCard(
      photo,
      [
        { x: 0, y: 0 },
        { x: 19, y: 0 },
        { x: 19, y: 19 },
        { x: 0, y: 19 },
      ],
      { width: 63, margin: 0.2 },
    )
    expect(px(image, 0, 0)).toBe(0)
  })
})

describe('isUsableQuad', () => {
  const square: Quad = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
    { x: 0, y: 100 },
  ]
  it('accepts a card outline', () => expect(isUsableQuad(square, 1000)).toBe(true))
  it('rejects corners that cross over (top-right dragged past top-left)', () => {
    expect(isUsableQuad([square[1], square[0], square[2], square[3]], 1000)).toBe(false)
  })
  it('rejects three corners on a line', () => {
    expect(
      isUsableQuad(
        [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
          { x: 100, y: 100 },
          { x: 100, y: 50 },
        ],
        1000,
      ),
    ).toBe(false)
  })
  it('rejects a tiny outline', () => expect(isUsableQuad(square, 20_000)).toBe(false))
})

describe('cardSize', () => {
  it('is 63:88', () => expect(cardSize(1000)).toEqual({ width: 1000, height: 1397 }))
})
