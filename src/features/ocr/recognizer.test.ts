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
    const worker = fakeWorker()
    const { recognizeRegions } = createRecognizer({ makeWorker: async () => worker, prepare })
    const [a, b] = await Promise.all([recognizeRegions(regions), recognizeRegions(regions)])
    expect(a).toMatchObject({ collectorText: `C|${COLLECTOR_WHITELIST}|6`, nameText: 'N||6' })
    expect(b).toMatchObject({ collectorText: `C|${COLLECTOR_WHITELIST}|6`, nameText: 'N||6' })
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
