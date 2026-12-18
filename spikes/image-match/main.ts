// Spike page (served by Vite, driven by run.mjs). Ranks every print of a card against a photo.
import { findCardQuad } from '../../src/features/camera/detectCard'
import { ready, type CV } from '../../src/features/camera/opencv'
import { warpCard } from '../../src/features/camera/warp'

type Pixels = { width: number; height: number; data: Uint8ClampedArray }
type Ref = {
  set: string
  number: string
  file: string
  illustration: string
  frame: string
  border: string
}
type Sig = { art: bigint; card: bigint; hist: unknown }

const W = 488 // Scryfall "normal" width
let cv: CV
// references to rank against (?refs=cache-small); the synthetic "photos" always come from the full-size cache/
const refDir = new URLSearchParams(location.search).get('refs') ?? 'cache'

async function load(url: string): Promise<Pixels> {
  const img = await createImageBitmap(await (await fetch(url)).blob())
  return toPixels(img, img.width, img.height)
}
function toPixels(src: CanvasImageSource, width: number, height: number): Pixels {
  const c = new OffscreenCanvas(width, height)
  const g = c.getContext('2d')!
  g.drawImage(src, 0, 0, width, height)
  return g.getImageData(0, 0, width, height)
}
const mat = (p: Pixels) => cv.matFromImageData(p as ImageData)

/** dHash: grey, shrink to 9×8 (area average), one bit per "left brighter than right". */
function dhash(rgba: any): bigint {
  const gray = new cv.Mat()
  const small = new cv.Mat()
  cv.cvtColor(rgba, gray, cv.COLOR_RGBA2GRAY)
  cv.resize(gray, small, new cv.Size(9, 8), 0, 0, cv.INTER_AREA)
  let h = 0n
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++)
      h = (h << 1n) | (small.ucharAt(y, x) > small.ucharAt(y, x + 1) ? 1n : 0n)
  gray.delete()
  small.delete()
  return h
}
const hamming = (a: bigint, b: bigint) => {
  let x = a ^ b
  let n = 0
  for (; x; x >>= 1n) n += Number(x & 1n)
  return n
}

/** Card image (any size, card edge to edge) → three signatures. */
function signature(card: Pixels): Sig {
  const src = mat(card)
  const norm = new cv.Mat()
  cv.resize(src, norm, new cv.Size(W, 680), 0, 0, cv.INTER_AREA)
  // art box of the 2015 frame, as a share of the card
  const art = norm.roi(
    new cv.Rect(
      Math.round(W * 0.08),
      Math.round(680 * 0.11),
      Math.round(W * 0.84),
      Math.round(680 * 0.44),
    ),
  )
  const rgb = new cv.Mat()
  const hsv = new cv.Mat()
  cv.cvtColor(norm, rgb, cv.COLOR_RGBA2RGB)
  cv.cvtColor(rgb, hsv, cv.COLOR_RGB2HSV)
  const hist = new cv.Mat()
  const vec = new cv.MatVector()
  vec.push_back(hsv)
  cv.calcHist(vec, [0, 1], new cv.Mat(), hist, [30, 32], [0, 180, 0, 256])
  cv.normalize(hist, hist, 1, 0, cv.NORM_L1)
  const sig = { art: dhash(art), card: dhash(norm), hist }
  ;[src, norm, art, rgb, hsv, vec].forEach((m) => m.delete())
  return sig
}

/** Bad phone camera: long side 640 px, blur σ=2, noise σ=10, JPEG q=40. Seeded: same output every run. */
async function degrade(p: Pixels): Promise<Pixels> {
  const s = Math.min(1, 640 / Math.max(p.width, p.height))
  const w = Math.round(p.width * s)
  const h = Math.round(p.height * s)
  const m = mat(p)
  const small = new cv.Mat()
  cv.resize(m, small, new cv.Size(w, h), 0, 0, cv.INTER_AREA)
  cv.GaussianBlur(small, small, new cv.Size(0, 0), 2)
  const data = new Uint8ClampedArray(small.data)
  m.delete()
  small.delete()
  let seed = 42
  const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32
  const gauss = () => Math.sqrt(-2 * Math.log(rand() || 1e-9)) * Math.cos(2 * Math.PI * rand())
  for (let i = 0; i < data.length; i += 4)
    for (let c = 0; c < 3; c++) data[i + c] = data[i + c]! + gauss() * 10
  const c = new OffscreenCanvas(w, h)
  c.getContext('2d')!.putImageData(new ImageData(data, w, h), 0, 0)
  const jpeg = await c.convertToBlob({ type: 'image/jpeg', quality: 0.4 })
  const img = await createImageBitmap(jpeg)
  return toPixels(img, w, h)
}

