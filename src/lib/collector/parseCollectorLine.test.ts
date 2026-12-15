import { describe, expect, it } from 'vitest'
import { parseCollectorLine } from './index'

type Expected = {
  set: string
  number: string
  lang?: string
  confidence: 'high' | 'low'
} | null

const cases: ReadonlyArray<readonly [string, string, Expected]> = [
  [
    'clean two-line M20+ layout',
    '0123 R\nMOM • PT',
    { set: 'mom', number: '123', lang: 'pt', confidence: 'high' },
  ],
  [
    'number with /total',
    '123/281 C\nMH3 • EN',
    { set: 'mh3', number: '123', lang: 'en', confidence: 'high' },
  ],
  [
    'padded /total',
    '0123/0281 R\nMOM • JP',
    { set: 'mom', number: '123', lang: 'jp', confidence: 'high' },
  ],
  [
    'leading zeros, uncommon',
    '0045 U\nMH3 • EN',
    { set: 'mh3', number: '45', lang: 'en', confidence: 'high' },
  ],
  [
    'mythic rarity',
    '0001 M\nLTR • EN',
    { set: 'ltr', number: '1', lang: 'en', confidence: 'high' },
  ],
  [
    'land rarity',
    '0277 L\nMKM • ES',
    { set: 'mkm', number: '277', lang: 'es', confidence: 'high' },
  ],
  [
    'token rarity',
    '0012 T\nMOM • EN',
    { set: 'mom', number: '12', lang: 'en', confidence: 'high' },
  ],
  [
    '4-letter set',
    '0050 C\nPLST • EN',
    { set: 'plst', number: '50', lang: 'en', confidence: 'high' },
  ],
  [
    'set starting with a digit',
    '0050 C\n2X2 • EN',
    { set: '2x2', number: '50', lang: 'en', confidence: 'high' },
  ],
  [
    'set with trailing letter after digits',
    '0123 C\n10E • EN',
    { set: '10e', number: '123', lang: 'en', confidence: 'high' },
  ],
  [
    'promo set code',
    '0200 R\nSPG • EN',
    { set: 'spg', number: '200', lang: 'en', confidence: 'high' },
  ],
  [
    'both tokens on one line',
    '0123 R MOM • PT',
    { set: 'mom', number: '123', lang: 'pt', confidence: 'high' },
  ],
  [
    'no bullet separator',
    '0123 R MOM PT',
    { set: 'mom', number: '123', lang: 'pt', confidence: 'high' },
  ],
  [
    'hyphen separator',
    '0123 R\nMOM - PT',
    { set: 'mom', number: '123', lang: 'pt', confidence: 'high' },
  ],
  [
    'middle dot separator',
    '0123 R\nMOM · PT',
    { set: 'mom', number: '123', lang: 'pt', confidence: 'high' },
  ],
  [
    'foil star (filled)',
    '0123 R\nMOM • PT ★',
    { set: 'mom', number: '123', lang: 'pt', confidence: 'high' },
  ],
  [
    'foil star (outline)',
    '0123 R\nMOM • PT ☆',
    { set: 'mom', number: '123', lang: 'pt', confidence: 'high' },
  ],
  [
    'star suffix dropped',
    '0123★ R\nMOM • EN',
    { set: 'mom', number: '123', lang: 'en', confidence: 'high' },
  ],
  [
    'letter suffix kept',
    '0123a R\nMOM • EN',
    { set: 'mom', number: '123a', lang: 'en', confidence: 'high' },
  ],
  [
    'extra whitespace',
    '  0123   R  \n  MOM  •  PT  ',
    { set: 'mom', number: '123', lang: 'pt', confidence: 'high' },
  ],
  [
    'CRLF line endings',
    '0123 R\r\nMOM • PT\r\n',
    { set: 'mom', number: '123', lang: 'pt', confidence: 'high' },
  ],
  ['zero number', '0000 R\nMOM • EN', { set: 'mom', number: '0', lang: 'en', confidence: 'high' }],
  ['missing language', '0123 R\nMOM', { set: 'mom', number: '123', confidence: 'high' }],
  [
    'unknown language token ignored',
    '0123 R\nMOM • XX',
    { set: 'mom', number: '123', confidence: 'high' },
  ],
  [
    'artist and copyright noise after',
    '0123 R\nMOM • PT\nIllus. Rebecca Guay\n™ & © 2023 Wizards of the Coast',
    { set: 'mom', number: '123', lang: 'pt', confidence: 'high' },
  ],
  [
    'copyright noise before (year must not be the number)',
    '™ & © 2023 Wizards of the Coast\n0123 R\nMOM • PT',
    { set: 'mom', number: '123', lang: 'pt', confidence: 'high' },
  ],
  [
    'copyright without symbols',
    '2023 Wizards of the Coast\n0123 R\nMOM • PT',
    { set: 'mom', number: '123', lang: 'pt', confidence: 'high' },
  ],
  [
    'OCR O for 0 (low)',
    'O123 R\nMOM • PT',
    { set: 'mom', number: '123', lang: 'pt', confidence: 'low' },
  ],
  [
    'OCR O in the middle (low)',
    '01O5 U\nMH3 • EN',
    { set: 'mh3', number: '105', lang: 'en', confidence: 'low' },
  ],
  [
    'OCR I for 1 (low)',
    'I23 C\nLTR • EN',
    { set: 'ltr', number: '123', lang: 'en', confidence: 'low' },
  ],
  [
    'OCR l for 1 (low)',
    '0l23 C\nLTR • EN',
    { set: 'ltr', number: '123', lang: 'en', confidence: 'low' },
  ],
  [
    'OCR S for 5 (low)',
    'S0 R\nMOM • EN',
    { set: 'mom', number: '50', lang: 'en', confidence: 'low' },
  ],
  [
    'ambiguous set tokens (low), lang wins',
    '0123 R\nMOM • EN\nXYZ',
    { set: 'mom', number: '123', lang: 'en', confidence: 'low' },
  ],
  [
    'ambiguous set tokens, lang on the later one',
    '0123 R\nXYZ\nMOM • EN',
    { set: 'mom', number: '123', lang: 'en', confidence: 'low' },
  ],
  [
    'ambiguous set tokens without lang picks first',
    '0123 R\nMOM\nXYZ',
    { set: 'mom', number: '123', confidence: 'low' },
  ],
  [
    'lowercase OCR output (low)',
    '0123 r\nmom • pt',
    { set: 'mom', number: '123', lang: 'pt', confidence: 'low' },
  ],
  [
    'mixed-case set token (low)',
    '0045 U\nMh3 • EN',
    { set: 'mh3', number: '45', lang: 'en', confidence: 'low' },
  ],
  ['lowercase garbage stays null', 'random garbage ###', null],
  ['empty string', '', null],
  ['whitespace only', '   \n  ', null],
  ['garbage', 'random garbage ###', null],
  ['only copyright', '™ & © 2023 Wizards of the Coast, LLC', null],
  ['only WIZARDS', 'WIZARDS OF THE COAST', null],
  ['number without set', '0123 R', null],
  ['set without number', 'MOM • PT', null],
  ['stop words are not sets', '0123 R THE ALL', null],
  ['letters that only look like digits are not a number', 'OOO MOM', null],
]

describe('parseCollectorLine', () => {
  it.each(cases)('%s', (_name, input, expected) => {
    expect(parseCollectorLine(input)).toEqual(expected)
  })

  it('has at least 25 cases', () => {
    expect(cases.length).toBeGreaterThanOrEqual(25)
  })
})
