import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import errorNotFound from '../../test/fixtures/scryfall/error-not-found.json'
import fuzzyBolt from '../../test/fixtures/scryfall/card-fuzzy-lightning-bolt.json'
import momCard from '../../test/fixtures/scryfall/card-mom-123.json'
import printsPage1 from '../../test/fixtures/scryfall/prints-page-1.json'
import printsPage2 from '../../test/fixtures/scryfall/prints-page-2.json'
import searchPtRaio from '../../test/fixtures/scryfall/search-pt-raio.json'
import { createScryfallClient, scryfall, ScryfallError } from './index'

const BASE = 'https://scryfall.test'
const server = setupServer()

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  server.resetHandlers()
  vi.useRealTimers()
})
afterAll(() => server.close())

const notFound = () => HttpResponse.json(errorNotFound, { status: 404 })
const makeClient = () => createScryfallClient({ baseUrl: BASE })

describe('getCardBySetNumber', () => {
  it('requests /cards/:set/:number with Accept: application/json and maps the card', async () => {
    let accept: string | null = null
    server.use(
      http.get(`${BASE}/cards/mom/123`, ({ request }) => {
        accept = request.headers.get('accept')
        return HttpResponse.json(momCard)
      }),
    )
    const card = await makeClient().getCardBySetNumber('mom', '123')
    expect(accept).toBe('application/json')
    expect(card).toEqual({
      id: momCard.id,
      oracle_id: momCard.oracle_id,
      name: 'Render Inert',
      lang: 'en',
      set: 'mom',
      set_name: 'March of the Machine',
      collector_number: '123',
      released_at: momCard.released_at,
      image_uris: momCard.image_uris,
    })
  })

  it('appends the language segment when lang is given', async () => {
    let path = ''
    server.use(
      http.get(`${BASE}/cards/mom/123/pt`, ({ request }) => {
        path = new URL(request.url).pathname
        return HttpResponse.json({ ...momCard, lang: 'pt', printed_name: 'Inerte' })
      }),
    )
    const card = await makeClient().getCardBySetNumber('mom', '123', 'pt')
    expect(path).toBe('/cards/mom/123/pt')
    expect(card?.printed_name).toBe('Inerte')
  })

  it('url-encodes set and number', async () => {
    let path = ''
    server.use(
      http.get(`${BASE}/cards/*`, ({ request }) => {
        path = new URL(request.url).pathname
        return HttpResponse.json(momCard)
      }),
    )
    await makeClient().getCardBySetNumber('p/x', '1★')
    expect(path).toBe('/cards/p%2Fx/1%E2%98%85')
  })

  it('maps double-faced cards with card_faces', async () => {
    const dfc = {
      ...momCard,
      image_uris: undefined,
      card_faces: [
        { name: 'Front', printed_name: 'Frente', image_uris: momCard.image_uris, extra: 'x' },
        { name: 'Back' },
      ],
    }
    server.use(http.get(`${BASE}/cards/mom/123`, () => HttpResponse.json(dfc)))
    const card = await makeClient().getCardBySetNumber('mom', '123')
    expect(card?.image_uris).toBeUndefined()
    expect(card?.card_faces).toEqual([
      { name: 'Front', printed_name: 'Frente', image_uris: momCard.image_uris },
      { name: 'Back' },
    ])
  })

  it('takes the oracle id from the first face of a reversible card', async () => {
    const { oracle_id, ...rest } = momCard
    const face = { name: momCard.name, oracle_id }
    server.use(
      http.get(`${BASE}/cards/sld/1544`, () =>
        HttpResponse.json({ ...rest, card_faces: [face, face] }),
      ),
    )
    const card = await makeClient().getCardBySetNumber('sld', '1544')
    expect(card?.oracle_id).toBe(oracle_id)
  })

  it('returns null on 404', async () => {
    server.use(http.get(`${BASE}/cards/mom/9999`, notFound))
    expect(await makeClient().getCardBySetNumber('mom', '9999')).toBeNull()
  })

  it('throws a typed ScryfallError on other errors', async () => {
    server.use(
      http.get(`${BASE}/cards/mom/500`, () =>
        HttpResponse.json(
          { object: 'error', code: 'bad_request', status: 400, details: 'nope' },
          { status: 400 },
        ),
      ),
    )
    const err = await makeClient()
      .getCardBySetNumber('mom', '500')
      .catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ScryfallError)
    expect(err).toMatchObject({ status: 400, code: 'bad_request', details: 'nope' })
  })

  it('throws ScryfallError with status 500 when the body is not JSON', async () => {
    server.use(http.get(`${BASE}/cards/mom/1`, () => new HttpResponse('oops', { status: 500 })))
    const err = await makeClient()
      .getCardBySetNumber('mom', '1')
      .catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ScryfallError)
    expect(err).toMatchObject({ status: 500 })
  })

  it('throws ScryfallError(status 0) on network failure', async () => {
    server.use(http.get(`${BASE}/cards/mom/2`, () => HttpResponse.error()))
    const err = await makeClient()
      .getCardBySetNumber('mom', '2')
      .catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ScryfallError)
    expect(err).toMatchObject({ status: 0 })
  })

  it('throws ScryfallError when a 200 body is not JSON', async () => {
    server.use(http.get(`${BASE}/cards/mom/3`, () => new HttpResponse('<html>', { status: 200 })))
    const err = await makeClient()
      .getCardBySetNumber('mom', '3')
      .catch((e: unknown) => e)
    expect(err).toBeInstanceOf(ScryfallError)
  })
})

