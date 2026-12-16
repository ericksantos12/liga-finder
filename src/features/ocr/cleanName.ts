const letters = (s: string) => (s.match(/\p{L}/gu) ?? []).length

// A closing ")" or '"' is part of the name only when it closes something; else it is a border.
function dropUnbalancedEnd(l: string): string {
  const quotes = (l.match(/"/g) ?? []).length
  if ((l.endsWith(')') && !l.includes('(')) || (l.endsWith('"') && quotes % 2 === 1))
    return l.slice(0, -1).trimEnd()
  return l
}

/** The card name from OCR of the name bar: drops bar borders read as "[ | (" and stray lines. */
export function cleanName(ocrText: string): string {
  const lines = ocrText
    .normalize('NFC')
    .split('\n')
    .map((l) =>
      l
        // Only frame-border look-alikes go at the start: "+2 Mace" keeps its "+2".
        .replace(/^[\s[\]|(){}<>~=_—–\-\\/.,:;'"`]+/u, '')
        .replace(/[^\p{L}\p{M}!?)"]+$/u, '')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .map(dropUnbalancedEnd)
  return lines.reduce((best, l) => (letters(l) > letters(best) ? l : best), '')
}
