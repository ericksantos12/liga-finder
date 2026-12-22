import { describe, expect, it, vi } from 'vitest'
import { ScryfallError, type Card, type ScryfallClient } from '../../lib/scryfall'
import { nameSimilarity, recognize } from './recognize'

const card = (name: string, set: string, number: string, extra: Partial<Card> = {}): Card => ({
  id: `${set}-${number}`,
  oracle_id: name,
  name,
  lang: 'en',
  set,
  set_name: set.toUpperCase(),
  collector_number: number,
  released_at: '2024-11-15',
  ...extra,
})

const DWYNEN = card('Dwynen, Gilt-Leaf Daen', 'fdn', '217')
const DWYNEN_ORI = card('Dwynen, Gilt-Leaf Daen', 'ori', '172')
const VAMPIRE = card('Captivating Vampire', 'm11', '87')
const VAMPIRE_SLD = card('Captivating Vampire', 'sld', '900')
const OTHER = card('Shock', 'fdn', '218')
const ALL = [DWYNEN, DWYNEN_ORI, VAMPIRE, VAMPIRE_SLD, OTHER]

function fake(overrides: Partial<ScryfallClient> = {}, all = ALL): ScryfallClient {
  return {
    getCardBySetNumber: vi.fn(
      async (set, number) =>
        all.find((c) => c.set === set && c.collector_number === number) ?? null,
    ),
    getCardByFuzzyName: vi.fn(
      async (name) => all.find((c) => nameSimilarity(name, c.name) > 0.6) ?? null,
    ),
    listPrints: vi.fn(async (oracle) => all.filter((c) => c.oracle_id === oracle)),
    suggestNames: vi.fn(async () => []),
    ...overrides,
  }
}

const read = (nameText: string, collectorText: string) => ({ nameText, collectorText })
const offline = async () => Promise.reject(new ScryfallError('down', 0))

