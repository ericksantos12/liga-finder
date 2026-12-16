import { describe, expect, it } from 'vitest'
import { cleanName } from './cleanName'

describe('cleanName', () => {
  it.each([
    ['name bar borders read as brackets and bars', '[ Counterspell |\n', 'Counterspell'],
    ['commas stay', '| Jace, the Mind Sculptor |\n', 'Jace, the Mind Sculptor'],
    ['apostrophes stay', "[ Urza's Saga ]", "Urza's Saga"],
    ['stray trailing quote goes', "Lightning Bolt'", 'Lightning Bolt'],
    ['accents and ligatures stay', '( Æther Vial )', 'Æther Vial'],
    ['Portuguese name', '[ Anulação ]', 'Anulação'],
    ['hyphenated name', '{ Hand-to-Hand |', 'Hand-to-Hand'],
    ['split card slashes stay', '[ Fire // Ice ]', 'Fire // Ice'],
    ['keeps the line with most letters', 'ee\n[ Lightning Bolt |\n~', 'Lightning Bolt'],
    ['inner spaces collapsed', 'Lightning    Bolt', 'Lightning Bolt'],
    ['nothing readable', '| ~ =\n', ''],
    ['leading +2 stays', '[ +2 Mace |', '+2 Mace'],
    ['art fragments lose to a real word', '[ Counterspell |\nCe NO E oe te od Pp', 'Counterspell'],
    ['short words still count when the line has a long one', 'Ox of Agonas\nx', 'Ox of Agonas'],
    ['an apostrophe keeps a word whole', "| Na'ar Isle |\nNa ar Is le", "Na'ar Isle"],
    [
      'closing quote and parenthesis stay',
      '| Kongming, "Sleeping Dragon" |',
      'Kongming, "Sleeping Dragon"',
    ],
    ['decomposed accents are recomposed', '[ Anulac\u0327a\u0303o ]', 'Anulação'],
  ])('%s', (_case, input, expected) => {
    expect(cleanName(input)).toBe(expected)
  })
})
