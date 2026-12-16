/// <reference lib="webworker" />
// Runs PaddleOCR off the main thread, so the screen stays responsive while a card is read and a
// stuck read can be stopped by terminating this worker (a fresh one starts with a fresh wasm).
// The SDK's own worker mode is not used: it ships its own ONNX Runtime 1.24 and OpenCV 4.10,
// out of step with the runtime we serve and the OpenCV the card detection already loads.
import { PaddleOCR } from '@paddleocr/paddleocr-js'
import { ready } from '../camera/opencv'

export type WorkerRequest = { id: number; images: ImageData[] }
export type WorkerResponse =
  | { ready: true }
  | { ready: false; error: string }
  | { id: number; results: { items: { poly: number[][]; text: string; score: number }[] }[] }
  | { id: number; error: string }

const base = new URL(`${import.meta.env.BASE_URL}ocr/`, self.location.href).href
const model = (name: string) => ({ url: `${base}models/${name}.tar` })

// PP-OCRv5 mobile detection + the Latin recognition model (accents for Portuguese names), on ONNX
// Runtime in WebAssembly, one thread (threads need COOP/COEP headers, which GitHub Pages cannot send).
const ocr = PaddleOCR.create({
  textDetectionModelName: 'PP-OCRv5_mobile_det',
  textDetectionModelAsset: model('PP-OCRv5_mobile_det'),
  textRecognitionModelName: 'latin_PP-OCRv5_mobile_rec',
  textRecognitionModelAsset: model('latin_PP-OCRv5_mobile_rec'),
  ortOptions: { backend: 'wasm', wasmPaths: `${base}ort/`, numThreads: 1 },
})

// Tells the page when the models are loaded (or failed to), so loading has its own time limit.
ocr.then(
  () => self.postMessage({ ready: true } satisfies WorkerResponse),
  (e: unknown) => self.postMessage({ ready: false, error: String(e) } satisfies WorkerResponse),
)

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  const mats: { delete(): void }[] = []
  try {
    const engine = await ocr
    const cv = await ready()
    // the SDK would decode a Blob with a DOM canvas, which a worker lacks: the page sends pixels
    for (const image of data.images) mats.push(cv.matFromImageData(image))
    const results = await engine.predict(mats as never)
    self.postMessage({
      id: data.id,
      results: results.map((r) => ({
        items: r.items.map(({ poly, text, score }) => ({ poly, text, score })),
      })),
    } satisfies WorkerResponse)
  } catch (e) {
    self.postMessage({ id: data.id, error: String(e) } satisfies WorkerResponse)
  } finally {
    for (const m of mats) m.delete()
  }
}
