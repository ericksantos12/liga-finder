export type CollectorInfo = {
  /** Lowercase set code (Scryfall style), e.g. "mom". */
  set: string
  /** Collector number without leading zeros. Letter suffix kept ("123a"); star dropped. */
  number: string
  /** Lowercase 2-letter language code, when present and recognized. */
  lang?: string
  /** 'low' when OCR characters were corrected or the set token was ambiguous. */
  confidence: 'high' | 'low'
}

const NOISE_PATTERNS = [
  /[™©®][^\n]*/g,
  /illus\.?[^\n]*/gi,
  /(?:\b\d{4}\s*)?wizards(?:\s+of\s+the\s+coast)?/gi,
]

const LANGS = new Set(['EN', 'ES', 'FR', 'DE', 'IT', 'PT', 'JP', 'KO', 'RU', 'CS', 'CT', 'PH'])
const STOP_WORDS = new Set(['THE', 'ALL', 'ART', 'LLC', 'INC', 'AND'])
const OCR_DIGITS: Record<string, string> = { O: '0', I: '1', l: '1', S: '5' }

const NUMBER_RE = /(?<![A-Za-z0-9])([0-9OISl]{1,4})([a-z★☆])?(?![A-Za-z0-9])/g
const SET_RE = /(?<![A-Za-z0-9])[A-Z0-9]{3,5}(?![A-Za-z0-9])/g
const LANG_RE = /^\s*[•·.\-–]?\s*([A-Z]{2})(?![A-Za-z])/

function isSetCandidate(token: string): boolean {
  if (!/[A-Z]/.test(token) || STOP_WORDS.has(token)) return false
  // Tokens made only of digit-like characters (e.g. "O123") are numbers, not sets.
  return !(/\d/.test(token) && /^[0-9OIS]+$/.test(token))
}

function parseNumber(text: string): { number: string; corrected: boolean } | null {
  for (const match of text.matchAll(NUMBER_RE)) {
    const raw = match[1] as string
    if (!/\d/.test(raw)) continue
    const fixed = raw.replace(/[OISl]/g, (c) => OCR_DIGITS[c] as string)
    const suffix = match[2] && match[2] >= 'a' && match[2] <= 'z' ? match[2] : ''
    return { number: fixed.replace(/^0+(?=\d)/, '') + suffix, corrected: fixed !== raw }
  }
  return null
}

function parseSet(text: string): { set: string; lang?: string; ambiguous: boolean } | null {
  const candidates = [...text.matchAll(SET_RE)].filter((m) => isSetCandidate(m[0]))
  const first = candidates[0]
  if (!first) return null
  for (const candidate of candidates) {
    const lang = LANG_RE.exec(text.slice(candidate.index + candidate[0].length))?.[1]
    if (lang && LANGS.has(lang)) {
      return {
        set: candidate[0].toLowerCase(),
        lang: lang.toLowerCase(),
        ambiguous: candidates.length > 1,
      }
    }
  }
  return { set: first[0].toLowerCase(), ambiguous: candidates.length > 1 }
}

/**
 * Extracts set, collector number and language from the OCR text of the
 * bottom-left collector line of a Magic card (M20+ layout).
 * Returns null when no set + number pair can be found.
 */
export function parseCollectorLine(ocrText: string): CollectorInfo | null {
  const text = NOISE_PATTERNS.reduce((acc, re) => acc.replace(re, ' '), ocrText)
  // OCR sometimes returns the line in lower or mixed case ("mom • pt"). Retry
  // upper-cased, always with low confidence since the casing was guessed.
  return parseCleaned(text, false) ?? parseCleaned(text.toUpperCase(), true)
}

function parseCleaned(text: string, caseFixed: boolean): CollectorInfo | null {
  const number = parseNumber(text)
  const set = parseSet(text)
  if (!number || !set) return null
  return {
    set: set.set,
    number: number.number,
    ...(set.lang ? { lang: set.lang } : {}),
    confidence: caseFixed || number.corrected || set.ambiguous ? 'low' : 'high',
  }
}
