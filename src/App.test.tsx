import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from './App'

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
})
