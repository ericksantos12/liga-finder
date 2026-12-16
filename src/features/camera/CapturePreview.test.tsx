import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CapturePreview } from './CapturePreview'

const capture = { full: new Blob(), collectorRegion: new Blob(), nameRegion: new Blob() }
const noop = () => {}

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
    render(<CapturePreview capture={capture} onRetry={noop} onDone={noop} recognize={recognize} />)
    expect(screen.getByRole('status')).toHaveTextContent(/lendo a carta/i)
    expect(await screen.findByText('Counterspell')).toBeInTheDocument()
    expect(screen.getByText('DSC 114 · EN')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Lido: Counterspell, DSC 114 · EN')
    expect(recognize).toHaveBeenCalledWith(capture, expect.any(AbortSignal))
  })

  it('says when the footer could not be read', async () => {
    const recognize = async () => ({ collectorText: '###', nameText: '', ms: 1 })
    render(<CapturePreview capture={capture} onRetry={noop} onDone={noop} recognize={recognize} />)
    expect(await screen.findByText('Rodapé não reconhecido')).toBeInTheDocument()
    expect(screen.getByText('Nome não reconhecido')).toBeInTheDocument()
  })

  it('shows the known set code a misread one stands for (FON → FDN)', async () => {
    const recognize = async () => ({
      collectorText: 'U 0217\nFON • EN JOHANNES VOSS',
      nameText: 'Dwynen, Gilt-Leaf Daen',
      ms: 1,
    })
    render(<CapturePreview capture={capture} onRetry={noop} onDone={noop} recognize={recognize} />)
    expect(await screen.findByText('FDN 217 · EN')).toBeInTheDocument()
  })

  it('shows only the number for a card printed before 2015 (no set code)', async () => {
    const recognize = async () => ({
      collectorText: 'TM C 1993 2010 WIZARDS OF THE COAST LLC 87/249',
      nameText: 'Captivating Vampire',
      ms: 1,
    })
    render(<CapturePreview capture={capture} onRetry={noop} onDone={noop} recognize={recognize} />)
    expect(await screen.findByText('nº 87')).toBeInTheDocument()
  })

  it('reports a recognition failure without blocking the name search', async () => {
    const recognize = async () => Promise.reject(new Error('offline'))
    render(<CapturePreview capture={capture} onRetry={noop} onDone={noop} recognize={recognize} />)
    expect(await screen.findByRole('alert')).toHaveTextContent(/não foi possível ler a carta/i)
    expect(screen.getByRole('button', { name: 'Buscar pelo nome' })).toBeEnabled()
  })
})