/** Synthetic "photo": the Scryfall image on a grey textured table with mild perspective, 1200×1600. */
function stage(card: Pixels): Pixels {
  const src = mat(card)
  const out = new cv.Mat(1600, 1200, cv.CV_8UC4, new cv.Scalar(110, 105, 95, 255))
  const from = cv.matFromArray(4, 1, cv.CV_32FC2, [
    0,
    0,
    card.width,
    0,
    card.width,
    card.height,
    0,
    card.height,
  ])
  const to = cv.matFromArray(
    4,
    1,
    cv.CV_32FC2,
    STAGED.flatMap((p) => [p.x, p.y]),
  )
  const M = cv.getPerspectiveTransform(from, to)
  cv.warpPerspective(src, out, M, new cv.Size(1200, 1600), cv.INTER_LINEAR, cv.BORDER_TRANSPARENT)
  const p = { width: 1200, height: 1600, data: new Uint8ClampedArray(out.data) }
  ;[src, out, from, to, M].forEach((m) => m.delete())
  return p
}

type Quad = NonNullable<ReturnType<typeof findCardQuad>>
/** Detected corners; when detection fails, `fallback` stands in for the person dragging the corners. */
function crop(photo: Pixels, fallback: Quad | null) {
  const found = findCardQuad(cv, photo)
  const quad = found ?? fallback
  const card = quad ? warpCard(photo, quad, { width: W, margin: 0 }).image : photo
  return { card, found: !!found, quad }
}
const STAGED: Quad = [
  { x: 240, y: 300 },
  { x: 930, y: 260 },
  { x: 980, y: 1250 },
  { x: 200, y: 1290 },
]

function rank(sig: Sig, refs: { ref: Ref; sig: Sig }[]) {
  const by = (score: (r: Sig) => number) =>
    refs.map((r) => ({ ref: r.ref, d: score(r.sig) })).sort((a, b) => a.d - b.d)
  return {
    A: by((r) => hamming(sig.art, r.art)),
    B: by((r) => hamming(sig.card, r.card)),
    C: by((r) => cv.compareHist(sig.hist, r.hist, cv.HISTCMP_BHATTACHARYYA)),
  }
}

function toDataUrl(p: Pixels): Promise<string> {
  const c = new OffscreenCanvas(p.width, p.height)
  c.getContext('2d')!.putImageData(
    new ImageData(new Uint8ClampedArray(p.data), p.width, p.height),
    0,
    0,
  )
  return c.convertToBlob({ type: 'image/png' }).then(
    (b) =>
      new Promise((r) => {
        const f = new FileReader()
        f.onload = () => r(f.result as string)
        f.readAsDataURL(b)
      }),
  )
}

type Case = {
  card: string
  photo?: string
  synthetic?: string
  expected: { set: string; number: string }[]
}
;(window as any).runSpike = async (cases: Case[]) => {
  cv = await ready()
  const index: Record<string, Ref[]> = await (await fetch(`./${refDir}/refs.json`)).json()
  const refSigs: Record<string, { ref: Ref; sig: Sig }[]> = {}
  let sigMs = 0
  let sigN = 0
  for (const [name, refs] of Object.entries(index)) {
    refSigs[name] = []
    for (const ref of refs) {
      const px = await load(`./${refDir}/${ref.file}`)
      const t = performance.now()
      refSigs[name].push({ ref, sig: signature(px) })
      sigMs += performance.now() - t
      sigN++
    }
  }
  const results = []
  for (const c of cases) {
    const raw = c.photo ? await load(c.photo) : stage(await load(`./cache/${c.synthetic}`))
    let fallback: Quad | null = c.photo ? null : STAGED
    for (const degraded of [false, true]) {
      const photo = degraded ? await degrade(raw) : raw
      const k = photo.width / raw.width
      const t = performance.now()
      const { card, found, quad } = crop(
        photo,
        fallback && (fallback.map((p) => ({ x: p.x * k, y: p.y * k })) as Quad),
      )
      if (!degraded) fallback = quad
      const ranked = rank(signature(card), refSigs[c.card]!)
      const ms = performance.now() - t
      const isExpected = (r: Ref) =>
        c.expected.some((e) => e.set === r.set && e.number === r.number)
      const art = index[c.card]!.find(isExpected)!.illustration
      const summary = Object.fromEntries(
        Object.entries(ranked).map(([k, list]) => {
          const exact = list.findIndex((x) => isExpected(x.ref)) + 1
          const artRank = list.findIndex((x) => x.ref.illustration === art) + 1
          // margin: best wrong-art distance minus best right-art distance (>0 = right art wins)
          const right = list.find((x) => x.ref.illustration === art)!.d
          const wrong = list.find((x) => x.ref.illustration !== art)?.d ?? NaN
          const top = list
            .slice(0, 3)
            .map((x) => `${x.ref.set} ${x.ref.number} (${+x.d.toFixed(3)})`)
          return [k, { exact, artRank, margin: +(wrong - right).toFixed(3), top }]
        }),
      )
      results.push({
        card: c.card,
        source: c.photo ?? c.synthetic,
        degraded,
        found,
        ms: Math.round(ms),
        sameArtPrints: index[c.card]!.filter((r) => r.illustration === art).length,
        ...summary,
        warp: c.photo ? await toDataUrl(card) : undefined,
      })
    }
  }
  return { sigMsPerImage: +(sigMs / sigN).toFixed(2), refs: sigN, results }
}
;(window as any).spikeReady = true
