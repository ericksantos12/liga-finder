import { editDistance, parseCollectorLine, snapSetCode } from '../../lib/collector'
import { ScryfallError, type Card, type ScryfallClient } from '../../lib/scryfall'
import { cleanName } from '../ocr/cleanName'
import type { OcrResult } from '../ocr/recognizer'

export type Found = {
  /** 'matched': `card` is the exact edition. 'choosing': the person picks one of `prints`. */
  status: 'matched' | 'choosing'
  card: Card
  prints: Card[]
  /** Prints the footer points to, when choosing. */
  suggestedIds: string[]
}
export type Recognition = Found | { status: 'failed'; reason: 'unrecognized' | 'offline' }

const MIN_SIMILARITY = 0.6

const plain = (s: string) =>
  s
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]/gu, '')
    .trim()

/** 1 for the same name, 0 for nothing in common; accents, case and punctuation do not count. */
export function nameSimilarity(a: string, b: string): number {
  const [x, y] = [plain(a), plain(b)]
  const longest = Math.max(x.length, y.length)
  return longest ? 1 - editDistance(x, y) / longest : 0
}

// A double-faced card shows one face's name, printed in its own language.
const namesOf = (c: Card) =>
  [c, ...(c.card_faces ?? [])].flatMap((f) => [f.name, f.printed_name ?? '']).filter(Boolean)
const hasName = (c: Card, name: string) =>
  namesOf(c).some((n) => nameSimilarity(n, name) >= MIN_SIMILARITY)

const sameNumber = (c: Card, number: string) =>
  c.collector_number.toLowerCase().replace(/^0+(?=\d)|[★†]/g, '') === number

/** From the text OCR read on the card to its exact edition, or to the editions it may be. */
export function recognize({ client }: { client: ScryfallClient }) {
  async function matched(card: Card, prints?: Card[]): Promise<Found> {
    // shortcut: if the list fails to load, the grid shows only this edition; add a retry there if
    // it proves common. The match stands without the list.
    const list = prints ?? (await client.listPrints(card.oracle_id).catch(() => []))
    // the footer may lead to a Portuguese printing; the list has its English one
    const listed = list.find(
      (c) => c.set === card.set && c.collector_number === card.collector_number,
    )
    return {
      status: 'matched',
      card: listed ?? card,
      prints: listed ? list : [card, ...list],
      suggestedIds: [],
    }
  }

  async function lookUp(ocr: Pick<OcrResult, 'nameText' | 'collectorText'>): Promise<Recognition> {
    const name = cleanName(ocr.nameText)
    const footer = parseCollectorLine(ocr.collectorText)
    const snapped = footer?.set ? snapSetCode(footer.set) : null
    const set = snapped?.set ?? footer?.set // unknown code: maybe a set newer than our list
    const lang = footer?.lang === 'pt' ? 'pt' : undefined
    const byFooter =
      footer && set
        ? ((await client.getCardBySetNumber(set, footer.number, lang)) ??
          // not every Portuguese printing is on Scryfall
          (lang ? await client.getCardBySetNumber(set, footer.number) : null))
        : null

    if (byFooter) {
      // without a name to confirm it, only a footer read with no correction is trusted
      const sure = name
        ? hasName(byFooter, name)
        : footer?.confidence === 'high' && !snapped?.corrected
      if (sure) return matched(byFooter)
    }

    const byName = name ? await client.getCardByFuzzyName(name) : null
    // the name leads to the footer's card after all (it was read in another language)
    if (byFooter && byName && byName.oracle_id === byFooter.oracle_id) return matched(byFooter)

    const card = byName ?? byFooter
    if (!card) return { status: 'failed', reason: 'unrecognized' }
    const prints = await client.listPrints(card.oracle_id)
    const numbered = footer ? prints.filter((c) => sameNumber(c, footer.number)) : []
    // fuzzy search may return an unrelated card: the number alone does not confirm it
    if (footer && !footer.set && numbered.length === 1 && hasName(card, name))
      return matched(numbered[0]!, prints)

    const isFooter = (c: Card) =>
      c.set === byFooter?.set && c.collector_number === byFooter.collector_number
    const listed = prints.find(isFooter)
    // the footer names another card: it goes in the list too, the name may be the misread one
    const stray = byFooter && !listed ? [byFooter] : []
    const suggested = listed ? [listed] : [...numbered, ...stray]
    return {
      status: 'choosing',
      card,
      prints: [...stray, ...prints],
      suggestedIds: suggested.map((c) => c.id),
    }
  }

  return async (ocr: Pick<OcrResult, 'nameText' | 'collectorText'>): Promise<Recognition> => {
    try {
      return await lookUp(ocr)
    } catch (e) {
      // 4xx: Scryfall rejected the text we read, trying again would not help
      const rejected =
        e instanceof ScryfallError && e.status >= 400 && e.status < 500 && e.status !== 429
      return { status: 'failed', reason: rejected ? 'unrecognized' : 'offline' }
    }
  }
}
