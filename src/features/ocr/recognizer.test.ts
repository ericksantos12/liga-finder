import { describe, expect, it, vi } from 'vitest'
import { createRecognizer, linesOf, type OcrEngine, type OcrItem } from './recognizer'

// A text box from its left, top, right and bottom edges.
const item = (text: string, x0: number, y0: number, x1: number, y1: number, score = 0.95) =>
  ({
    text,
    score,
    poly: [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ],
  }) satisfies OcrItem

// An engine that reads each region as its own name: the collector region "C", the name "N".
function fakeEngine() {
  const engine: OcrEngine = {
    predict: vi.fn(async (images: Blob[]) =>
      images.map((image) => ({ items: [item(String(image), 0, 0, 10, 10)] })),
    ),
    dispose: vi.fn(async () => {}),
  }
  return engine
}

const regions = { collectorRegion: 'C' as unknown as Blob, nameRegion: 'N' as unknown as Blob }

describe('linesOf', () => {
  it('puts the pieces of one line together, left to right, and lines top to bottom', () => {
    // the footer of Lathril FDN 242 as PaddleOCR returns it: pieces, not in reading order
    const items = [
      item('CAROLINE GARIBA', 120, 52, 300, 70),
      item('R 0242', 10, 30, 80, 48),
      item('FDN·EN', 10, 51, 100, 69),
    ]
    expect(linesOf(items)).toBe('R 0242\nFDN·EN CAROLINE GARIBA')
  })

  it('keeps a slightly tilted line together', () => {
    const items = [item('Blade', 100, 14, 160, 40), item('Lathril,', 0, 10, 90, 36)]
    expect(linesOf(items)).toBe('Lathril, Blade')
  })

  it('leaves out pieces read with low confidence (stray marks)', () => {
    expect(linesOf([item('U 0217', 0, 0, 60, 18), item('%', 200, 40, 210, 50, 0.27)])).toBe(
      'U 0217',
    )
  })
})

describe('createRecognizer', () => {
  it('does not load the OCR until the first capture', () => {
    const make = vi.fn(async () => fakeEngine())
    createRecognizer({ makeEngine: make })
    expect(make).not.toHaveBeenCalled()
  })

  it('reads the footer and the name regions', async () => {
    const engine = fakeEngine()
    const { recognizeRegions } = createRecognizer({ makeEngine: async () => engine })
    await expect(recognizeRegions(regions)).resolves.toMatchObject({
      collectorText: 'C',
      nameText: 'N',
    })
    expect(engine.predict).toHaveBeenCalledWith(['C', 'N'])
  })

  it('reuses one engine across captures', async () => {
    const make = vi.fn(async () => fakeEngine())
    const { recognizeRegions } = createRecognizer({ makeEngine: make })
    await recognizeRegions(regions)
    await recognizeRegions(regions)
    expect(make).toHaveBeenCalledTimes(1)
  })

  it('runs overlapping captures one after the other', async () => {
    const log: string[] = []
    const engine = fakeEngine()
    const predict = engine.predict
    let first = true
    engine.predict = vi.fn(async (images: Blob[]) => {
      const id = first ? 'first' : 'second'
      log.push(`start ${id}`)
      if (first) {
        first = false
        await new Promise((done) => setTimeout(done, 5)) // the first job is slow
      }
      log.push(`end ${id}`)
      return predict(images)
    })
    const { recognizeRegions } = createRecognizer({ makeEngine: async () => engine })
    await Promise.all([recognizeRegions(regions), recognizeRegions(regions)])
    expect(log).toEqual(['start first', 'end first', 'start second', 'end second'])
  })

  it('drops an engine that hangs and starts a new one on the next capture', async () => {
    const hung = fakeEngine()
    hung.predict = vi.fn(() => new Promise<never>(() => {}))
    const make = vi
      .fn<() => Promise<OcrEngine>>()
      .mockResolvedValueOnce(hung)
      .mockResolvedValue(fakeEngine())
    const { recognizeRegions } = createRecognizer({ makeEngine: make, timeoutMs: 20 })
    await expect(recognizeRegions(regions)).rejects.toThrow(/timed out/)
    expect(hung.dispose).toHaveBeenCalled()
    await expect(recognizeRegions(regions)).resolves.toMatchObject({ nameText: 'N' })
    expect(make).toHaveBeenCalledTimes(2)
  })

  it('skips a queued capture whose screen already closed', async () => {
    const engine = fakeEngine()
    const { recognizeRegions } = createRecognizer({ makeEngine: async () => engine })
    const closed = new AbortController()
    closed.abort()
    await expect(recognizeRegions(regions, closed.signal)).rejects.toThrow('aborted')
    expect(engine.predict).not.toHaveBeenCalled()
  })

  it('measures the time of a capture', async () => {
    const now = vi.fn().mockReturnValueOnce(1000).mockReturnValueOnce(3400)
    const { recognizeRegions } = createRecognizer({ makeEngine: async () => fakeEngine(), now })
    expect((await recognizeRegions(regions)).ms).toBe(2400)
  })

  it('loads the OCR again after a failed start', async () => {
    const make = vi
      .fn<() => Promise<OcrEngine>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(fakeEngine())
    const { recognizeRegions } = createRecognizer({ makeEngine: make })
    await expect(recognizeRegions(regions)).rejects.toThrow('offline')
    await expect(recognizeRegions(regions)).resolves.toMatchObject({ nameText: 'N' })
  })
})