describe('recognize', () => {
  it('matches a footer and a name that agree, without any fuzzy search', async () => {
    const client = fake()
    const r = await recognize({ client })(read('Dwynen, Gilt eat Daen', 'U 0217\nFDN • EN VOSS'))
    expect(r).toMatchObject({ status: 'matched', card: DWYNEN, prints: [DWYNEN, DWYNEN_ORI] })
    expect(client.getCardByFuzzyName).not.toHaveBeenCalled()
  })

  it('finds the edition behind a misread set code (FON 217 → FDN 217)', async () => {
    const r = await recognize({ client: fake() })(
      read('Dwynen, Gilt-Leaf Daen', 'U 0217\nFON • EN JOHANNES VOSS'),
    )
    expect(r).toMatchObject({ status: 'matched', card: DWYNEN })
  })

  it('offers the prints of the name when the footer was not read', async () => {
    const r = await recognize({ client: fake() })(read('Dwynen, Gilt-Leaf Daen', '###'))
    expect(r).toEqual({
      status: 'choosing',
      card: DWYNEN,
      prints: [DWYNEN, DWYNEN_ORI],
      suggestedIds: [],
    })
  })

  it('highlights the footer edition when it is a card with another name', async () => {
    const r = await recognize({ client: fake() })(
      read('Dwynen, Gilt-Leaf Daen', 'U 0218\nFDN • EN'),
    )
    expect(r).toEqual({
      status: 'choosing',
      card: DWYNEN,
      prints: [OTHER, DWYNEN, DWYNEN_ORI],
      suggestedIds: [OTHER.id],
    })
  })

  it('highlights the print with the number read when the set code is wrong', async () => {
    const r = await recognize({ client: fake() })(
      read('Dwynen, Gilt-Leaf Daen', 'U 0217\nM11 • EN'),
    )
    expect(r).toMatchObject({ status: 'choosing', suggestedIds: [DWYNEN.id] })
  })

  it('matches a card before 2015 by name and number when one print has it', async () => {
    const r = await recognize({ client: fake() })(
      read('Captivating Vampire', '1993-2010 Wizards of the Coast LLC 87/249'),
    )
    expect(r).toMatchObject({ status: 'matched', card: VAMPIRE })
  })

  it('offers every print that has the number when there are several', async () => {
    const again = card('Captivating Vampire', 'm12', '87')
    const r = await recognize({ client: fake({}, [...ALL, again]) })(
      read('Captivating Vampire', '1993-2010 Wizards of the Coast LLC 87/249'),
    )
    expect(r).toMatchObject({ status: 'choosing', suggestedIds: [VAMPIRE.id, again.id] })
  })

  it('compares a Portuguese card with its printed name', async () => {
    const pt = { ...DWYNEN, id: 'pt', lang: 'pt', printed_name: 'Dwynen, Daen da Folha Dourada' }
    const client = fake({ getCardBySetNumber: vi.fn(async () => pt) })
    const r = await recognize({ client })(
      read('Dwynen, Daen da Folha Dourada', 'U 0217\nFDN • PT VOSS'),
    )
    expect(client.getCardBySetNumber).toHaveBeenCalledWith('fdn', '217', 'pt')
    // the English print, the one the edition grid lists
    expect(r).toMatchObject({ status: 'matched', card: DWYNEN })
  })

  it('matches when the name, unlike the English one, still leads to the footer card', async () => {
    const client = fake({ getCardByFuzzyName: vi.fn(async () => DWYNEN) })
    const r = await recognize({ client })(read('Folha Dourada', 'U 0217\nFDN • ES VOSS'))
    expect(r).toMatchObject({ status: 'matched', card: DWYNEN })
  })

  it('does not match an old card on its number alone when the name found is another', async () => {
    const client = fake({ getCardByFuzzyName: vi.fn(async () => VAMPIRE) })
    const r = await recognize({ client })(
      read('Anjo Serra', '1993-2010 Wizards of the Coast LLC 87/249'),
    )
    expect(r).toMatchObject({ status: 'choosing', suggestedIds: [VAMPIRE.id] })
  })

  it('does not take a missing name for a confirmation', async () => {
    const noOracle = { ...OTHER, oracle_id: undefined as unknown as string }
    const client = fake({ getCardBySetNumber: async () => noOracle, listPrints: async () => [] })
    const r = await recognize({ client })(read('Xyzzy qwerty', 'U 0218\nFDN • EN'))
    expect(r).toMatchObject({ status: 'choosing' })
  })

  it('trusts a clear footer alone, but not a corrected one', async () => {
    const run = recognize({ client: fake() })
    expect(await run(read('', 'U 0217\nFDN • EN'))).toMatchObject({ status: 'matched' })
    expect(await run(read('', 'U 0217\nFON • EN'))).toMatchObject({
      status: 'choosing',
      suggestedIds: [DWYNEN.id],
    })
  })

  it('fails when nothing leads to a card', async () => {
    const run = recognize({ client: fake() })
    const failed = { status: 'failed', reason: 'unrecognized' }
    expect(await run(read('', ''))).toEqual(failed)
    expect(await run(read('Xyzzy qwerty', 'U 0999\nFDN • EN'))).toEqual(failed)
  })

  it('tells a lost connection from an unknown card', async () => {
    const client = fake({ getCardBySetNumber: offline, getCardByFuzzyName: offline })
    expect(await recognize({ client })(read('Shock', 'U 0218\nFDN • EN'))).toEqual({
      status: 'failed',
      reason: 'offline',
    })
  })

  it.each([
    [429, 'offline'],
    [503, 'offline'],
    [400, 'unrecognized'],
  ])('reads a Scryfall %i as %s', async (status, reason) => {
    const fail = async () => Promise.reject(new ScryfallError('x', status))
    const client = fake({ getCardBySetNumber: fail, getCardByFuzzyName: fail })
    expect(await recognize({ client })(read('Shock', ''))).toEqual({ status: 'failed', reason })
  })

  it('keeps the match when only the list of other editions fails to load', async () => {
    const r = await recognize({ client: fake({ listPrints: offline }) })(
      read('Shock', 'U 0218\nFDN • EN'),
    )
    expect(r).toMatchObject({ status: 'matched', card: OTHER, prints: [OTHER] })
  })
})

describe('nameSimilarity', () => {
  it('tolerates OCR slips and accents, and separates different names', () => {
    expect(
      nameSimilarity('Lathril, Blade of the Flves', 'Lathril, Blade of the Elves'),
    ).toBeGreaterThan(0.9)
    expect(nameSimilarity('Anciao', 'Ancião')).toBe(1)
    expect(nameSimilarity('Shock', 'Counterspell')).toBeLessThan(0.6)
    expect(nameSimilarity('', '')).toBe(0)
  })
})
