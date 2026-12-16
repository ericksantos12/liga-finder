import { describe, expect, it } from 'vitest'
import { SET_CODES } from './set-codes'
import { snapSetCode } from './snapSetCode'

describe('snapSetCode', () => {
  it.each([
    // real phone reads of Foundations (FDN): D read as O, and an extra letter
    ['fon', 'fdn'],
    ['foun', 'fdn'],
  ])('%s → %s', (read, set) => {
    expect(snapSetCode(read, SET_CODES)).toEqual({ set, corrected: true })
  })

  it.each(['fdn', 'mh3', 'mom', 'sir', 'h1r', 'sld', 'j25'])(
    'keeps %s, a real set code',
    (code) => {
      expect(snapSetCode(code, SET_CODES)).toEqual({ set: code, corrected: false })
    },
  )

  it.each(['man', 'gar', 'ion', 'out', 'bar', 'qqq', 'xqzw'])(
    'does not guess a set for %s (a plain letter swap, or nothing close)',
    (read) => {
      expect(snapSetCode(read, SET_CODES)).toBeNull()
    },
  )

  it('keeps the read when two codes are about as close', () => {
    // "aoc" is one lookalike swap from both "adc" (O→D) and "aqc" (O→Q)
    expect(snapSetCode('aoc', new Set(['adc', 'aqc']))).toBeNull()
  })
})
