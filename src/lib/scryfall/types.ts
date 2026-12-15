export type CardLang = 'en' | 'pt'

export interface ImageUris {
  small: string
  normal: string
}

export interface CardFace {
  name: string
  printed_name?: string
  image_uris?: ImageUris
}

/** Subset of the Scryfall card object used by the app. */
export interface Card {
  id: string
  oracle_id: string
  name: string
  printed_name?: string
  lang: string
  set: string
  set_name: string
  collector_number: string
  released_at: string
  image_uris?: ImageUris
  card_faces?: CardFace[]
}
