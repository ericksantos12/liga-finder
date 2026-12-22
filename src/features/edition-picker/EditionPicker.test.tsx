import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { axe } from 'vitest-axe'
import { describe, expect, it, vi } from 'vitest'
import { buildLigaMagicUrl } from '../../lib/ligamagic'
import type { Card, ScryfallClient } from '../../lib/scryfall'
import { EditionPicker } from './EditionPicker'

const img = (id: string) => ({
  small: `https://img.test/${id}-s.jpg`,
  normal: `https://img.test/${id}-n.jpg`,
})
const print = (
  set: string,
  set_name: string,
  collector_number: string,
  released_at: string,
): Card => ({
  id: `${set}-${collector_number}`,
  oracle_id: 'bolt-oracle',
  name: 'Lightning Bolt',
  lang: 'en',
  set,
  set_name,
  collector_number,
  released_at,
  image_uris: img(`${set}-${collector_number}`),
})

const BOLT = print('2x2', 'Double Masters 2022', '117', '2022-07-08')
const PRINTS = [
  BOLT,
  print('a25', 'Masters 25', '141', '2018-03-16'),
  print('m11', 'Magic 2011', '149', '2010-07-16'),
]

function fakeClient(overrides: Partial<ScryfallClient> = {}): ScryfallClient {
  return {
    getCardBySetNumber: vi.fn(async () => null),
    getCardByFuzzyName: vi.fn(async (name: string) => (/bolt|raio/i.test(name) ? BOLT : null)),
    listPrints: vi.fn(async () => PRINTS),
    suggestNames: vi.fn(async () => []),
    ...overrides,
  }
}

const search = (text: string) =>
  fireEvent.change(screen.getByLabelText('Nome da carta'), { target: { value: text } })

const pocket = (name: RegExp) => screen.findByRole('button', { name })

