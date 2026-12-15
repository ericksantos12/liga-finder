import { SET_OVERRIDES } from './set-overrides'

export interface CardRef {
  nameEn: string
  namePt?: string
  /** Scryfall set code. */
  setCode: string
}

const CARD_URL = 'https://www.ligamagic.com.br/?view=cards/card'
const SEARCH_URL = 'https://www.ligamagic.com.br/?view=cards/search'

export function toLigaSetCode(scryfallSet: string): string {
  const code = scryfallSet.toLowerCase()
  return Object.hasOwn(SET_OVERRIDES, code) ? (SET_OVERRIDES[code] as string) : code
}

// LigaMagic finds double-faced cards by the front face only, not Scryfall's "A // B" (spec F1.0).
const frontFace = (name: string) => name.split(' // ')[0] as string

export function buildLigaMagicUrl(card: CardRef): string {
  let url = `${CARD_URL}&card=${encodeURIComponent(frontFace(card.nameEn))}`
  if (card.namePt) url += `&aux=${encodeURIComponent(frontFace(card.namePt))}`
  return `${url}&ed=${toLigaSetCode(card.setCode)}`
}

export function buildLigaMagicSearchUrl(name: string): string {
  return `${SEARCH_URL}&card=${encodeURIComponent(frontFace(name))}`
}
