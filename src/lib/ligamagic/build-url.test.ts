import { describe, expect, it } from 'vitest'
import { buildLigaMagicSearchUrl, buildLigaMagicUrl, toLigaSetCode } from './index'

const BASE = 'https://www.ligamagic.com.br/?view=cards/card'

describe('toLigaSetCode', () => {
  it('applies the override for 5ed', () => {
    expect(toLigaSetCode('5ed')).toBe('5e')
  })

  it('lowercases unknown codes', () => {
    expect(toLigaSetCode('M10')).toBe('m10')
    expect(toLigaSetCode('ust')).toBe('ust')
  })

  it('does not treat Object.prototype keys as overrides', () => {
    expect(toLigaSetCode('constructor')).toBe('constructor')
  })
})

describe('buildLigaMagicUrl', () => {
  it('builds the URL for a simple card', () => {
    expect(buildLigaMagicUrl({ nameEn: 'Lightning Bolt', setCode: 'm10' })).toBe(
      `${BASE}&card=Lightning%20Bolt&ed=m10`,
    )
  })

  it('encodes commas and apostrophes', () => {
    const url = buildLigaMagicUrl({ nameEn: "Atraxa, Praetors' Voice", setCode: 'c16' })
    expect(url).toBe(`${BASE}&card=Atraxa%2C%20Praetors'%20Voice&ed=c16`)
    expect(new URL(url).searchParams.get('card')).toBe("Atraxa, Praetors' Voice")
  })

  it('includes aux when namePt is given', () => {
    const url = buildLigaMagicUrl({ nameEn: 'Lightning Bolt', namePt: 'Relâmpago', setCode: 'm10' })
    expect(url).toBe(`${BASE}&card=Lightning%20Bolt&aux=Rel%C3%A2mpago&ed=m10`)
  })

  it('omits aux when namePt is absent or empty', () => {
    expect(buildLigaMagicUrl({ nameEn: 'A', namePt: '', setCode: 'm10' })).not.toContain('aux')
  })

  it('applies set overrides', () => {
    expect(buildLigaMagicUrl({ nameEn: 'Serra Angel', setCode: '5ed' })).toBe(
      `${BASE}&card=Serra%20Angel&ed=5e`,
    )
  })

  it('passes unknown set codes through lowercased', () => {
    expect(buildLigaMagicUrl({ nameEn: 'X', setCode: 'UST' })).toBe(`${BASE}&card=X&ed=ust`)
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
