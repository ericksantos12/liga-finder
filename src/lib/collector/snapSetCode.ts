// Characters the footer OCR mixes up: swapping within a group costs half a normal edit.
const LOOKALIKES = ['od0q', 'il1t', 's5', 'b8', 'uv', 'z2', 'g6']
const lookalike = (a: string, b: string) => LOOKALIKES.some((g) => g.includes(a) && g.includes(b))

// Edit distance where a lookalike swap costs 0.5 and any other edit 1.
function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      const swap = a[i - 1] === b[j - 1] ? 0 : lookalike(a[i - 1]!, b[j - 1]!) ? 0.5 : 1
      row[j] = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + swap)
    }
    prev = row
  }
  return prev[b.length]!
}

// One lookalike swap plus one extra or missing letter ("foun" for "fdn"), no more.
const MAX_DISTANCE = 1.5

/**
 * The known set code a footer read stands for: itself when known, else the single closest known
 * code ("fon" → "fdn"). Null when nothing is close, or two codes are equally close.
 */
export function snapSetCode(
  read: string,
  known: ReadonlySet<string>,
): { set: string; corrected: boolean } | null {
  if (known.has(read)) return { set: read, corrected: false }
  let best: string | null = null
  let bestDistance = Infinity
  let tie = false
  for (const code of known) {
    const d = distance(read, code)
    if (d < bestDistance) [best, bestDistance, tie] = [code, d, false]
    else if (d === bestDistance) tie = true
  }
  return best && !tie && bestDistance <= MAX_DISTANCE ? { set: best, corrected: true } : null
}
