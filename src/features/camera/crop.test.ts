import { describe, expect, it } from 'vitest'
import { cropRegions, guideRect, viewToFrame } from './crop'

describe('guideRect', () => {
  it('centres a 63:88 card that fills 85% of a portrait view', () => {
    // 400 × 800 view: width 340 → height 340·88/63 = 474.9
    expect(guideRect({ width: 400, height: 800 })).toEqual({
      x: 30,
      y: 163,
      width: 340,
      height: 475,
    })
  })

  it('is limited by height on a landscape view', () => {
    // 1000 × 500 view: height 75% = 375 → width 375·63/88 = 268.5
    expect(guideRect({ width: 1000, height: 500 })).toEqual({
      x: 366,
      y: 63,
      width: 268,
      height: 375,
    })
  })
})

describe('viewToFrame', () => {
  it('maps a rect through object-fit: cover (frame wider than the view)', () => {
    // 1920 × 1080 frame shown in a 400 × 400 view: scale 400/1080, width 711.1 shown, 155.6 cut each side
    const r = viewToFrame(
      { x: 100, y: 100, width: 200, height: 200 },
      { width: 400, height: 400 },
      {
        width: 1920,
        height: 1080,
      },
    )
    expect(r).toEqual({ x: 690, y: 270, width: 540, height: 540 })
  })

  it('is the identity when view and frame match', () => {
    const rect = { x: 10, y: 20, width: 30, height: 40 }
    expect(viewToFrame(rect, { width: 100, height: 100 }, { width: 100, height: 100 })).toEqual(
      rect,
    )
  })
})

describe('cropRegions', () => {
  it('cuts the collector line and the name bar from the card rect', () => {
    const card = { x: 100, y: 50, width: 630, height: 880 }
    expect(cropRegions({ width: 1080, height: 1920 }, card)).toEqual({
      full: card,
      // bottom-left with slack past the card: -4–62% wide, 84–106% high
      collector: { x: 75, y: 789, width: 416, height: 194 },
      // name bar: 1–85% wide, 1–14% high
      name: { x: 106, y: 59, width: 529, height: 114 },
    })
  })

  it('scales with the frame size and keeps regions inside the frame', () => {
    const card = { x: 0, y: 0, width: 315, height: 440 }
    const { collector, name } = cropRegions({ width: 315, height: 440 }, card)
    // collector would start at x -12.6 and end at y 466.4: the frame cuts it
    expect(collector).toEqual({ x: 0, y: 370, width: 195, height: 70 })
    expect(name).toEqual({ x: 3, y: 4, width: 265, height: 57 })
  })

  it('never returns a negative size for a region outside the frame', () => {
    const { collector } = cropRegions(
      { width: 100, height: 100 },
      { x: 0, y: 200, width: 63, height: 88 },
    )
    expect(collector.width).toBeGreaterThanOrEqual(0)
    expect(collector.height).toBe(0)
  })

  it('clamps a card rect that runs off the frame', () => {
    const { full } = cropRegions(
      { width: 500, height: 500 },
      { x: -20, y: 100, width: 600, height: 800 },
    )
    expect(full).toEqual({ x: 0, y: 100, width: 500, height: 400 })
  })
})
