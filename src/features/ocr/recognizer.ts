import { parseCollectorLine } from '../../lib/collector'
import { binarize, binarizeLightText } from './preprocess'

/** The subset of a tesseract.js worker this module uses. */
export interface OcrWorker {
  setParameters(params: Record<string, string>): Promise<unknown>
  recognize(
    image: HTMLCanvasElement,
    options?: { rotateAuto?: boolean },
  ): Promise<{ data: { text: string } }>
  terminate(): Promise<unknown>
}

export type Regions = { collectorRegion: Blob; nameRegion: Blob }
export type OcrResult = { collectorText: string; nameText: string; ms: number }

export const COLLECTOR_WHITELIST = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/•·★☆ '
const SINGLE_BLOCK = '6'

/** Language data, worker and core are served from our own origin (cached by the SW in F8). */
async function makeTesseractWorker(): Promise<OcrWorker> {
  const { createWorker, OEM } = await import('tesseract.js')
  const base = new URL(`${import.meta.env.BASE_URL}ocr/`, location.href).href
  return createWorker(['eng', 'por'], OEM.LSTM_ONLY, {
    workerPath: `${base}worker.min.js`,
    corePath: `${base}core`,
    langPath: `${base}lang`,
    gzip: true,
    workerBlobURL: false,
    // Pages shares one origin across projects: keep our IndexedDB keys apart and versioned.
    cachePath: 'liga-finder/ocr/4.0.0_best_int',
    // Failures already reject the job; the default handler would also throw them uncaught.
    errorHandler: () => {},
  })
}

// A misread footer still parses ("CAO 4"); a real one carries the language ("FDN • EN") or, before
// 2015, a number with its set total and no set code ("87/249").
const looksLikeFooter = (text: string) => {
  const c = parseCollectorLine(text)
  return !!c && (!!c.lang || !c.set)
}

/** Scales small crops ×2–3 and binarizes them on a canvas. */
async function prepareRegion(blob: Blob, footer = false): Promise<HTMLCanvasElement> {
  const image = await createImageBitmap(blob)
  const scale = Math.min(3, Math.max(1, 1600 / image.width))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height)
  pixels.data.set((footer ? binarizeLightText : binarize)(pixels).data)
  ctx.putImageData(pixels, 0, 0)
  return canvas
}

type Deps = {
  makeWorker?: () => Promise<OcrWorker>
  prepare?: (blob: Blob, footer?: boolean) => Promise<HTMLCanvasElement>
  now?: () => number
  timeoutMs?: number
}

class OcrTimeout extends Error {}

export function createRecognizer({
  makeWorker = makeTesseractWorker,
  prepare = prepareRegion,
  now = () => performance.now(),
  timeoutMs = 20_000,
}: Deps = {}) {
  let worker: Promise<OcrWorker> | null = null
  let queue: Promise<unknown> = Promise.resolve()

  function getWorker() {
    worker ??= makeWorker().catch((e: unknown) => {
      worker = null // a failed start (offline) is retried on the next capture
      throw e
    })
    return worker
  }

  async function run({ collectorRegion, nameRegion }: Regions): Promise<OcrResult> {
    const start = now()
    const w = await getWorker()
    const [collector, name] = await Promise.all([
      prepare(collectorRegion, true),
      prepare(nameRegion),
    ])
    // rotateAuto straightens small tilts, so a crooked photo still reads (F5 option 1).
    await w.setParameters({
      tessedit_pageseg_mode: SINGLE_BLOCK,
      tessedit_char_whitelist: COLLECTOR_WHITELIST,
    })
    let collectorText = (await w.recognize(collector, { rotateAuto: true })).data.text
    if (!looksLikeFooter(collectorText)) {
      // Not the usual light-on-black footer (or a footer too sharp for the local threshold): retry
      // with the global threshold. Costs a second pass only when the first read has no full footer.
      const plain = await prepare(collectorRegion)
      const retry = (await w.recognize(plain, { rotateAuto: true })).data.text
      const firstParses = !!parseCollectorLine(collectorText)
      if (looksLikeFooter(retry) || (!firstParses && parseCollectorLine(retry)))
        collectorText = retry
    }
    await w.setParameters({ tessedit_pageseg_mode: SINGLE_BLOCK, tessedit_char_whitelist: '' })
    const nameText = (await w.recognize(name, { rotateAuto: true })).data.text
    const ms = Math.round(now() - start)
    if (import.meta.env.DEV) console.debug(`[ocr] ${ms} ms`, { collectorText, nameText })
    return { collectorText, nameText, ms }
  }

  // A worker that crashes after start (wasm abort, out of memory on iOS) never settles its
  // promises; time the job out and drop the worker so the next capture starts a fresh one.
  async function guarded(regions: Regions): Promise<OcrResult> {
    let timer: ReturnType<typeof setTimeout> | undefined
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new OcrTimeout('OCR timed out')), timeoutMs)
    })
    try {
      return await Promise.race([run(regions), timeout])
    } catch (e) {
      const dead = worker
      worker = null
      dead?.then((w) => w.terminate()).catch(() => {})
      throw e
    } finally {
      clearTimeout(timer)
    }
  }

  /** Reads both regions; one tesseract worker, created on first use and reused. */
  function recognizeRegions(regions: Regions, signal?: AbortSignal): Promise<OcrResult> {
    // One worker, one parameter set at a time: overlapping captures wait their turn.
    // A capture whose screen closed while queued is skipped instead of costing ~2 s.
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
