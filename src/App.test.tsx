import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'

vi.mock('./features/ocr/recognizer', () => ({
  recognizer: { recognizeRegions: () => new Promise(() => {}) },
}))

vi.mock('./features/camera/CameraCapture', () => ({
  CameraCapture: (p: { onCapture: (c: object) => void; onCancel: () => void }) => (
    <div>
      <button
        onClick={() =>
          p.onCapture({ full: new Blob(), collectorRegion: new Blob(), nameRegion: new Blob() })
        }
      >
        Capturar
      </button>
      <button onClick={p.onCancel}>Voltar</button>
    </div>
  ),
}))

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:x')
  URL.revokeObjectURL = vi.fn()
})

describe('App', () => {
  it('shows the app name as the main heading', () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: 'Liga-finder' })).toBeInTheDocument()
  })

  it('explains what the app does in Portuguese and opens on the card search', () => {
    render(<App />)
    expect(screen.getByText(/achar a edição certa/i)).toBeInTheDocument()
    expect(screen.getByLabelText('Nome da carta')).toBeInTheDocument()
  })

  it('states it is not affiliated with LigaMagic', () => {
    render(<App />)
    expect(screen.getByText(/não afiliado ao ligamagic/i)).toBeInTheDocument()
  })

  it('opens the camera and returns to the search', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Escanear carta' }))
    expect(screen.queryByLabelText('Nome da carta')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }))
    expect(screen.getByLabelText('Nome da carta')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Escanear carta' })).toHaveFocus()
  })

  it('shows the captured card and its regions, then goes to the name search', async () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: 'Escanear carta' }))
    fireEvent.click(screen.getByRole('button', { name: 'Capturar' }))
    expect(screen.getByRole('heading', { name: 'Carta capturada' })).toHaveFocus()
    expect(await screen.findByRole('img', { name: 'Carta capturada' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Recorte do nome' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Recorte do rodapé' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Capturar de novo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Capturar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Buscar pelo nome' }))
    expect(screen.getByLabelText('Nome da carta')).toHaveFocus()
    expect(URL.revokeObjectURL).toHaveBeenCalled()
  })
})
