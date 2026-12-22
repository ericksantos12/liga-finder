import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ScryfallError, type Card, type ScryfallClient } from '../../lib/scryfall'
import { CapturePreview } from './CapturePreview'

const capture = { full: new Blob(), collectorRegion: new Blob(), nameRegion: new Blob() }
const noop = () => {}
const client = (overrides: Partial<ScryfallClient> = {}): ScryfallClient => ({
  getCardBySetNumber: async () => null,
  getCardByFuzzyName: async () => null,
  listPrints: async () => [],
  suggestNames: async () => [],
  ...overrides,
})

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:x')
  URL.revokeObjectURL = vi.fn()
})

describe('CapturePreview', () => {
  it('reads both regions and shows the name and the parsed collector line', async () => {
    const recognize = vi.fn(async () => ({
      collectorText: 'U 0114\nDSC • EN ZACK STELLA\n',
      nameText: 'Counterspell\n',
      ms: 1800,
    }))
    render(
      <CapturePreview
        capture={capture}
        onRetry={noop}
        onDone={noop}
        onFound={noop}
        recognize={recognize}
        client={client()}
      />,
    )
    expect(screen.getByRole('status')).toHaveTextContent(/lendo a carta/i)
    expect(await screen.findByText('Counterspell')).toBeInTheDocument()
    expect(screen.getByText('DSC 114 · EN')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Lido: Counterspell, DSC 114 · EN')
    expect(recognize).toHaveBeenCalledWith(capture, expect.any(AbortSignal))
  })

  it('says when the footer could not be read', async () => {
    const recognize = async () => ({ collectorText: '###', nameText: '', ms: 1 })
    render(
      <CapturePreview
        capture={capture}
        onRetry={noop}
        onDone={noop}
        onFound={noop}
        recognize={recognize}
        client={client()}
      />,
    )
    expect(await screen.findByText('Rodapé não reconhecido')).toBeInTheDocument()
    expect(screen.getByText('Nome não reconhecido')).toBeInTheDocument()
  })

  it('shows the known set code a misread one stands for (FON → FDN)', async () => {
    const recognize = async () => ({
      collectorText: 'U 0217\nFON • EN JOHANNES VOSS',
      nameText: 'Dwynen, Gilt-Leaf Daen',
      ms: 1,
    })
    render(
      <CapturePreview
        capture={capture}
        onRetry={noop}
        onDone={noop}
        onFound={noop}
        recognize={recognize}
        client={client()}
      />,
    )
    expect(await screen.findByText('FDN 217 · EN')).toBeInTheDocument()
  })

  it('shows only the number for a card printed before 2015 (no set code)', async () => {
    const recognize = async () => ({
      collectorText: 'TM C 1993 2010 WIZARDS OF THE COAST LLC 87/249',
      nameText: 'Captivating Vampire',
      ms: 1,
    })
    render(
      <CapturePreview
        capture={capture}
        onRetry={noop}
        onDone={noop}
        onFound={noop}
        recognize={recognize}
        client={client()}
      />,
    )
    expect(await screen.findByText('nº 87')).toBeInTheDocument()
  })

  it('reports a recognition failure without blocking the name search', async () => {
    const recognize = async () => Promise.reject(new Error('offline'))
    render(
      <CapturePreview
        capture={capture}
        onRetry={noop}
        onDone={noop}
        onFound={noop}
        recognize={recognize}
        client={client()}
      />,
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(/não foi possível ler a carta/i)
    expect(screen.getByRole('button', { name: 'Buscar pelo nome' })).toBeEnabled()
  })

  const SHOCK = { id: 'x', oracle_id: 'o', name: 'Shock', set: 'fdn', collector_number: '218' }
  const readShock = async () => ({ collectorText: 'C 0218\nFDN • EN', nameText: 'Shock', ms: 1 })

  it('hands over the recognized card', async () => {
    const onFound = vi.fn()
    const found = client({ getCardBySetNumber: async () => SHOCK as Card })
    render(
      <CapturePreview
        capture={capture}
        onRetry={noop}
        onDone={noop}
        onFound={onFound}
        recognize={readShock}
        client={found}
      />,
    )
    await waitFor(() => expect(onFound).toHaveBeenCalledOnce())
    expect(onFound).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'matched', card: SHOCK }),
    )
  })

  it('drops a lookup that ends after the screen closed', async () => {
    const onFound = vi.fn()
    let answer = null as unknown as (c: Card | null) => void
    const getCardBySetNumber = vi.fn(() => new Promise<Card | null>((r) => (answer = r)))
    const { unmount } = render(
      <CapturePreview
        capture={capture}
        onRetry={noop}
        onDone={noop}
        onFound={onFound}
        recognize={readShock}
        client={client({ getCardBySetNumber })}
      />,
    )
    await waitFor(() => expect(getCardBySetNumber).toHaveBeenCalled())
    unmount()
    answer(SHOCK as Card)
    await new Promise((r) => setTimeout(r, 20))
    expect(onFound).not.toHaveBeenCalled()
  })

  it('says when the card was not recognized', async () => {
    render(
      <CapturePreview
        capture={capture}
        onRetry={noop}
        onDone={noop}
        onFound={noop}
        recognize={readShock}
        client={client()}
      />,
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(/não reconheci a carta/i)
  })

  it('offers a retry without connection, and does not read the photo again', async () => {
    const onFound = vi.fn()
    const recognize = vi.fn(readShock)
    const getCardBySetNumber = vi
      .fn<ScryfallClient['getCardBySetNumber']>()
      .mockRejectedValueOnce(new ScryfallError('down', 0))
      .mockResolvedValue(SHOCK as Card)
    const flaky = client({ getCardBySetNumber })
    render(
      <CapturePreview
        capture={capture}
        onRetry={noop}
        onDone={noop}
        onFound={onFound}
        recognize={recognize}
        client={flaky}
      />,
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(/sem conexão/i)
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(screen.getByRole('heading', { name: 'Carta capturada' })).toHaveFocus()
    expect(screen.getByRole('status')).toHaveTextContent(/buscando a edição/i)
    await waitFor(() => expect(onFound).toHaveBeenCalledOnce())
    expect(recognize).toHaveBeenCalledOnce()
  })
})
