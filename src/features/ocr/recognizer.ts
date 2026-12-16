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
 * left to right, so the footer reads "R 0242 / FDN·EN CAROLINE GARIBA" as printed. A piece joins a
 * line when its middle lies within that line's height.
 */
export function linesOf(items: OcrItem[]): string {
  const lines: { top: number; bottom: number; items: OcrItem[] }[] = []
  const byMiddle = items
    .filter((i) => i.score >= MIN_SCORE && i.text.trim())
    .sort((a, b) => top(a) + bottom(a) - (top(b) + bottom(b)))
  for (const item of byMiddle) {
    const middle = (top(item) + bottom(item)) / 2
    const line = lines.find((l) => middle >= l.top && middle <= l.bottom)
    if (line) {
      line.items.push(item)
      line.top = Math.min(line.top, top(item))
      line.bottom = Math.max(line.bottom, bottom(item))
    } else lines.push({ top: top(item), bottom: bottom(item), items: [item] })
  }
  return lines
    .map((l) =>
      l.items
        .sort((a, b) => left(a) - left(b))
        .map((i) => i.text.trim())
        .join(' '),
    )
    .join('\n')
}

/**
 * PP-OCRv5 mobile detection + the Latin recognition model (accents for Portuguese names), on ONNX
 * Runtime in WebAssembly. Models and runtime are served from our own origin (see vite.config.ts).
 * Single-threaded: threads need COOP/COEP headers, which GitHub Pages cannot send.
 */
async function makePaddleEngine(): Promise<OcrEngine> {
  const { PaddleOCR } = await import('@paddleocr/paddleocr-js')
  const base = new URL(`${import.meta.env.BASE_URL}ocr/`, location.href).href
  const model = (name: string) => ({ url: `${base}models/${name}.tar` })
  const ocr = await PaddleOCR.create({
    textDetectionModelName: 'PP-OCRv5_mobile_det',
    textDetectionModelAsset: model('PP-OCRv5_mobile_det'),
    textRecognitionModelName: 'latin_PP-OCRv5_mobile_rec',
    textRecognitionModelAsset: model('latin_PP-OCRv5_mobile_rec'),
    ortOptions: { backend: 'wasm', wasmPaths: `${base}ort/`, numThreads: 1 },
  })
  await ocr.initialize()
  return ocr
}

type Deps = {
  makeEngine?: () => Promise<OcrEngine>
  now?: () => number
  timeoutMs?: number
}

class OcrTimeout extends Error {}

export function createRecognizer({
  makeEngine = makePaddleEngine,
  now = () => performance.now(),
  // accuracy over speed: the first capture also downloads and compiles the models on a phone
  timeoutMs = 60_000,
}: Deps = {}) {
  let engine: Promise<OcrEngine> | null = null
  let queue: Promise<unknown> = Promise.resolve()

  function getEngine() {
    engine ??= makeEngine().catch((e: unknown) => {
      engine = null // a failed start (offline) is retried on the next capture
      throw e
    })
    return engine
  }

  async function run({ collectorRegion, nameRegion }: Regions): Promise<OcrResult> {
    const start = now()
    const e = await getEngine()
    const [collector, name] = await e.predict([collectorRegion, nameRegion])
    const collectorText = linesOf(collector?.items ?? [])
    const nameText = linesOf(name?.items ?? [])
    const ms = Math.round(now() - start)
    if (import.meta.env.DEV) console.debug(`[ocr] ${ms} ms`, { collectorText, nameText })
    return { collectorText, nameText, ms }
  }

  // An engine that crashes after start (wasm abort, out of memory on iOS) never settles its
  // promises; time the job out and drop the engine so the next capture starts a fresh one.
  async function guarded(regions: Regions): Promise<OcrResult> {
    let timer: ReturnType<typeof setTimeout> | undefined
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new OcrTimeout('OCR timed out')), timeoutMs)
    })
    try {
      return await Promise.race([run(regions), timeout])
    } catch (e) {
      const dead = engine
      engine = null
      dead?.then((d) => d.dispose()).catch(() => {})
      throw e
    } finally {
      clearTimeout(timer)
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
