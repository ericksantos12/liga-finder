import { binarize } from './preprocess'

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
  })
}

/** Scales small crops ×2–3 and binarizes them on a canvas. */
async function prepareRegion(blob: Blob): Promise<HTMLCanvasElement> {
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
  pixels.data.set(binarize(pixels).data)
  ctx.putImageData(pixels, 0, 0)
  return canvas
}

type Deps = {
  makeWorker?: () => Promise<OcrWorker>
  prepare?: (blob: Blob) => Promise<HTMLCanvasElement>
  now?: () => number
}

export function createRecognizer({
  makeWorker = makeTesseractWorker,
  prepare = prepareRegion,
  now = () => performance.now(),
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
    const [collector, name] = await Promise.all([prepare(collectorRegion), prepare(nameRegion)])
    // rotateAuto straightens small tilts, so a crooked photo still reads (F5 option 1).
    await w.setParameters({
      tessedit_pageseg_mode: SINGLE_BLOCK,
      tessedit_char_whitelist: COLLECTOR_WHITELIST,
    })
    const collectorText = (await w.recognize(collector, { rotateAuto: true })).data.text
    await w.setParameters({ tessedit_pageseg_mode: SINGLE_BLOCK, tessedit_char_whitelist: '' })
    const nameText = (await w.recognize(name, { rotateAuto: true })).data.text
    const ms = Math.round(now() - start)
    if (import.meta.env.DEV) console.debug(`[ocr] ${ms} ms`, { collectorText, nameText })
    return { collectorText, nameText, ms }
  }

  /** Reads both regions; one tesseract worker, created on first use and reused. */
  function recognizeRegions(regions: Regions): Promise<OcrResult> {
    // One worker, one parameter set at a time: overlapping captures wait their turn.
    const job = queue.then(() => run(regions))
    queue = job.catch(() => {})
    return job
  }

  return { recognizeRegions }
}

export const recognizer = createRecognizer()
