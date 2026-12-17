import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CameraCapture } from './CameraCapture'
import { cropToBlobs } from './capture'

// OpenCV is not loaded in jsdom: the card is "found" at these corners.
const FOUND = [
  { x: 100, y: 80 },
  { x: 520, y: 90 },
  { x: 530, y: 800 },
  { x: 90, y: 790 },
]
vi.mock('./detectCard', () => ({ detectCard: vi.fn(async () => FOUND) }))

vi.mock('./capture', () => ({
  cropToBlobs: vi.fn(async () => ({
    full: new Blob(['f']),
    collectorRegion: new Blob(['c']),
    nameRegion: new Blob(['n']),
  })),
}))

function fakeStream(torch = false, deviceId = 'main') {
  const listeners: Record<string, () => void> = {}
  const track = {
    listeners,
    getSettings: () => ({ deviceId }),
    addEventListener: (type: string, fn: () => void) => (listeners[type] = fn),
    stop: vi.fn(),
    getCapabilities: () => (torch ? { torch: true } : {}),
    applyConstraints: vi.fn(async () => {}),
  }
  return { track, stream: { getTracks: () => [track], getVideoTracks: () => [track] } }
}

function setMedia(
  getUserMedia: ((c?: MediaStreamConstraints) => Promise<unknown>) | undefined,
  devices: Partial<MediaDeviceInfo>[] = [],
) {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: getUserMedia
      ? { getUserMedia: vi.fn(getUserMedia), enumerateDevices: vi.fn(async () => devices) }
      : undefined,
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

// jsdom has no canvas: a 2D context that hands back blank pixels is enough here
function fakeCanvas() {
  const pixels = (w: number, h: number) => ({
    width: w,
    height: h,
    data: new Uint8ClampedArray(w * h * 4),
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage: vi.fn(),
    putImageData: vi.fn(),
    getImageData: (_x: number, _y: number, w: number, h: number) => pixels(w, h),
    createImageData: pixels,
  } as unknown as CanvasRenderingContext2D)
}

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

  it('switches to the main back camera when the browser opened the ultra-wide', async () => {
    const ultra = fakeStream(false, 'ultra')
    const main = fakeStream(false, 'main')
    const getUserMedia = vi.fn(async (c?: MediaStreamConstraints) =>
      (c?.video as MediaTrackConstraints | undefined)?.deviceId ? main.stream : ultra.stream,
    )
    setMedia(getUserMedia, [
      { kind: 'videoinput', deviceId: 'ultra', label: 'camera2 2, facing back' },
      { kind: 'videoinput', deviceId: 'main', label: 'camera2 0, facing back' },
    ])
    const { container } = render(<CameraCapture onCapture={noop} onCancel={noop} />)
    await screen.findByRole('button', { name: 'Capturar' })
    expect(getUserMedia).toHaveBeenLastCalledWith({
      video: expect.objectContaining({ deviceId: { exact: 'main' } }),
      audio: false,
    })
    expect(container.querySelector('video')!.srcObject).toBe(main.stream)
    expect(ultra.track.stop).toHaveBeenCalled()
  })

  it('keeps the camera the browser opened when it already is the main one', async () => {
    const { stream } = fakeStream(false, 'main')
    const getUserMedia = vi.fn(async () => stream)
    setMedia(getUserMedia, [
      { kind: 'videoinput', deviceId: 'main', label: 'camera2 0, facing back' },
      { kind: 'videoinput', deviceId: 'ultra', label: 'camera2 2, facing back' },
    ])
    render(<CameraCapture onCapture={noop} onCancel={noop} />)
    await screen.findByRole('button', { name: 'Capturar' })
    expect(getUserMedia).toHaveBeenCalledTimes(1)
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
    expect(screen.getByRole('button', { name: 'Usar foto' })).toBeInTheDocument()
  })

  it('falls back to a photo when the browser has no camera API', () => {
    setMedia(undefined)
    render(<CameraCapture onCapture={noop} onCancel={noop} />)
    expect(screen.getByText(/não abre a câmera/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Usar foto' })).toBeInTheDocument()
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

  it('turns the camera off while a photo is adjusted and back on after "Voltar"', async () => {
    const first = fakeStream()
    const second = fakeStream()
    setMedia(vi.fn().mockResolvedValueOnce(first.stream).mockResolvedValueOnce(second.stream))
    fakeCanvas()
    const { container } = render(<CameraCapture onCapture={noop} onCancel={noop} />)
    await screen.findByRole('button', { name: 'Capturar' })
    const file = new File(['x'], 'card.jpg', { type: 'image/jpeg' })
    fireEvent.change(screen.getByLabelText('Foto da carta'), { target: { files: [file] } })

    await screen.findByRole('button', { name: 'Ler carta' })
    expect(first.track.stop).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }))

    await screen.findByRole('button', { name: 'Capturar' })
    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(2)
    expect(container.querySelector('video')!.srcObject).toBe(second.stream)
  })

  it('lets the corners of an uploaded photo be checked, then crops the flattened card', async () => {
    setMedia(undefined)
    fakeCanvas()
    const onCapture = vi.fn()
    render(<CameraCapture onCapture={onCapture} onCancel={noop} />)
    const file = new File(['x'], 'card.jpg', { type: 'image/jpeg' })
    fireEvent.change(screen.getByLabelText('Foto da carta'), { target: { files: [file] } })

    expect(
      await screen.findByText('Confira se os cantos estão na borda da carta.'),
    ).toBeInTheDocument()
    expect(onCapture).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Ler carta' }))

    await waitFor(() => expect(onCapture).toHaveBeenCalled())
    expect(Object.keys(onCapture.mock.calls[0]![0])).toEqual([
      'full',
      'collectorRegion',
      'nameRegion',
    ])
    // 1000 px card (63:88 → 1397 px tall) with an 8% margin: 80 px each side, 112 px top and bottom
    const [, frame, card] = vi.mocked(cropToBlobs).mock.calls.at(-1)!
    expect(frame).toMatchObject({ width: 1160, height: 1621 })
    expect(card).toEqual({ x: 80, y: 112, width: 1000, height: 1397 })
  })

  it('goes back on "Voltar"', () => {
    setMedia(undefined)
    const onCancel = vi.fn()
    render(<CameraCapture onCapture={noop} onCancel={onCancel} />)
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }))
    expect(onCancel).toHaveBeenCalled()
  })

  it('crops the frame under the on-screen guide when capturing', async () => {
    const { stream } = fakeStream()
    setMedia(async () => stream)
    // Portrait phone: 400 × 800 view showing a 1080 × 1920 frame (object-fit: cover).
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: 400,
      bottom: 800,
      width: 400,
      height: 800,
      toJSON() {},
    })
    Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', {
      configurable: true,
      get: () => 1080,
    })
    Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', {
      configurable: true,
      get: () => 1920,
    })
    const onCapture = vi.fn()
    render(<CameraCapture onCapture={onCapture} onCancel={noop} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Capturar' }))
    await waitFor(() => expect(onCapture).toHaveBeenCalled())
    // guide in view: 30,163 340×475 → scale 800/1920, 25 px cut each side → ×2.4
    expect(vi.mocked(cropToBlobs).mock.calls.at(-1)?.slice(1)).toEqual([
      { width: 1080, height: 1920 },
      { x: 132, y: 391, width: 816, height: 1140 },
    ])
    // @ts-expect-error restore jsdom's own getters
    delete HTMLVideoElement.prototype.videoWidth
    // @ts-expect-error restore jsdom's own getters
    delete HTMLVideoElement.prototype.videoHeight
  })

  it('offers a retry when the camera stops (app sent to the background)', async () => {
    const { stream, track } = fakeStream()
    setMedia(async () => stream)
    render(<CameraCapture onCapture={noop} onCancel={noop} />)
    await screen.findByRole('button', { name: 'Capturar' })
    act(() => track.listeners.ended?.())
    expect(await screen.findByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument()
  })

  it('does not get stuck when a photo cannot be read and there is no camera', async () => {
    setMedia(undefined)
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => Promise.reject(new Error('heic'))),
    )
    render(<CameraCapture onCapture={noop} onCancel={noop} />)
    const input = screen.getByLabelText('Foto da carta')
    fireEvent.change(input, { target: { files: [new File(['x'], 'a.heic')] } })
    expect(await screen.findByText(/não foi possível usar essa imagem/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Usar foto' })).toBeInTheDocument()
  })

  it('lets a photo already taken be chosen, not only a new one', () => {
    setMedia(undefined)
    render(<CameraCapture onCapture={noop} onCancel={noop} />)
    const input = screen.getByLabelText('Foto da carta')
    expect(input).toHaveAttribute('accept', 'image/*')
    // `capture` makes the phone open its camera directly, with no gallery to pick from
    expect(input).not.toHaveAttribute('capture')
  })

  it('keeps the photo option next to the torch', async () => {
    const { stream } = fakeStream(true)
    setMedia(async () => stream)
    render(<CameraCapture onCapture={noop} onCancel={noop} />)
    await screen.findByRole('button', { name: /lanterna/i })
    expect(screen.getByRole('button', { name: 'Usar foto' })).toBeInTheDocument()
  })

  it('moves focus into the camera screen', () => {
    setMedia(undefined)
    render(<CameraCapture onCapture={noop} onCancel={noop} />)
    expect(screen.getByRole('region', { name: 'Escanear carta' })).toHaveFocus()
  })
})