describe('rate limiting and retries', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  it('retries 429 twice, then resolves on the 200', async () => {
    let calls = 0
    server.use(
      http.get(`${BASE}/cards/mom/123`, () => {
        calls += 1
        return calls < 3 ? new HttpResponse(null, { status: 429 }) : HttpResponse.json(momCard)
      }),
    )
    const promise = makeClient().getCardBySetNumber('mom', '123')
    await vi.runAllTimersAsync()
    expect((await promise)?.name).toBe('Render Inert')
    expect(calls).toBe(3)
  })

  it('backs off exponentially between retries', async () => {
    const times: number[] = []
    server.use(
      http.get(`${BASE}/cards/mom/123`, () => {
        times.push(Date.now())
        return times.length < 3
          ? new HttpResponse(null, { status: 429 })
          : HttpResponse.json(momCard)
      }),
    )
    const promise = makeClient().getCardBySetNumber('mom', '123')
    await vi.runAllTimersAsync()
    await promise
    const [t0 = 0, t1 = 0, t2 = 0] = times
    expect(t1 - t0).toBeGreaterThanOrEqual(500)
    expect(t2 - t1).toBeGreaterThanOrEqual(2 * (t1 - t0) - 100)
  })

  it('gives up with ScryfallError(429) after 3 attempts', async () => {
    let calls = 0
    server.use(
      http.get(`${BASE}/cards/mom/123`, () => {
        calls += 1
        return new HttpResponse(null, { status: 429 })
      }),
    )
    const promise = makeClient()
      .getCardBySetNumber('mom', '123')
      .catch((e: unknown) => e)
    await vi.runAllTimersAsync()
    expect(await promise).toMatchObject({ name: 'ScryfallError', status: 429 })
    expect(calls).toBe(3)
  })

  it('spaces two concurrent requests by at least 100 ms', async () => {
    const times: number[] = []
    server.use(
      http.get(`${BASE}/cards/:set/:num`, () => {
        times.push(Date.now())
        return HttpResponse.json(momCard)
      }),
    )
    const client = makeClient()
    const p = Promise.all([
      client.getCardBySetNumber('mom', '1'),
      client.getCardBySetNumber('mom', '2'),
    ])
    await vi.runAllTimersAsync()
    await p
    expect(times).toHaveLength(2)
    expect((times[1] ?? 0) - (times[0] ?? 0)).toBeGreaterThanOrEqual(100)
  })

  it('does not wait when the previous request was long ago', async () => {
    server.use(http.get(`${BASE}/cards/:set/:num`, () => HttpResponse.json(momCard)))
    const client = makeClient()
    const first = client.getCardBySetNumber('mom', '1')
    await vi.runAllTimersAsync()
    await first
    vi.setSystemTime(Date.now() + 10_000)
    const before = Date.now()
    const second = client.getCardBySetNumber('mom', '2')
    await vi.advanceTimersByTimeAsync(0)
    await second
    expect(Date.now() - before).toBe(0)
  })

  it('keeps the queue alive after a failed request', async () => {
    server.use(
      http.get(`${BASE}/cards/mom/1`, () => HttpResponse.error()),
      http.get(`${BASE}/cards/mom/2`, () => HttpResponse.json(momCard)),
    )
    const client = makeClient()
    const a = client.getCardBySetNumber('mom', '1').catch((e: unknown) => e)
    const b = client.getCardBySetNumber('mom', '2')
    await vi.runAllTimersAsync()
    expect(await a).toBeInstanceOf(ScryfallError)
    expect((await b)?.name).toBe('Render Inert')
  })
})

