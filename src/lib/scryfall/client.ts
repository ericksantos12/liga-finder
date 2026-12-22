import { ScryfallError } from './errors'
import type { Card, CardFace, CardLang, ImageUris } from './types'

export interface ScryfallClientOptions {
  baseUrl?: string
  fetch?: typeof fetch
  sleep?: (ms: number) => Promise<void>
  now?: () => number
  /** Minimum gap between request starts (Scryfall asks for 50-100 ms). */
  minIntervalMs?: number
  /** Total attempts for a request that keeps answering 429. */
  maxAttempts?: number
  /** First backoff delay after a 429; doubles on each retry. */
  backoffBaseMs?: number
}

export interface ScryfallClient {
  getCardBySetNumber(set: string, number: string, lang?: CardLang): Promise<Card | null>
  getCardByFuzzyName(name: string): Promise<Card | null>
  listPrints(oracleId: string): Promise<Card[]>
  /** Up to 4 card names that start like `name`, for "did you mean". */
  suggestNames(name: string): Promise<string[]>
}

interface RawList {
  data: unknown[]
  has_more?: boolean
  next_page?: string
}

const DEFAULT_BASE_URL = 'https://api.scryfall.com'

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

type Raw = Record<string, unknown>

function mapImages(raw: unknown): ImageUris | undefined {
  const { small, normal } = (raw ?? {}) as Partial<ImageUris>
  return small !== undefined && normal !== undefined ? { small, normal } : undefined
}

function mapFace(raw: Raw): CardFace {
  const face: CardFace = { name: raw.name as string }
  if (typeof raw.printed_name === 'string') face.printed_name = raw.printed_name
  const images = mapImages(raw.image_uris)
  if (images) face.image_uris = images
  return face
}

function mapCard(raw: Raw): Card {
  const card: Card = {
    id: raw.id as string,
    // reversible cards carry it on the faces only
    oracle_id: (raw.oracle_id ?? (raw.card_faces as Raw[] | undefined)?.[0]?.oracle_id) as string,
    name: raw.name as string,
    lang: raw.lang as string,
    set: raw.set as string,
    set_name: raw.set_name as string,
    collector_number: raw.collector_number as string,
    released_at: raw.released_at as string,
  }
  if (typeof raw.printed_name === 'string') card.printed_name = raw.printed_name
  const images = mapImages(raw.image_uris)
  if (images) card.image_uris = images
  if (Array.isArray(raw.card_faces)) card.card_faces = (raw.card_faces as Raw[]).map(mapFace)
  return card
}

export function createScryfallClient(options: ScryfallClientOptions = {}): ScryfallClient {
  const baseUrl = options.baseUrl ?? DEFAULT_BASE_URL
  const doFetch = options.fetch ?? ((input, init) => fetch(input, init))
  const sleep = options.sleep ?? defaultSleep
  const now = options.now ?? Date.now
  const minIntervalMs = options.minIntervalMs ?? 100
  const maxAttempts = options.maxAttempts ?? 3
  const backoffBaseMs = options.backoffBaseMs ?? 500

  // Global queue: requests are serialized and started >= minIntervalMs apart.
  let queue: Promise<unknown> = Promise.resolve()
  let lastStart = Number.NEGATIVE_INFINITY

  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(task)
    queue = run.catch(() => undefined)
    return run
  }

  async function waitTurn(): Promise<void> {
    const wait = lastStart + minIntervalMs - now()
    if (wait > 0) await sleep(wait)
    lastStart = now()
  }

  async function attempt(url: string): Promise<Response> {
    await waitTurn()
    try {
      return await doFetch(url, { headers: { Accept: 'application/json' } })
    } catch (cause) {
      throw new ScryfallError(`Network error requesting ${url}: ${String(cause)}`, 0)
    }
  }

  async function request(url: string): Promise<unknown> {
    for (let n = 1; ; n++) {
      const response = await attempt(url)
      if (response.status === 429 && n < maxAttempts) {
        await sleep(backoffBaseMs * 2 ** (n - 1))
        continue
      }
      if (response.status === 404) return null
      const body: unknown = await response.json().catch(() => undefined)
      if (response.ok && body !== undefined) return body
      const err = (body ?? {}) as { code?: string; details?: string }
      throw new ScryfallError(
        err.details ?? `Scryfall request failed with status ${response.status}`,
        response.status,
        err.code,
        err.details,
      )
    }
  }

  const cache = new Map<string, Promise<unknown>>()

  function getJson(url: string): Promise<unknown> {
    const cached = cache.get(url)
    if (cached) return cached
    const pending = enqueue(() => request(url))
    cache.set(url, pending)
    pending.catch(() => cache.delete(url))
    return pending
  }

  async function getCard(url: string): Promise<Card | null> {
    const raw = await getJson(url)
    return raw === null ? null : mapCard(raw as Raw)
  }

  async function searchCards(url: string): Promise<Card[]> {
    const cards: Card[] = []
    let next: string | undefined = url
    while (next) {
      const page = (await getJson(next)) as RawList | null
      if (page === null) break
      cards.push(...(page.data as Raw[]).map(mapCard))
      next = page.has_more ? page.next_page : undefined
    }
    return cards
  }

  const endpoint = (path: string, params?: Record<string, string>) => {
    const query = params ? `?${new URLSearchParams(params)}` : ''
    return `${baseUrl}${path}${query}`
  }

  async function getCardBySetNumber(set: string, number: string, lang?: CardLang) {
    const segments = [set, number, ...(lang ? [lang] : [])].map(encodeURIComponent)
    return getCard(endpoint(`/cards/${segments.join('/')}`))
  }

  async function getCardByFuzzyName(name: string) {
    // Exact name in any language first: fuzzy always finds *some* English card ("Raio" → a Samurai).
    const wanted = name.replace(/"/g, '').trim().toLowerCase()
    const hits = await searchCards(
      endpoint('/cards/search', { q: `!"${wanted}"`, include_multilingual: 'true' }),
    )
    // "!name" also hits cards with a face of that name ("Emeritus of Conflict // Lightning Bolt").
    const match = hits.find(
      (c) => c.name.toLowerCase() === wanted || c.printed_name?.toLowerCase() === wanted,
    )
    if (match?.lang === 'en') return match
    if (match) return (await getCardBySetNumber(match.set, match.collector_number, 'en')) ?? match
    return getCard(endpoint('/cards/named', { fuzzy: name }))
  }

  async function suggestNames(name: string) {
    const raw = (await getJson(endpoint('/cards/autocomplete', { q: name }))) as {
      data: string[]
    } | null
    return raw?.data.slice(0, 4) ?? []
  }

  async function listPrints(oracleId: string) {
    const cards = await searchCards(
      endpoint('/cards/search', { q: `oracleid:${oracleId}`, unique: 'prints', order: 'released' }),
    )
    return cards.sort((a, b) => b.released_at.localeCompare(a.released_at))
  }

  return { getCardBySetNumber, getCardByFuzzyName, listPrints, suggestNames }
}

export const scryfall = createScryfallClient()
