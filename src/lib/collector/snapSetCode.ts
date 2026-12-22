import { SET_CODES } from './set-codes'

// Characters the footer OCR mixes up: swapping within a group costs half a normal edit.
const LOOKALIKES = ['od0q', 'il1t', 's5', 'b8', 'uv', 'z2', 'g6']
const lookalike = (a: string, b: string) => LOOKALIKES.some((g) => g.includes(a) && g.includes(b))

/** Edit distance where a lookalike swap costs 0.5 and any other edit 1. */
export function editDistance(a: string, b: string): number {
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

// Codes are short: a 3-letter read may only differ by one lookalike swap ("fon" → "fdn"); a
// longer one may also have one extra or missing letter ("foun" → "fdn"). Plain swaps ("man" →
// "mat") are guesses, not corrections.
const maxDistance = (read: string) => (read.length <= 3 ? 0.5 : 1.5)
// The winner must be clearly closer than the runner-up.
const MARGIN = 0.5

/**
 * The set code a footer read stands for: itself when it is a real code, else the single closest
 * real code ("fon" → "fdn"). Null when nothing is close enough or two codes are about as close.
 */
export function snapSetCode(
  read: string,
  known: ReadonlySet<string> = SET_CODES,
): { set: string; corrected: boolean } | null {
  if (known.has(read)) return { set: read, corrected: false }
  let best: string | null = null
  let bestDistance = Infinity
  let second = Infinity
  for (const code of known) {
    const d = editDistance(read, code)
    if (d < bestDistance) [best, bestDistance, second] = [code, d, bestDistance]
    else if (d < second) second = d
  }
  return best && bestDistance <= maxDistance(read) && second - bestDistance >= MARGIN
    ? { set: best, corrected: true }
    : null
}