describe('cache', () => {
  it('serves the same URL twice with a single request', async () => {
    let calls = 0
    server.use(
      http.get(`${BASE}/cards/mom/123`, () => {
        calls += 1
        return HttpResponse.json(momCard)
      }),
    )
    const client = makeClient()
    const a = await client.getCardBySetNumber('mom', '123')
    const b = await client.getCardBySetNumber('mom', '123')
    expect(calls).toBe(1)
    expect(b).toEqual(a)
  })

  it('dedupes concurrent calls for the same URL', async () => {
    let calls = 0
    server.use(
      http.get(`${BASE}/cards/mom/123`, () => {
        calls += 1
        return HttpResponse.json(momCard)
      }),
    )
    const client = makeClient()
    await Promise.all([
      client.getCardBySetNumber('mom', '123'),
      client.getCardBySetNumber('mom', '123'),
    ])
    expect(calls).toBe(1)
  })

  it('caches 404 as null', async () => {
    let calls = 0
    server.use(
      http.get(`${BASE}/cards/mom/9999`, () => {
        calls += 1
        return notFound()
      }),
    )
    const client = makeClient()
    expect(await client.getCardBySetNumber('mom', '9999')).toBeNull()
    expect(await client.getCardBySetNumber('mom', '9999')).toBeNull()
    expect(calls).toBe(1)
  })

  it('does not cache failures', async () => {
    let calls = 0
    server.use(
      http.get(`${BASE}/cards/mom/123`, () => {
        calls += 1
        return calls === 1 ? new HttpResponse(null, { status: 500 }) : HttpResponse.json(momCard)
      }),
    )
    const client = makeClient()
    await expect(client.getCardBySetNumber('mom', '123')).rejects.toBeInstanceOf(ScryfallError)
    expect((await client.getCardBySetNumber('mom', '123'))?.name).toBe('Render Inert')
  })
})