describe('EditionPicker', () => {
  it('shows a hint before anything is typed', () => {
    render(<EditionPicker client={fakeClient()} />)
    expect(screen.getByText(/digite o nome em português ou inglês/i)).toBeInTheDocument()
  })

  it('finds the card by English name, lists its prints newest first and links the chosen one', async () => {
    const client = fakeClient()
    render(<EditionPicker client={client} />)
    search('Lightning Bolt')

    expect(await screen.findByRole('heading', { name: 'Lightning Bolt' })).toBeInTheDocument()
    const pockets = within(screen.getByRole('list', { name: /edições/i })).getAllByRole('button')
    expect(pockets.map((b) => b.getAttribute('aria-label'))).toEqual([
      expect.stringMatching(/Double Masters 2022/),
      expect.stringMatching(/Masters 25/),
      expect.stringMatching(/Magic 2011/),
    ])

    fireEvent.click(await pocket(/Magic 2011/))
    const link = await screen.findByRole('link', { name: /ver no ligamagic/i })
    expect(link).toHaveAttribute(
      'href',
      buildLigaMagicUrl({ nameEn: 'Lightning Bolt', setCode: 'm11', collectorNumber: '149' }),
    )
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'))
    expect(client.listPrints).toHaveBeenCalledWith('bolt-oracle')
  })

  it('reaches the same card from the Portuguese name', async () => {
    const client = fakeClient()
    render(<EditionPicker client={client} />)
    search('Raio')
    expect(await screen.findByRole('heading', { name: 'Lightning Bolt' })).toBeInTheDocument()
    expect(client.getCardByFuzzyName).toHaveBeenCalledWith('Raio')
  })

  it('puts the suggested edition first and marks it', async () => {
    render(
      <EditionPicker
        client={fakeClient()}
        found={{ status: 'choosing', card: BOLT, prints: PRINTS, suggestedIds: ['m11-149'] }}
      />,
    )
    const first = (await screen.findAllByRole('button', { name: /Masters|Magic/ }))[0]
    expect(first).toHaveAccessibleName(/Magic 2011/)
    expect(first).toHaveAttribute('aria-current', 'true')
  })

  it('opens on the grid when the scanner left the edition open, and drops the marks on a new search', async () => {
    render(
      <EditionPicker
        client={fakeClient()}
        found={{ status: 'choosing', card: BOLT, prints: PRINTS, suggestedIds: ['m11-149'] }}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Lightning Bolt' })).toHaveFocus()
    expect(screen.getByText(/o que o rodapé da foto indica/)).toBeInTheDocument()
    search('Raio')
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Magic 2011/ })).not.toHaveAttribute(
        'aria-current',
      ),
    )
  })

  it('names a suggested card that is not an edition of the one found, and leaves it out of the count', () => {
    const shock = { ...print('fdn', 'Foundations', '218', '2015-11-15'), name: 'Shock' }
    const prints = [shock, ...PRINTS]
    render(
      <EditionPicker
        client={fakeClient()}
        found={{ status: 'choosing', card: BOLT, prints, suggestedIds: [shock.id] }}
      />,
    )
    expect(screen.getByText('Shock')).toBeInTheDocument()
    expect(screen.getByText(/^3 edições/)).toBeInTheDocument()
    // newest to oldest, though the suggested one comes first
    expect(screen.getByText('2022–2010')).toBeInTheDocument()
  })

  it('opens on the edition the scanner matched, with the others one tap away', async () => {
    const m11 = PRINTS[2]!
    render(
      <EditionPicker
        client={fakeClient()}
        found={{ status: 'matched', card: m11, prints: PRINTS, suggestedIds: [] }}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Lightning Bolt' })).toHaveFocus()
    expect(screen.getByRole('link', { name: /ver no ligamagic/i })).toHaveAttribute(
      'href',
      buildLigaMagicUrl({ nameEn: 'Lightning Bolt', setCode: 'm11', collectorNumber: '149' }),
    )
    fireEvent.click(screen.getByRole('button', { name: /outras edições/i }))
    expect(screen.getByRole('button', { name: /Masters 25/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Magic 2011/ })).toHaveFocus()
  })

  it('filters editions by set code, name or year and can clear an empty filter', async () => {
    render(<EditionPicker client={fakeClient()} />)
    search('Lightning Bolt')
    await pocket(/Magic 2011/)

    const filter = screen.getByLabelText(/filtrar edições/i)
    fireEvent.change(filter, { target: { value: '2018' } })
    expect(screen.getAllByRole('button', { name: /Masters|Magic/ })).toHaveLength(1)
    fireEvent.change(filter, { target: { value: 'M11' } })
    expect(screen.getByRole('button', { name: /Magic 2011/ })).toBeInTheDocument()

    fireEvent.change(filter, { target: { value: 'zzz' } })
    expect(screen.getByText(/nenhuma edição com esse filtro/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /limpar filtro/i }))
    expect(screen.getAllByRole('button', { name: /Masters|Magic/ })).toHaveLength(3)
  })

  it('shows the year span of the listed editions', async () => {
    render(<EditionPicker client={fakeClient()} />)
    search('Lightning Bolt')
    await pocket(/Magic 2011/)
    expect(screen.getByText('2022–2010')).toBeInTheDocument()
  })

  it('tells when no card matches', async () => {
    render(<EditionPicker client={fakeClient()} />)
    search('xyzzy')
    expect(await screen.findByText(/nenhuma carta encontrada/i)).toBeInTheDocument()
  })

  it('shows a network error and retries', async () => {
    const getCardByFuzzyName = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(BOLT)
    render(<EditionPicker client={fakeClient({ getCardByFuzzyName })} />)
    search('Lightning Bolt')

    expect(await screen.findByRole('alert')).toHaveTextContent(/não foi possível buscar/i)
    fireEvent.click(screen.getByRole('button', { name: /tentar de novo/i }))
    expect(await screen.findByRole('heading', { name: 'Lightning Bolt' })).toBeInTheDocument()
  })

  it('shows the Portuguese name of the chosen printing and passes it to LigaMagic', async () => {
    const getCardBySetNumber = vi.fn(async () => ({ ...BOLT, lang: 'pt', printed_name: 'Raio' }))
    render(<EditionPicker client={fakeClient({ getCardBySetNumber })} />)
    search('Lightning Bolt')
    fireEvent.click(await pocket(/Magic 2011/))

    expect(await screen.findByText('Raio')).toBeInTheDocument()
    expect(getCardBySetNumber).toHaveBeenCalledWith('m11', '149', 'pt')
    expect(screen.getByRole('link', { name: /ver no ligamagic/i })).toHaveAttribute(
      'href',
      buildLigaMagicUrl({
        nameEn: 'Lightning Bolt',
        namePt: 'Raio',
        setCode: 'm11',
        collectorNumber: '149',
      }),
    )
  })

  it('goes back to the editions and starts a new search', async () => {
    render(<EditionPicker client={fakeClient()} />)
    search('Lightning Bolt')
    fireEvent.click(await pocket(/Magic 2011/))

    fireEvent.click(await screen.findByRole('button', { name: /outras edições/i }))
    expect(await pocket(/Masters 25/)).toBeInTheDocument()

    fireEvent.click(await pocket(/Magic 2011/))
    fireEvent.click(await screen.findByRole('button', { name: /buscar outra/i }))
    expect(screen.getByLabelText('Nome da carta')).toHaveValue('')
    expect(screen.getByLabelText('Nome da carta')).toHaveFocus()
  })

  it('does not search names shorter than 3 letters', async () => {
    const client = fakeClient()
    render(<EditionPicker client={client} />)
    search('Ra')
    await new Promise((done) => setTimeout(done, 400))
    expect(client.getCardByFuzzyName).not.toHaveBeenCalled()
    expect(screen.queryByText(/nenhuma carta encontrada/i)).not.toBeInTheDocument()
    expect(screen.getByText(/digite o nome/i)).toBeInTheDocument()
  })

  it('offers tappable name suggestions when the name is not found', async () => {
    const getCardByFuzzyName = vi.fn(async (name: string) => (name === 'Boltwave' ? BOLT : null))
    const suggestNames = vi.fn(async () => ['Bolt Bend', 'Boltwave'])
    render(<EditionPicker client={fakeClient({ getCardByFuzzyName, suggestNames })} />)
    search('Bolt')

    expect(await screen.findByText(/você quis dizer/i)).toBeInTheDocument()
    expect(suggestNames).toHaveBeenCalledWith('Bolt')
    fireEvent.click(screen.getByRole('button', { name: 'Boltwave' }))
    expect(screen.getByLabelText('Nome da carta')).toHaveValue('Boltwave')
    expect(await screen.findByRole('heading', { name: 'Lightning Bolt' })).toBeInTheDocument()
  })

  it('filters by collector number as printed on the card, with or without the set code', async () => {
    render(<EditionPicker client={fakeClient()} />)
    search('Lightning Bolt')
    await pocket(/Magic 2011/)
    const filter = screen.getByLabelText(/filtrar edições/i)
    const shown = () => screen.getAllByRole('button', { name: /Masters|Magic/ })

    for (const text of ['149', 'M11 149', 'm11 0149']) {
      fireEvent.change(filter, { target: { value: text } })
      expect(shown().map((b) => b.getAttribute('aria-label'))).toEqual([
        expect.stringMatching(/Magic 2011/),
      ])
    }
  })

  it('moves focus to the result title, and back to the chosen print on "Outras edições"', async () => {
    render(<EditionPicker client={fakeClient()} />)
    search('Lightning Bolt')
    fireEvent.click(await pocket(/Magic 2011/))

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Lightning Bolt' })).toHaveFocus(),
    )
    fireEvent.click(screen.getByRole('button', { name: /outras edições/i }))
    await waitFor(() => expect(screen.getByRole('button', { name: /Magic 2011/ })).toHaveFocus())
  })

  it('has no axe violations on the search, editions and result screens', async () => {
    const { container } = render(<EditionPicker client={fakeClient()} />)
    expect((await axe(container)).violations).toEqual([])

    search('Lightning Bolt')
    const m11 = await pocket(/Magic 2011/)
    expect((await axe(container)).violations).toEqual([])

    fireEvent.click(m11)

    await screen.findByRole('link', { name: /ver no ligamagic/i })
    expect((await axe(container)).violations).toEqual([])
  })

  it('does not open a print from the previous card while a new search loads', async () => {
    const COUNTER = { ...BOLT, id: 'cs', oracle_id: 'cs-oracle', name: 'Counterspell' }
    let release: (c: Card) => void = () => {}
    const getCardByFuzzyName = vi.fn(async (name: string) =>
      /counter/i.test(name) ? new Promise<Card>((done) => (release = done)) : BOLT,
    )
    const listPrints = vi.fn(async (id: string) => (id === 'cs-oracle' ? [COUNTER] : PRINTS))
    render(<EditionPicker client={fakeClient({ getCardByFuzzyName, listPrints })} />)
    search('Lightning Bolt')
    const oldPocket = await pocket(/Magic 2011/)

    search('Counterspell')
    fireEvent.click(oldPocket)
    await waitFor(() => expect(getCardByFuzzyName).toHaveBeenCalledWith('Counterspell'))
    release(COUNTER)

    expect(await screen.findByRole('heading', { name: 'Counterspell' })).toBeInTheDocument()
    await new Promise((done) => setTimeout(done, 250))
    expect(screen.queryByRole('link', { name: /ver no ligamagic/i })).not.toBeInTheDocument()
  })

  it('matches the collector number exactly, not as a prefix', async () => {
    render(<EditionPicker client={fakeClient()} />)
    search('Lightning Bolt')
    await pocket(/Magic 2011/)
    fireEvent.change(screen.getByLabelText(/filtrar edições/i), { target: { value: '14' } })
    expect(screen.getByText(/nenhuma edição com esse filtro/i)).toBeInTheDocument()
  })
})
