import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CameraCapture } from './CameraCapture'

vi.mock('./capture', () => ({
  cropToBlobs: vi.fn(async () => ({
    full: new Blob(['f']),
    collectorRegion: new Blob(['c']),
    nameRegion: new Blob(['n']),
  })),
}))

function fakeStream(torch = false) {
  const track = {
    stop: vi.fn(),
    getCapabilities: () => (torch ? { torch: true } : {}),
    applyConstraints: vi.fn(async () => {}),
  }
  return { track, stream: { getTracks: () => [track], getVideoTracks: () => [track] } }
}

function setMedia(getUserMedia: (() => Promise<unknown>) | undefined) {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: getUserMedia ? { getUserMedia: vi.fn(getUserMedia) } : undefined,
  })
}

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ width: 630, height: 880, close() {} })),
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const noop = () => {}

describe('CameraCapture', () => {
  it('asks for the back camera and shows the permission state meanwhile', async () => {
    setMedia(() => new Promise(() => {}))
    render(<CameraCapture onCapture={noop} onCancel={noop} />)
    expect(screen.getByText(/pedindo acesso à câmera/i)).toBeInTheDocument()
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith({
      video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
      audio: false,
    })
  })

  it('shows the guide and the capture button once the camera is live', async () => {
    const { stream } = fakeStream()
    setMedia(async () => stream)
    render(<CameraCapture onCapture={noop} onCancel={noop} />)
    expect(await screen.findByRole('button', { name: 'Capturar' })).toBeInTheDocument()
    expect(screen.getByTestId('card-guide')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /lanterna/i })).not.toBeInTheDocument()
  })

  it('offers the torch only when the track supports it', async () => {
    const { stream, track } = fakeStream(true)
    setMedia(async () => stream)
    render(<CameraCapture onCapture={noop} onCancel={noop} />)
    const torch = await screen.findByRole('button', { name: /lanterna/i })
    expect(torch).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(torch)
    await waitFor(() => expect(torch).toHaveAttribute('aria-pressed', 'true'))
    expect(track.applyConstraints).toHaveBeenCalledWith({ advanced: [{ torch: true }] })
  })

  it('falls back to a photo when permission is denied', async () => {
    setMedia(async () => {
      throw new DOMException('denied', 'NotAllowedError')
    })
    render(<CameraCapture onCapture={noop} onCancel={noop} />)
    expect(await screen.findByText(/sem acesso à câmera/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Escolher foto' })).toBeInTheDocument()
  })

  it('falls back to a photo when the browser has no camera API', () => {
    setMedia(undefined)
    render(<CameraCapture onCapture={noop} onCancel={noop} />)
    expect(screen.getByText(/não abre a câmera/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Escolher foto' })).toBeInTheDocument()
  })

  it('shows an error with retry for other failures', async () => {
    let calls = 0
    const { stream } = fakeStream()
    setMedia(async () => {
      if (calls++ === 0) throw new DOMException('busy', 'NotReadableError')
      return stream
    })
    render(<CameraCapture onCapture={noop} onCancel={noop} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByRole('button', { name: 'Capturar' })).toBeInTheDocument()
  })

  it('stops the camera when the screen closes', async () => {
    const { stream, track } = fakeStream()
    setMedia(async () => stream)
    const { unmount } = render(<CameraCapture onCapture={noop} onCancel={noop} />)
    await screen.findByRole('button', { name: 'Capturar' })
    unmount()
    expect(track.stop).toHaveBeenCalled()
  })

  it('stops a stream that arrives after the screen closed', async () => {
    const { stream, track } = fakeStream()
    let resolve: (s: unknown) => void = () => {}
    setMedia(() => new Promise((r) => (resolve = r)))
    const { unmount } = render(<CameraCapture onCapture={noop} onCancel={noop} />)
    unmount()
    resolve(stream)
    await waitFor(() => expect(track.stop).toHaveBeenCalled())
  })

  it('crops an uploaded photo and hands over the regions', async () => {
    setMedia(undefined)
    const onCapture = vi.fn()
    render(<CameraCapture onCapture={onCapture} onCancel={noop} />)
    const file = new File(['x'], 'card.jpg', { type: 'image/jpeg' })
    fireEvent.change(screen.getByLabelText('Foto da carta'), { target: { files: [file] } })
    await waitFor(() => expect(onCapture).toHaveBeenCalled())
    expect(Object.keys(onCapture.mock.calls[0]![0])).toEqual([
      'full',
      'collectorRegion',
      'nameRegion',
    ])
  })

  it('goes back on "Voltar"', () => {
    setMedia(undefined)
    const onCancel = vi.fn()
    render(<CameraCapture onCapture={noop} onCancel={onCancel} />)
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }))
    expect(onCancel).toHaveBeenCalled()
  })
})
