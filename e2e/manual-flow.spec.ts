import { expect, test, type Page } from '@playwright/test'
import fuzzyBolt from '../src/test/fixtures/scryfall/card-fuzzy-lightning-bolt.json' with { type: 'json' }
import searchPtRaio from '../src/test/fixtures/scryfall/search-pt-raio.json' with { type: 'json' }

// Scryfall is a true external: the flow runs against fixtures, the real API is the contract test's job.
const m11 = {
  ...fuzzyBolt,
  id: 'm11-149',
  set: 'm11',
  set_name: 'Magic 2011',
  collector_number: '149',
  released_at: '2010-07-16',
}
const a25 = {
  ...fuzzyBolt,
  id: 'a25-141',
  set: 'a25',
  set_name: 'Masters 25',
  collector_number: '141',
  released_at: '2018-03-16',
}
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
)

async function fakeScryfall(page: Page) {
  await page.route('https://cards.scryfall.io/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: PIXEL }),
  )
  await page.route('https://api.scryfall.com/**', (route) => {
    const url = new URL(route.request().url())
    const q = url.searchParams.get('q') ?? ''
    if (url.pathname === '/cards/search' && q.startsWith('oracleid:'))
      return route.fulfill({ json: { object: 'list', has_more: false, data: [a25, m11] } })
    if (url.pathname === '/cards/search' && q === '!"raio"')
      return route.fulfill({ json: searchPtRaio })
    if (url.pathname === '/cards/clb/187/en') return route.fulfill({ json: fuzzyBolt })
    return route.fulfill({ status: 404, json: { object: 'error', code: 'not_found', status: 404 } })
  })
}

test('manual flow: Portuguese name → pick an edition → LigaMagic link for that printing', async ({
  page,
}) => {
  await fakeScryfall(page)
  await page.goto('./')

  await page.getByLabel('Nome da carta').fill('Raio')
  await expect(page.getByRole('heading', { name: 'Lightning Bolt' })).toBeVisible()

  await page.getByRole('button', { name: /Magic 2011/ }).click()
  await expect(page.getByRole('heading', { name: 'Lightning Bolt' })).toBeFocused()

  const link = page.getByRole('link', { name: /ver no ligamagic/i })
  await expect(link).toHaveAttribute(
    'href',
    // Validated by hand in spec F1 (M11 = LigaMagic edid 230).
    'https://www.ligamagic.com.br/?view=cards/card&card=Lightning%20Bolt&ed=230&num=149',
  )
  await expect(link).toHaveAttribute('target', '_blank')

  await page.getByRole('button', { name: /outras edições/i }).click()
  await expect(page.getByRole('button', { name: /Masters 25/ })).toBeVisible()
})
