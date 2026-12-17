const BACK = /back|rear|traseir|environment/i
// Secondary lenses: an ultra-wide focuses poorly up close and bends the card's edges, and a speck
// on one lens's sensor shows only through that lens.
const SECONDARY = /ultra|tele|macro|depth|infrared/i

/**
 * The phone's main back camera, when the browser lists several: asking for "environment" lets the
 * browser open any of them, sometimes the 0.5× ultra-wide. Null when it cannot tell (no labels yet,
 * or no camera says it faces back): the browser's choice stays.
 */
export function mainBackCamera(devices: MediaDeviceInfo[]): string | null {
  const back = devices.filter((d) => d.kind === 'videoinput' && BACK.test(d.label))
  // Android names cameras "camera2 <id>, facing back": id 0 is the main one by convention.
  const androidId = (d: MediaDeviceInfo) => Number(/camera2? (\d+)/.exec(d.label)?.[1] ?? NaN)
  const numbered = back.filter((d) => !Number.isNaN(androidId(d)))
  if (numbered.length)
    return numbered.reduce((a, b) => (androidId(b) < androidId(a) ? b : a)).deviceId
  const main = back.filter((d) => !SECONDARY.test(d.label))
  return (main.find((d) => /^back camera$/i.test(d.label)) ?? main[0])?.deviceId ?? null
}
