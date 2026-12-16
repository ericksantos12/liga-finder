import { fireEvent, render, screen, within } from '@testing-library/react'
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
    render(<EditionPicker client={fakeClient()} suggestedPrintId="m11-149" />)
    search('Lightning Bolt')
    const first = (await screen.findAllByRole('button', { name: /Masters|Magic/ }))[0]
    expect(first).toHaveAccessibleName(/Magic 2011/)
    expect(first).toHaveAttribute('aria-current', 'true')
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
})
