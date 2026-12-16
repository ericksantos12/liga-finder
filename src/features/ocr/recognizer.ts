import type { WorkerRequest, WorkerResponse } from './ocr.worker'

/** One piece of text PaddleOCR found: its outline (4 corners), the text and its confidence. */
export type OcrItem = { poly: number[][]; text: string; score: number }

/** The part of a PaddleOCR instance this module uses. */
export interface OcrEngine {
  predict(images: Blob[]): Promise<{ items: OcrItem[] }[]>
  dispose(): Promise<unknown>
}

export type Regions = { collectorRegion: Blob; nameRegion: Blob }
export type OcrResult = { collectorText: string; nameText: string; ms: number }

// Pieces read with less confidence are stray marks ("%" from a sleeve edge), not text.
const MIN_SCORE = 0.5

const top = (i: OcrItem) => Math.min(...i.poly.map((p) => p[1]!))
const bottom = (i: OcrItem) => Math.max(...i.poly.map((p) => p[1]!))
const left = (i: OcrItem) => Math.min(...i.poly.map((p) => p[0]!))

/**
 * PaddleOCR returns pieces of lines in no set order: put them back into lines, top to bottom and
 * left to right, so the footer reads "R 0242 / FDN·EN CAROLINE GARIBA" as printed. Two pieces share
 * a line when each one's middle lies within the other's height; a line keeps the height of its
 * first piece, so one tall box cannot pull the lines it spans together.
 */
export function linesOf(items: OcrItem[]): string {
  const middle = (i: OcrItem) => (top(i) + bottom(i)) / 2
  const within = (y: number, i: OcrItem) => y >= top(i) && y <= bottom(i)
  const lines: OcrItem[][] = []
  const byMiddle = items
    .filter((i) => i.score >= MIN_SCORE && i.text.trim())
    .sort((a, b) => middle(a) - middle(b))
  for (const item of byMiddle) {
    const line = lines.find(
      ([first]) => within(middle(item), first!) && within(middle(first!), item),
    )
    if (line) line.push(item)
    else lines.push([item])
  }
  return lines
    .map((l) =>
      l
        .sort((a, b) => left(a) - left(b))
        .map((i) => i.text.trim())
        .join(' '),
    )
    .join('\n')
}

// The crop's pixels, decoded here: workers lack a canvas on older Safari (OffscreenCanvas 16.4+).
async function pixelsOf(blob: Blob): Promise<ImageData> {
  const bitmap = await createImageBitmap(blob)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()
  return ctx.getImageData(0, 0, canvas.width, canvas.height)
}

type Pending = { resolve: (r: { items: OcrItem[] }[]) => void; reject: (e: Error) => void }

/** PaddleOCR in a worker (ocr.worker.ts): the page stays responsive and a stuck read can be killed. */
function makeWorkerEngine(): Promise<OcrEngine> {
  const worker = new Worker(new URL('./ocr.worker.ts', import.meta.url), { type: 'module' })
  const pending = new Map<number, Pending>()
  let nextId = 0
  const failAll = (e: Error) => {
    for (const p of pending.values()) p.reject(e)
    pending.clear()
  }
  const engine: OcrEngine = {
    predict: (images) =>
      new Promise((resolve, reject) => {
        const id = nextId++
        pending.set(id, { resolve, reject })
        Promise.all(images.map(pixelsOf)).then(
          (pixels) =>
            worker.postMessage({ id, images: pixels } satisfies WorkerRequest, {
              transfer: pixels.map((p) => p.data.buffer),
            }),
          (e: unknown) => {
            pending.delete(id)
            reject(e instanceof Error ? e : new Error(String(e)))
          },
        )
      }),
    dispose: async () => {
      worker.terminate()
      failAll(new Error('OCR stopped'))
    },
  }
  return new Promise((resolve, reject) => {
    worker.onerror = (e) => {
      const error = new Error(`OCR worker failed: ${e.message}`)
      failAll(error)
      reject(error)
    }
    worker.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
      if ('ready' in data) {
        if (data.ready) resolve(engine)
        else {
          worker.terminate()
          reject(new Error(data.error))
        }
        return
      }
      const p = pending.get(data.id)
      pending.delete(data.id)
      if ('error' in data) p?.reject(new Error(data.error))
      else p?.resolve(data.results)
    }
  })
}

type Deps = {
  makeEngine?: () => Promise<OcrEngine>
  now?: () => number
  timeoutMs?: number
  loadTimeoutMs?: number
}

class OcrTimeout extends Error {}

async function within<T>(job: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new OcrTimeout('OCR timed out')), ms)
  })
  try {
    return await Promise.race([job, timeout])
  } finally {
    clearTimeout(timer)
  }
}

export function createRecognizer({
  makeEngine = makeWorkerEngine,
  now = () => performance.now(),
  timeoutMs = 30_000,
  // the first capture downloads (~20 MB with gzip) and compiles the models: allow a slow phone
  loadTimeoutMs = 120_000,
}: Deps = {}) {
  let engine: Promise<OcrEngine> | null = null
  let queue: Promise<unknown> = Promise.resolve()

  function getEngine() {
    if (!engine) {
      const loading: Promise<OcrEngine> = makeEngine().catch((e: unknown) => {
        // a failed start (offline) is retried on the next capture; a load abandoned earlier must
        // not drop the engine that replaced it
        if (engine === loading) engine = null
        throw e
      })
      engine = loading
    }
    return engine
  }

  async function run({ collectorRegion, nameRegion }: Regions): Promise<OcrResult> {
    const start = now()
    const e = await within(getEngine(), loadTimeoutMs)
    const [collector, name] = await within(e.predict([collectorRegion, nameRegion]), timeoutMs)
    const collectorText = linesOf(collector?.items ?? [])
    const nameText = linesOf(name?.items ?? [])
    const ms = Math.round(now() - start)
    if (import.meta.env.DEV) console.debug(`[ocr] ${ms} ms`, { collectorText, nameText })
    return { collectorText, nameText, ms }
  }

  // An engine that hangs or crashes (wasm abort, out of memory on iOS) is stopped and dropped, so
  // the next capture starts a fresh worker with a fresh wasm.
  async function guarded(regions: Regions): Promise<OcrResult> {
    try {
      return await run(regions)
    } catch (e) {
      const dead = engine
      engine = null
      dead?.then((d) => d.dispose()).catch(() => {})
      throw e
    }
  }

  /** Reads both regions with one PaddleOCR instance, created on first use and reused. */
  function recognizeRegions(regions: Regions, signal?: AbortSignal): Promise<OcrResult> {
    // One engine, one job at a time: overlapping captures wait their turn.
    // A capture whose screen closed while queued is skipped instead of costing seconds.
    const job = queue.then(() =>
      signal?.aborted
        ? Promise.reject(new DOMException('aborted', 'AbortError'))
        : guarded(regions),
    )
    queue = job.catch(() => {})
    return job
  }

  return { recognizeRegions }
}

export const recognizer = createRecognizer()
