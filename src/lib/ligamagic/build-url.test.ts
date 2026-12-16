import { describe, expect, it } from 'vitest'
import { buildLigaMagicSearchUrl, buildLigaMagicUrl } from './index'

const BASE = 'https://www.ligamagic.com.br/?view=cards/card'

describe('buildLigaMagicUrl', () => {
  // F1.0: LigaMagic selects the printing by its numeric edition id plus collector number.
  it('selects the edition by LigaMagic id and collector number', () => {
    expect(
      buildLigaMagicUrl({ nameEn: 'Lightning Bolt', setCode: 'm11', collectorNumber: '149' }),
    ).toBe(`${BASE}&card=Lightning%20Bolt&ed=230&num=149`)
  })

  it('maps Scryfall codes that differ on LigaMagic (5ed is "5e" there)', () => {
    expect(
      new URL(buildLigaMagicUrl({ nameEn: 'Serra Angel', setCode: '5ed' })).searchParams.get('ed'),
    ).toBe('312')
  })

  it('maps colliding codes by set name (Scryfall cma is Commander Anthology)', () => {
    expect(
      new URL(buildLigaMagicUrl({ nameEn: 'Sol Ring', setCode: 'cma' })).searchParams.get('ed'),
    ).toBe('179141')
  })

  it('ignores set code case', () => {
    expect(buildLigaMagicUrl({ nameEn: 'X', setCode: 'ISD', collectorNumber: '51' })).toBe(
      `${BASE}&card=X&ed=175&num=51`,
    )
  })

  it('sends only ed when the collector number is unknown', () => {
    expect(buildLigaMagicUrl({ nameEn: 'Lightning Bolt', setCode: 'm11' })).toBe(
      `${BASE}&card=Lightning%20Bolt&ed=230`,
    )
  })

  it('encodes collector numbers with symbols', () => {
    const url = buildLigaMagicUrl({ nameEn: 'X', setCode: 'm11', collectorNumber: '149★' })
    expect(new URL(url).searchParams.get('num')).toBe('149★')
  })

  it('opens the card page without edition for unmapped sets', () => {
    expect(buildLigaMagicUrl({ nameEn: 'X', setCode: 'zzz', collectorNumber: '1' })).toBe(
      `${BASE}&card=X`,
    )
  })

  it('does not treat Object.prototype keys as set codes', () => {
    expect(buildLigaMagicUrl({ nameEn: 'X', setCode: 'constructor' })).toBe(`${BASE}&card=X`)
  })

  it('encodes commas and apostrophes', () => {
    const url = buildLigaMagicUrl({ nameEn: "Atraxa, Praetors' Voice", setCode: 'zzz' })
    expect(url).toBe(`${BASE}&card=Atraxa%2C%20Praetors'%20Voice`)
    expect(new URL(url).searchParams.get('card')).toBe("Atraxa, Praetors' Voice")
  })

  it('includes aux when namePt is given', () => {
    const url = buildLigaMagicUrl({ nameEn: 'Lightning Bolt', namePt: 'Relâmpago', setCode: 'zzz' })
    expect(url).toBe(`${BASE}&card=Lightning%20Bolt&aux=Rel%C3%A2mpago`)
  })

  it('omits aux when namePt is absent or empty', () => {
    expect(buildLigaMagicUrl({ nameEn: 'A', namePt: '', setCode: 'm11' })).not.toContain('aux')
  })

  // F1.0: LigaMagic finds no card for the full "A // B" name.
  it('uses only the front face name for double-faced cards', () => {
    const url = buildLigaMagicUrl({
      nameEn: 'Delver of Secrets // Insectile Aberration',
      namePt: 'Descobridor de Segredos // Aberração Insetoide',
      setCode: 'isd',
    })
    const params = new URL(url).searchParams
    expect(params.get('card')).toBe('Delver of Secrets')
    expect(params.get('aux')).toBe('Descobridor de Segredos')
  })
})

describe('buildLigaMagicSearchUrl', () => {
  it('builds the search fallback URL', () => {
    expect(buildLigaMagicSearchUrl('Lightning Bolt')).toBe(
      'https://www.ligamagic.com.br/?view=cards/search&card=Lightning%20Bolt',
    )
  })

  it('searches double-faced cards by the front face name', () => {
    expect(
      new URL(
        buildLigaMagicSearchUrl('Delver of Secrets // Insectile Aberration'),
      ).searchParams.get('card'),
    ).toBe('Delver of Secrets')
  })
})
