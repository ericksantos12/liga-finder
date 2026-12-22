import type { Page } from '@playwright/test'

const dwynen = (set: string, set_name: string, collector_number: string, released_at: string) => ({
  object: 'card',
  id: `${set}-${collector_number}`,
  oracle_id: 'dwynen',
  name: 'Dwynen, Gilt-Leaf Daen',
  lang: 'en',
  set,
  set_name,
  collector_number,
  released_at,
})
const CARDS = [
  dwynen('fdn', 'Foundations', '217', '2024-11-15'),
  dwynen('ori', 'Magic Origins', '172', '2015-07-17'),
]

/** Scryfall answering only for `cards` (the prints of Dwynen); anything else is not found. */
export async function fakeFdnCards(page: Page, cards = CARDS) {
  await page.route('https://api.scryfall.com/**', (route) => {
    const url = new URL(route.request().url())
    const card = cards.find((c) => url.pathname === `/cards/${c.set}/${c.collector_number}`)
    if (card) return route.fulfill({ json: card })
    if (cards.length && url.searchParams.get('q') === 'oracleid:dwynen')
      return route.fulfill({ json: { object: 'list', has_more: false, data: cards } })
    return route.fulfill({ status: 404, json: { object: 'error', code: 'not_found', status: 404 } })
  })
}
