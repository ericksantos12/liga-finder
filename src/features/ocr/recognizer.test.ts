import { describe, expect, it, vi } from 'vitest'
import { COLLECTOR_WHITELIST, createRecognizer, type OcrWorker } from './recognizer'

function fakeWorker() {
  let params: Record<string, string> = {}
  const worker: OcrWorker = {
    setParameters: vi.fn(async (p: Record<string, string>) => {
      params = { ...params, ...p }
    }),
    recognize: vi.fn(async (image: unknown) => ({
      data: {
        text: `${String(image)}|${params.tessedit_char_whitelist ?? ''}|${params.tessedit_pageseg_mode}`,
      },
    })),
    terminate: vi.fn(async () => {}),
  }
  return worker
}

const regions = { collectorRegion: 'C' as unknown as Blob, nameRegion: 'N' as unknown as Blob }
const prepare = async (b: Blob) => b as unknown as HTMLCanvasElement

describe('createRecognizer', () => {
  it('does not create the worker until the first capture', () => {
    const make = vi.fn(async () => fakeWorker())
    createRecognizer({ makeWorker: make, prepare })
    expect(make).not.toHaveBeenCalled()
  })

  it('reads the footer again with the global threshold when the first read has no full footer', async () => {
    const worker = fakeWorker()
    const read = { 'C:footer': 'CAO 4', C: 'R 0242\nFDN • EN' } as Record<string, string>
    worker.recognize = vi.fn(async (image: unknown) => ({
      data: { text: read[String(image)] ?? 'N' },
    }))
    const footerAware = async (b: Blob, footer?: boolean) =>
      `${String(b)}${footer ? ':footer' : ''}` as unknown as HTMLCanvasElement
    const { recognizeRegions } = createRecognizer({
      makeWorker: async () => worker,
      prepare: footerAware,
    })
    expect((await recognizeRegions(regions)).collectorText).toBe('R 0242\nFDN • EN')
  })

  it('takes a partial footer from the retry when the first read parses to nothing', async () => {
    const worker = fakeWorker()
    const read = { 'C:footer': 'zz', C: '0123 R\nMOM' } as Record<string, string>
    worker.recognize = vi.fn(async (image: unknown) => ({
      data: { text: read[String(image)] ?? 'N' },
    }))
    const footerAware = async (b: Blob, footer?: boolean) =>
      `${String(b)}${footer ? ':footer' : ''}` as unknown as HTMLCanvasElement
    const { recognizeRegions } = createRecognizer({
      makeWorker: async () => worker,
      prepare: footerAware,
    })
    expect((await recognizeRegions(regions)).collectorText).toBe('0123 R\nMOM')
  })

  it('keeps the first footer read when the global threshold finds nothing either', async () => {
    const worker = fakeWorker()
    worker.recognize = vi.fn(async (image: unknown) => ({
      data: { text: String(image) === 'C' ? 'CAO 4' : 'zz' },
    }))
    const { recognizeRegions } = createRecognizer({ makeWorker: async () => worker, prepare })
    expect((await recognizeRegions(regions)).collectorText).toBe('CAO 4')
  })

  it('reads the footer with the collector whitelist and the name as free text', async () => {
    const worker = fakeWorker()
    const { recognizeRegions } = createRecognizer({ makeWorker: async () => worker, prepare })
    const r = await recognizeRegions(regions)
    expect(r.collectorText).toBe(`C|${COLLECTOR_WHITELIST}|6`)
    expect(r.nameText).toBe('N||6')
    expect(worker.recognize).toHaveBeenCalledWith('C', { rotateAuto: true })
  })

  it('reuses one worker across captures', async () => {
    const make = vi.fn(async () => fakeWorker())
    const { recognizeRegions } = createRecognizer({ makeWorker: make, prepare })
    await recognizeRegions(regions)
    await recognizeRegions(regions)
    expect(make).toHaveBeenCalledTimes(1)
  })

  it('runs overlapping captures one after the other so parameters do not mix', async () => {
    const log: string[] = []
    const worker = fakeWorker()
    const setParameters = worker.setParameters
    worker.setParameters = vi.fn(async (p: Record<string, string>) => {
      log.push('set')
      return setParameters(p)
    })
    const recognize = worker.recognize
    let first = true
    worker.recognize = vi.fn(async (image, opts) => {
      if (first) {
        first = false
        await new Promise((done) => setTimeout(done, 5)) // the first job is slow
      }
      log.push('rec')
      return recognize(image, opts)
    })
    const { recognizeRegions } = createRecognizer({ makeWorker: async () => worker, prepare })
    await Promise.all([recognizeRegions(regions), recognizeRegions(regions)])
    // per capture: footer, footer again with the global threshold (the fake text is no footer), name
    expect(log).toEqual(['set', 'rec', 'rec', 'set', 'rec', 'set', 'rec', 'rec', 'set', 'rec'])
  })

  it('drops a worker that hangs and starts a new one on the next capture', async () => {
    const hung = fakeWorker()
    hung.recognize = vi.fn(() => new Promise<never>(() => {}))
    const make = vi
      .fn<() => Promise<OcrWorker>>()
      .mockResolvedValueOnce(hung)
      .mockResolvedValue(fakeWorker())
    const { recognizeRegions } = createRecognizer({ makeWorker: make, prepare, timeoutMs: 20 })
    await expect(recognizeRegions(regions)).rejects.toThrow(/timed out/)
    expect(hung.terminate).toHaveBeenCalled()
    await expect(recognizeRegions(regions)).resolves.toMatchObject({ nameText: 'N||6' })
    expect(make).toHaveBeenCalledTimes(2)
  })

  it('skips a queued capture whose screen already closed', async () => {
    const worker = fakeWorker()
    const { recognizeRegions } = createRecognizer({ makeWorker: async () => worker, prepare })
    const closed = new AbortController()
    closed.abort()
    await expect(recognizeRegions(regions, closed.signal)).rejects.toThrow('aborted')
    expect(worker.recognize).not.toHaveBeenCalled()
  })

  it('measures the time of a capture', async () => {
    const now = vi.fn().mockReturnValueOnce(1000).mockReturnValueOnce(3400)
    const { recognizeRegions } = createRecognizer({
      makeWorker: async () => fakeWorker(),
      prepare,
      now,
    })
    expect((await recognizeRegions(regions)).ms).toBe(2400)
  })

  it('creates a new worker after a failed start', async () => {
    const make = vi
      .fn<() => Promise<OcrWorker>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(fakeWorker())
    const { recognizeRegions } = createRecognizer({ makeWorker: make, prepare })
    await expect(recognizeRegions(regions)).rejects.toThrow('offline')
    await expect(recognizeRegions(regions)).resolves.toMatchObject({ nameText: 'N||6' })
  })
})