describe('getCardByFuzzyName', () => {
  it('calls /cards/named?fuzzy= when no Portuguese card has that exact name', async () => {
    let fuzzy: string | null = null
    server.use(
      http.get(`${BASE}/cards/search`, notFound),
      http.get(`${BASE}/cards/named`, ({ request }) => {
        fuzzy = new URL(request.url).searchParams.get('fuzzy')
        return HttpResponse.json(fuzzyBolt)
      }),
    )
    vi.useFakeTimers()
    const promise = makeClient().getCardByFuzzyName('lightning bolt')
    await vi.runAllTimersAsync()
    const card = await promise
    expect(fuzzy).toBe('lightning bolt')
    expect(card?.name).toBe('Lightning Bolt')
  })

  it('resolves a Portuguese name ("Raio") to the English Lightning Bolt', async () => {
    const seen: string[] = []
    server.use(
      http.get(`${BASE}/cards/named`, notFound),
      http.get(`${BASE}/cards/search`, ({ request }) => {
        const url = new URL(request.url)
        seen.push(`${url.searchParams.get('q')}|${url.searchParams.get('include_multilingual')}`)
        return HttpResponse.json(searchPtRaio)
      }),
      http.get(`${BASE}/cards/clb/187/en`, () => {
        seen.push('en')
        return HttpResponse.json(fuzzyBolt)
      }),
    )
    vi.useFakeTimers()
    const promise = makeClient().getCardByFuzzyName('Raio')
    await vi.runAllTimersAsync()
    const card = await promise
    expect(seen).toEqual(['!"raio"|true', 'en'])
    expect(card).toMatchObject({ name: 'Lightning Bolt', lang: 'en' })
  })

  it('tries the exact Portuguese name before fuzzy, which would match another English card', async () => {
    // Real API: fuzzy "Raio" returns "Samurai of the Pale Curtain" (spec F7, critique F1).
    let fuzzyCalled = false
    server.use(
      http.get(`${BASE}/cards/named`, () => {
        fuzzyCalled = true
        return HttpResponse.json(momCard)
      }),
      http.get(`${BASE}/cards/search`, () => HttpResponse.json(searchPtRaio)),
      http.get(`${BASE}/cards/clb/187/en`, () => HttpResponse.json(fuzzyBolt)),
    )
    vi.useFakeTimers()
    const promise = makeClient().getCardByFuzzyName('Raio')
    await vi.runAllTimersAsync()
    expect((await promise)?.name).toBe('Lightning Bolt')
    expect(fuzzyCalled).toBe(false)
  })

  it('skips a card that only has a face with that name and keeps the exact match', async () => {
    const emeritus = { ...momCard, name: 'Emeritus of Conflict // Lightning Bolt', lang: 'en' }
    server.use(
      http.get(`${BASE}/cards/search`, () =>
        HttpResponse.json({ object: 'list', has_more: false, data: [emeritus, fuzzyBolt] }),
      ),
    )
    vi.useFakeTimers()
    const promise = makeClient().getCardByFuzzyName('Lightning Bolt')
    await vi.runAllTimersAsync()
    expect((await promise)?.name).toBe('Lightning Bolt')
  })

  it('drops double quotes so the search query stays valid', async () => {
    let q: string | null = null
    server.use(
      http.get(`${BASE}/cards/search`, ({ request }) => {
        q = new URL(request.url).searchParams.get('q')
        return HttpResponse.json({ object: 'list', has_more: false, data: [fuzzyBolt] })
      }),
    )
    vi.useFakeTimers()
    const promise = makeClient().getCardByFuzzyName('"Lightning Bolt"')
    await vi.runAllTimersAsync()
    expect((await promise)?.name).toBe('Lightning Bolt')
    expect(q).toBe('!"lightning bolt"')
  })

  it('returns the Portuguese card when its English counterpart is missing', async () => {
    server.use(
      http.get(`${BASE}/cards/named`, notFound),
      http.get(`${BASE}/cards/search`, () => HttpResponse.json(searchPtRaio)),
      http.get(`${BASE}/cards/clb/187/en`, notFound),
    )
    vi.useFakeTimers()
    const promise = makeClient().getCardByFuzzyName('Raio')
    await vi.runAllTimersAsync()
    expect(await promise).toMatchObject({ lang: 'pt', printed_name: 'Raio' })
  })

  it('returns an English search hit as-is', async () => {
    server.use(
      http.get(`${BASE}/cards/named`, notFound),
      http.get(`${BASE}/cards/search`, () =>
        HttpResponse.json({ object: 'list', has_more: false, data: [fuzzyBolt] }),
      ),
    )
    vi.useFakeTimers()
    const promise = makeClient().getCardByFuzzyName('lightning bolt')
    await vi.runAllTimersAsync()
    expect((await promise)?.lang).toBe('en')
  })

  it('returns null when fuzzy and the Portuguese search both find nothing', async () => {
    server.use(
      http.get(`${BASE}/cards/named`, notFound),
      http.get(`${BASE}/cards/search`, notFound),
    )
    vi.useFakeTimers()
    const promise = makeClient().getCardByFuzzyName('zzzz')
    await vi.runAllTimersAsync()
    expect(await promise).toBeNull()
  })

  it('returns null when the search returns an empty list', async () => {
    server.use(
      http.get(`${BASE}/cards/named`, notFound),
      http.get(`${BASE}/cards/search`, () =>
        HttpResponse.json({ object: 'list', has_more: false, data: [] }),
      ),
    )
    vi.useFakeTimers()
    const promise = makeClient().getCardByFuzzyName('zzzz')
    await vi.runAllTimersAsync()
    expect(await promise).toBeNull()
  })
})

