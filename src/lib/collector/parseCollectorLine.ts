export type CollectorInfo = {
  /**
   * Lowercase set code (Scryfall style), e.g. "mom". Missing on cards printed before 2015 (M11:
   * "… Wizards of the Coast LLC 87/249"), whose footer shows only the set symbol: F6 then finds the
   * printing by name and number.
   */
  set?: string
  /** Collector number without leading zeros. Letter suffix kept ("123a"); star dropped. */
  number: string
  /** Lowercase 2-letter language code, when present and recognized. */
  lang?: string
  /** 'low' when OCR characters were corrected or the set token was ambiguous. */
  confidence: 'high' | 'low'
}

const NOISE_PATTERNS = [
  // the copyright line, without what may follow it on older cards ("… LLC 87/249")
  /[™©®]/g,
  /illus\.?[^\n]*/gi,
  /(?:\b(?:19|20)\d{2}\s*[–-]?\s*)?(?:\b(?:19|20)\d{2}\s*)?wizards(?:\s+of\s+the\s+coast)?(?:,?\s*(?:llc|inc)\b\.?)?/gi,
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
 * Extracts set, collector number and language from the OCR text of a Magic card's footer:
 * "0123 R / MOM • PT" (M15 on) or, on older cards with no set code, "87/249" alone.
 * Returns null when neither is found.
 */
export function parseCollectorLine(ocrText: string): CollectorInfo | null {
  const text = NOISE_PATTERNS.reduce((acc, re) => acc.replace(re, ' '), ocrText)
  // OCR sometimes returns the line in lower or mixed case ("mom • pt"). Retry
  // upper-cased, always with low confidence since the casing was guessed.
  const read = parseCleaned(text, false) ?? parseCleaned(text.toUpperCase(), true)
  if (read?.lang) return read
  // No "SET • LANG" found: the separator may have been lost, gluing set, language and artist.
  const split = parseCleaned(unglue(text), true)
  return split?.lang ? split : read
}

// "FDNENIOHANNES": a 3–4 character set code glued to a language code (and maybe the artist).
const GLUED_RE = new RegExp(
  `^(\\s*[A-Z0-9]{3,4})(${[...LANGS].join('|')})(?=[A-Z]*(?![A-Za-z0-9]))`,
)
const NUMBER_LINE_RE = /(?<![A-Z0-9])\d{3,4}(?![A-Z0-9])/

// Splits a glued set and language only at the start of the line right under the number line, where
// the footer prints them: elsewhere "TOKEN" or "GREEN" are words, not "TOK • EN".
function unglue(text: string): string {
  const lines = text.toUpperCase().split('\n')
  return lines
    .map((line, i) => {
      const above = lines
        .slice(0, i)
        .reverse()
        .find((l) => l.trim())
      return above && NUMBER_LINE_RE.test(above) ? line.replace(GLUED_RE, '$1 • $2 ') : line
    })
    .join('\n')
}

// The footer is the number line over "SET • LANG": when that pair is there, read only it, so stray
// digits OCR picks up around the footer (art, text box, sleeve) are not taken for the number.
function footerPair(text: string): string {
  const lines = text.split('\n').filter((l) => l.trim()) // OCR may leave a blank line between
  // from the bottom: the footer ends the crop, text-box words ("EXILE IT") sit above it
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]!
    const pair = lines.slice(Math.max(0, i - 1), i + 1).join('\n')
    if (parseSet(line)?.lang && parseNumber(pair)) return pair
  }
  return text
}

// "87/249": a number with its set total, the only footer data on cards before 2015.
// Last on its line (it ends the copyright line) and a total of 20 or more: "10/10" is a power.
const NUMBER_OF_TOTAL_RE = /(?<![A-Za-z0-9])[0-9OISl]{1,4}\/([0-9OISl]{2,4})[^\S\n]*$/m

function parseCleaned(fullText: string, caseFixed: boolean): CollectorInfo | null {
  const text = footerPair(fullText)
  const number = parseNumber(text)
  if (!number) return null
  const set = parseSet(text)
  const paired = text !== fullText || !!set?.lang
  const numberOfTotal = NUMBER_OF_TOTAL_RE.exec(fullText)
  const total = Number(numberOfTotal?.[1]?.replace(/[OISl]/g, (c) => OCR_DIGITS[c] as string))
  // a set code on the line below ("104/309 R / C17 EH", language misread) means an M15+ footer
  const setBelow =
    numberOfTotal && parseSet(fullText.slice(numberOfTotal.index).split('\n')[1] ?? '')
  if (!paired && numberOfTotal && total >= 20 && !setBelow) {
    // no "SET • LANG": an older card, whose stray words ("ERIC" from the artist) are no set code
    const n = parseNumber(numberOfTotal[0])!
    return { number: n.number, confidence: 'low' }
  }
  if (!set) return null
  return {
    set: set.set,
    number: number.number,
    ...(set.lang ? { lang: set.lang } : {}),
    // other set-like tokens anywhere in the text still make the set ambiguous (F3 spec)
    confidence:
      caseFixed || number.corrected || set.ambiguous || parseSet(fullText)?.ambiguous
        ? 'low'
        : 'high',
  }
}
