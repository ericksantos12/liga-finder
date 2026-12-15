/**
 * Scryfall set code -> LigaMagic edition code, for sets where they differ.
 * UNVALIDATED: pending manual validation (spec F1.0). Grow as bugs are reported.
 */
export const SET_OVERRIDES: Readonly<Record<string, string>> = {
  '5ed': '5e',
}
