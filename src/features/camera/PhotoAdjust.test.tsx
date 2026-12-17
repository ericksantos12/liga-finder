import { act, fireEvent, render, screen } from '@testing-library/react'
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

// jsdom's PointerEvent ignores pointerId and isPrimary from its init (both stay 0/false): a
// MouseEvent that keeps them stands in for it
Object.defineProperty(window, 'PointerEvent', {
  configurable: true,
  value: class extends MouseEvent {
    pointerId: number
    isPrimary: boolean
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init)
      this.pointerId = init.pointerId ?? 1
      this.isPrimary = init.isPrimary ?? true
    }
  },
})

// The photo shown 100 × 200 px on screen: 1 screen px = 10 photo px.
function showPhotoAt100x200() {
  const box = screen.getByRole('img', { name: 'Foto da carta' }).parentElement!
  box.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 100, height: 200, right: 100, bottom: 200 }) as DOMRect
  return box
}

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

  it('moves a corner by dragging anywhere in its quarter of the photo, without covering it', async () => {
    const { onConfirm, read } = setup(async () => null)
    await screen.findByText(/não achei a carta/i)
    const box = showPhotoAt100x200()
    // bottom-right quarter: the finger starts at (700, 1500), far from the corner at (925, 1593)
    fireEvent.pointerDown(box, { clientX: 70, clientY: 150 })
    fireEvent.pointerMove(box, { clientX: 73, clientY: 148 })
    fireEvent.pointerUp(box)
    // top-left quarter
    fireEvent.pointerDown(box, { clientX: 10, clientY: 10 })
    fireEvent.pointerMove(box, { clientX: 15, clientY: 20 })
    fireEvent.pointerUp(box)
    read()
    expect(onConfirm).toHaveBeenCalledWith([
      { x: 125, y: 506 }, // moved by (+50, +100), not to the finger
      guide[1],
      { x: 955, y: 1573 }, // moved by (+30, −20)
      guide[3],
    ])
  })

  it('still moves a corner to the finger when its handle itself is dragged', async () => {
    const { onConfirm, read } = setup(async () => null)
    await screen.findByText(/não achei a carta/i)
    showPhotoAt100x200()
    const handle = screen.getByRole('button', { name: /canto inferior direito/i })
    fireEvent.pointerDown(handle, { clientX: 92, clientY: 159 })
    fireEvent.pointerMove(handle, { clientX: 90, clientY: 190 })
    fireEvent.pointerUp(handle)
    read()
    expect(onConfirm.mock.calls[0]![0]).toEqual([guide[0], guide[1], { x: 900, y: 1900 }, guide[3]])
  })

  it('splits the quarters at the card, not the photo, when the card is off-centre', async () => {
    // the card found in the top-left of the photo: all its corners lie in the photo's top-left
    const offCentre: Quad = [
      { x: 100, y: 100 },
      { x: 400, y: 100 },
      { x: 400, y: 520 },
      { x: 100, y: 520 },
    ]
    const { onConfirm, read } = setup(async () => offCentre)
    await screen.findByText(/confira se os cantos/i)
    const box = showPhotoAt100x200()
    // (450, 600) is right of and below the card's centre (250, 310): the bottom-right corner
    fireEvent.pointerDown(box, { clientX: 45, clientY: 60 })
    fireEvent.pointerMove(box, { clientX: 47, clientY: 61 })
    fireEvent.pointerUp(box)
    read()
    expect(onConfirm.mock.calls[0]![0][2]).toEqual({ x: 420, y: 530 })
  })

  it('ignores a second finger during a drag', async () => {
    const { onConfirm, read } = setup(async () => null)
    await screen.findByText(/não achei a carta/i)
    const box = showPhotoAt100x200()
    fireEvent.pointerDown(box, { clientX: 70, clientY: 150, pointerId: 1 })
    fireEvent.pointerDown(box, { clientX: 10, clientY: 10, pointerId: 2, isPrimary: false })
    fireEvent.pointerMove(box, { clientX: 15, clientY: 20, pointerId: 2, isPrimary: false })
    fireEvent.pointerMove(box, { clientX: 73, clientY: 148, pointerId: 1 })
    fireEvent.pointerUp(box, { pointerId: 2, isPrimary: false })
    fireEvent.pointerUp(box, { pointerId: 1 })
    read()
    expect(onConfirm).toHaveBeenCalledWith([guide[0], guide[1], { x: 955, y: 1573 }, guide[3]])
  })

  it('keeps a corner being dragged when the search finishes mid-drag', async () => {
    let finish: (q: Quad) => void = () => {}
    const { onConfirm, read } = setup(() => new Promise((done) => (finish = done)))
    const box = showPhotoAt100x200()
    fireEvent.pointerDown(box, { clientX: 70, clientY: 150 }) // bottom-right, while searching
    await act(async () => finish(found))
    fireEvent.pointerMove(box, { clientX: 73, clientY: 148 })
    fireEvent.pointerUp(box)
    read()
    // the drag goes on from where the corner was, and the search does not move the corners
    expect(onConfirm).toHaveBeenCalledWith([guide[0], guide[1], { x: 955, y: 1573 }, guide[3]])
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
