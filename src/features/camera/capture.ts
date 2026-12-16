import { cropRegions, type Rect, type Size } from './crop'

export type Capture = { full: Blob; collectorRegion: Blob; nameRegion: Blob }

function toBlob(source: CanvasImageSource, r: Rect): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = r.width
  canvas.height = r.height
  canvas.getContext('2d')?.drawImage(source, r.x, r.y, r.width, r.height, 0, 0, r.width, r.height)
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('empty capture'))), 'image/jpeg', 0.92),
  )
}

/** Cuts the card, its collector line and its name bar out of a frame (video or photo). */
export async function cropToBlobs(
  source: CanvasImageSource,
  frame: Size,
  card: Rect,
): Promise<Capture> {
  const r = cropRegions(frame, card)
  const [full, collectorRegion, nameRegion] = await Promise.all([
    toBlob(source, r.full),
    toBlob(source, r.collector),
    toBlob(source, r.name),
  ])
  return { full, collectorRegion, nameRegion }
}
