import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PhotoAdjust } from './PhotoAdjust'
import type { Quad } from './warp'

// 1000 × 2000 portrait photo; default corners = the guide: 850 wide, 850·88/63 = 1187 tall,
// top at (2000 − 1187.3) / 2 = 406.
const photo = { width: 1000, height: 2000, data: new Uint8ClampedArray(4) } as unknown as ImageData
const guide: Quad = [
  { x: 75, y: 406 },
  { x: 925, y: 406 },
  { x: 925, y: 1593 },
  { x: 75, y: 1593 },
]
const found: Quad = [
  { x: 200, y: 600 },
  { x: 800, y: 610 },
  { x: 810, y: 1450 },
  { x: 190, y: 1440 },
]

function setup(detect: () => Promise<Quad | null>) {
  const onConfirm = vi.fn()
  render(<PhotoAdjust photo={photo} onConfirm={onConfirm} onBack={() => {}} detect={detect} />)
  return {
    onConfirm,
    read: () => fireEvent.click(screen.getByRole('button', { name: 'Ler carta' })),
  }
}

describe('PhotoAdjust', () => {
  it('moves the corners to the card it finds', async () => {
    const { onConfirm, read } = setup(async () => found)
    expect(screen.getByRole('status')).toHaveTextContent('Procurando a carta…')
    expect(
      await screen.findByText('Confira se os cantos estão na borda da carta.'),
    ).toBeInTheDocument()
    read()
    expect(onConfirm).toHaveBeenCalledWith(found)
  })

  it('keeps the guide corners and says so when no card is found', async () => {
    const { onConfirm, read } = setup(async () => null)
    expect(await screen.findByText(/não achei a carta/i)).toBeInTheDocument()
    read()
    expect(onConfirm).toHaveBeenCalledWith(guide)
  })

  it('moves a corner with the arrow keys (Shift for bigger steps)', async () => {
    const { onConfirm, read } = setup(async () => null)
    await screen.findByText(/não achei a carta/i)
    const corner = screen.getByRole('button', { name: /canto superior esquerdo/i })
    fireEvent.keyDown(corner, { key: 'ArrowRight' }) // 0.5% of 1000 px
    fireEvent.keyDown(corner, { key: 'ArrowDown', shiftKey: true }) // 2% of 1000 px
    read()
    expect(onConfirm.mock.calls[0]![0][0]).toEqual({ x: 80, y: 426 })
  })

  it('does not undo a corner moved before the search finished', async () => {
    let finish: (q: Quad) => void = () => {}
    const { onConfirm, read } = setup(() => new Promise((r) => (finish = r)))
    fireEvent.keyDown(screen.getByRole('button', { name: /canto inferior direito/i }), {
      key: 'ArrowLeft',
    })
    finish(found)
    await screen.findByText('Confira se os cantos estão na borda da carta.')
    read()
    expect(onConfirm.mock.calls[0]![0][2]).toEqual({ x: 920, y: 1593 })
  })
})
