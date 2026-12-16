const letters = (s: string) => (s.match(/\p{L}/gu) ?? []).length

/** The card name from OCR of the name bar: drops bar borders read as "[ | (" and stray lines. */
export function cleanName(ocrText: string): string {
  const lines = ocrText.split('\n').map((l) =>
    l
      .replace(/^[^\p{L}]+/u, '')
      .replace(/[^\p{L}!?]+$/u, '')
      .replace(/\s+/g, ' ')
      .trim(),
  )
  return lines.reduce((best, l) => (letters(l) > letters(best) ? l : best), '')
}