describe('listPrints', () => {
  const oracleId = fuzzyBolt.oracle_id

  it('paginates through has_more/next_page and sorts by released_at (newest first)', async () => {
    const queries: string[] = []
    server.use(
      http.get(`${BASE}/cards/search`, ({ request }) => {
        const url = new URL(request.url)
        queries.push(
          `${url.searchParams.get('q')}|${url.searchParams.get('unique')}|${url.searchParams.get('order')}`,
        )
        return url.searchParams.get('page') === '2'
          ? HttpResponse.json(printsPage2)
          : HttpResponse.json({
              ...printsPage1,
              next_page: `${BASE}/cards/search?q=oracleid%3A${oracleId}&unique=prints&order=released&page=2`,
            })
      }),
    )
    vi.useFakeTimers()
    const promise = makeClient().listPrints(oracleId)
    await vi.runAllTimersAsync()
    const cards = await promise
    expect(queries).toEqual([
      `oracleid:${oracleId}|prints|released`,
      `oracleid:${oracleId}|prints|released`,
    ])
    expect(cards).toHaveLength(3)
    const dates = cards.map((c) => c.released_at)
    expect(dates).toEqual([...dates].sort().reverse())
    expect(new Set(cards.map((c) => c.id)).size).toBe(3)
  })

  it('returns an empty list on 404 (no results)', async () => {
    server.use(http.get(`${BASE}/cards/search`, notFound))
    expect(await makeClient().listPrints(oracleId)).toEqual([])
  })

  it('stops when has_more is true but next_page is missing', async () => {
    server.use(
      http.get(`${BASE}/cards/search`, () =>
        HttpResponse.json({ object: 'list', has_more: true, data: printsPage2.data }),
      ),
    )
    expect(await makeClient().listPrints(oracleId)).toHaveLength(1)
  })
})

describe('default instance and options', () => {
  it('exports a default client with the three lookups', () => {
    expect(typeof scryfall.getCardBySetNumber).toBe('function')
    expect(typeof scryfall.getCardByFuzzyName).toBe('function')
    expect(typeof scryfall.listPrints).toBe('function')
  })

  it('uses injected fetch, sleep and now', async () => {
    const sleeps: number[] = []
    let clock = 1000
    const fakeFetch = vi.fn(async () => Response.json(momCard))
    const client = createScryfallClient({
      baseUrl: BASE,
      fetch: fakeFetch as unknown as typeof fetch,
      now: () => clock,
      sleep: async (ms) => {
        sleeps.push(ms)
        clock += ms
      },
    })
    await client.getCardBySetNumber('mom', '1')
    await client.getCardBySetNumber('mom', '2')
    expect(fakeFetch).toHaveBeenCalledTimes(2)
    expect(sleeps).toEqual([100])
  })
})

describe('suggestNames', () => {
  it('asks /cards/autocomplete and returns at most 4 names', async () => {
    let q: string | null = null
    server.use(
      http.get(`${BASE}/cards/autocomplete`, ({ request }) => {
        q = new URL(request.url).searchParams.get('q')
        return HttpResponse.json({
          object: 'catalog',
          total_values: 5,
          data: ['Bolt Bend', 'Boltwave', 'Bolt Hound', 'Boltbender', 'Bolt of Keranos'],
        })
      }),
    )
    expect(await makeClient().suggestNames('Bolt')).toEqual([
      'Bolt Bend',
      'Boltwave',
      'Bolt Hound',
      'Boltbender',
    ])
    expect(q).toBe('Bolt')
  })

  it('returns an empty list when nothing matches', async () => {
    server.use(
      http.get(`${BASE}/cards/autocomplete`, () =>
        HttpResponse.json({ object: 'catalog', total_values: 0, data: [] }),
      ),
    )
    expect(await makeClient().suggestNames('Lightnig Bolt')).toEqual([])
  })
})
