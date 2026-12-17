const BACK = /back|rear|traseir|environment/i
// Secondary lenses: an ultra-wide focuses poorly up close and bends the card's edges, and a speck
// on one lens's sensor shows only through that lens.
const SECONDARY = /ultra|tele|macro|depth|infrared|dual|dupla|triple|tripla/i

/**
 * The phone's main back camera, when the browser lists several: asking for "environment" lets the
 * browser open any of them, sometimes the 0.5× ultra-wide. Null when it cannot tell (no labels yet,
 * or no camera says it faces back): the browser's choice stays.
 */
export function mainBackCamera(devices: MediaDeviceInfo[]): string | null {
  const back = devices.filter((d) => d.kind === 'videoinput' && BACK.test(d.label))
  // Android names cameras "camera2 <id>, facing back": id 0 is the main one by convention.
  const androidId = (d: MediaDeviceInfo) => Number(/camera2? (\d+)/i.exec(d.label)?.[1] ?? NaN)
  const numbered = back.filter((d) => !Number.isNaN(androidId(d)))
  if (numbered.length)
    return numbered.reduce((a, b) => (androidId(b) < androidId(a) ? b : a)).deviceId
  // The plain lens has the shortest name in any language ("Back Camera", "Câmera Traseira").
  const words = (d: MediaDeviceInfo) => d.label.trim().split(/\s+/).length
  const main = back.filter((d) => !SECONDARY.test(d.label)).sort((a, b) => words(a) - words(b))
  return main[0]?.deviceId ?? null
}

export const CONSTRAINTS: MediaStreamConstraints = {
  video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
  audio: false,
}

const isDenied = (e: unknown) =>
  e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError')
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))

// The main lens, once found: later opens (after "Voltar", a retry) go straight to it.
let chosenCamera: string | null = null
/** For tests: a page that has not opened the camera yet. */
export const forgetChosenCamera = () => {
  chosenCamera = null
}

// A camera just stopped may still be held by the driver for a moment: try once more after a pause.
async function openCamera(deviceId: string): Promise<MediaStream> {
  const video = { ...(CONSTRAINTS.video as MediaTrackConstraints), deviceId: { exact: deviceId } }
  const open = () => navigator.mediaDevices.getUserMedia({ video, audio: false })
  try {
    return await open()
  } catch (e) {
    if (isDenied(e)) throw e
    await pause(250)
    return open()
  }
}

/**
 * The back camera, switched to the main lens when the browser opened another one (often the 0.5×
 * ultra-wide: blurry up close, bent edges, and a speck on its sensor showed through it on a real
 * phone). Device names are only listed once access is granted, so the first stream comes first.
 * Many phones cannot run two back cameras at once: the first one stops before the main one opens,
 * and the browser's choice comes back if the main one fails.
 */
export async function openBackCamera(): Promise<MediaStream> {
  const media = navigator.mediaDevices
  if (chosenCamera) {
    try {
      return await openCamera(chosenCamera)
    } catch (e) {
      if (isDenied(e)) throw e
      chosenCamera = null // gone (another app holds it?): choose again
    }
  }
  const first = await media.getUserMedia(CONSTRAINTS)
  const main = await media
    .enumerateDevices?.()
    .then(mainBackCamera)
    .catch(() => null)
  if (!main) return first
  if (main === first.getVideoTracks()[0]?.getSettings?.().deviceId) {
    chosenCamera = main
    return first
  }
  first.getTracks().forEach((t) => t.stop())
  try {
    const stream = await openCamera(main)
    chosenCamera = main
    return stream
  } catch (e) {
    if (isDenied(e)) throw e
    return media.getUserMedia(CONSTRAINTS)
  }
}
