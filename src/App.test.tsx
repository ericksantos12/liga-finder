import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('App', () => {
  it('shows the app name as the main heading', () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: 'Liga-finder' })).toBeInTheDocument()
  })

  it('explains what the app does in Portuguese', () => {
    render(<App />)
    expect(screen.getByText(/edição certa no LigaMagic/i)).toBeInTheDocument()
  })
})
