import { describe, expect, it } from 'vitest'
import { LIGA_EDITION_IDS } from '../ligamagic/edition-ids'
import { snapSetCode } from './snapSetCode'

const known = new Set(Object.keys(LIGA_EDITION_IDS))

describe('snapSetCode', () => {
  it.each([
    // real phone reads of Foundations (FDN): D read as O, and an extra letter
    ['fon', 'fdn'],
    ['foun', 'fdn'],
    // a known code stays as it is
    ['fdn', 'fdn'],
    ['mh3', 'mh3'],
  ])('%s → %s', (read, set) => {
    expect(snapSetCode(read, known)?.set).toBe(set)
  })

  it('says when the code was changed', () => {
    expect(snapSetCode('fon', known)).toEqual({ set: 'fdn', corrected: true })
    expect(snapSetCode('fdn', known)).toEqual({ set: 'fdn', corrected: false })
  })

  it('keeps the read when no code is close', () => {
    expect(snapSetCode('xqzw', known)).toBeNull()
  })

  it('keeps the read when two codes are equally close', () => {
    // "aoc" is one lookalike swap from both "adc" (O→D) and "aqc" (O→Q)
    expect(snapSetCode('aoc', new Set(['adc', 'aqc']))).toBeNull()
  })
})
