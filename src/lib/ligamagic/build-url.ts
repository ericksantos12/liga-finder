import { LIGA_EDITION_IDS } from './edition-ids'

export interface CardRef {
  nameEn: string
  namePt?: string
  /** Scryfall set code. */
  setCode: string
  /** Scryfall collector number; selects the exact printing inside the edition. */
  collectorNumber?: string
}

const CARD_URL = 'https://www.ligamagic.com.br/?view=cards/card'
const SEARCH_URL = 'https://www.ligamagic.com.br/?view=cards/search'

// LigaMagic finds double-faced cards by the front face only, not Scryfall's "A // B" (spec F1.0).
const frontFace = (name: string) => name.split(' // ')[0] as string

export function buildLigaMagicUrl(card: CardRef): string {
  let url = `${CARD_URL}&card=${encodeURIComponent(frontFace(card.nameEn))}`
  if (card.namePt) url += `&aux=${encodeURIComponent(frontFace(card.namePt))}`
  const set = card.setCode.toLowerCase()
  // Unmapped sets open the card page and the user picks the edition there.
  if (!Object.hasOwn(LIGA_EDITION_IDS, set)) return url
  url += `&ed=${LIGA_EDITION_IDS[set]}`
  return card.collectorNumber ? `${url}&num=${encodeURIComponent(card.collectorNumber)}` : url
}

export function buildLigaMagicSearchUrl(name: string): string {
  return `${SEARCH_URL}&card=${encodeURIComponent(frontFace(name))}`
}
