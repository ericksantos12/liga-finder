import { describe, expect, it } from 'vitest'
import { createScryfallClient } from './index'

// Hits the real Scryfall API. Runs only via `pnpm test:contract` (--mode contract) or with SCRYFALL_CONTRACT set.
describe.skipIf(import.meta.env.MODE !== 'contract' && !import.meta.env.SCRYFALL_CONTRACT)(
  'Scryfall contract',
  () => {
    // Browsers send their own User-Agent; Node does not, and Scryfall rejects the default one.
    const client = createScryfallClient({
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          headers: { ...init?.headers, 'User-Agent': 'liga-finder-contract/0.1' },
        }),
    })

    it('fuzzy name returns Lightning Bolt with the fields we map', async () => {
      const card = await client.getCardByFuzzyName('lightning bolt')
      expect(card).toMatchObject({ name: 'Lightning Bolt', lang: 'en' })
      expect(card?.oracle_id).toMatch(/^[0-9a-f-]{36}$/)
      expect(card?.image_uris?.normal).toMatch(/^https:\/\//)
    })

    it('resolves the Portuguese name "Raio" to Lightning Bolt, not a fuzzy English match', async () => {
      expect((await client.getCardByFuzzyName('Raio'))?.name).toBe('Lightning Bolt')
    })

    it('suggests names for an ambiguous query', async () => {
      const names = await client.suggestNames('Bolt')
      expect(names.length).toBeGreaterThan(0)
      expect(names.length).toBeLessThanOrEqual(4)
    })

    it('lists prints of Lightning Bolt across multiple pages', async () => {
      const card = await client.getCardByFuzzyName('lightning bolt')
      const prints = await client.listPrints(card?.oracle_id ?? '')
      expect(prints.length).toBeGreaterThan(50)
    })
  },
)
