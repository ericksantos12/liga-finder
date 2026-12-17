import { describe, expect, it } from 'vitest'
import { mainBackCamera } from './mainCamera'

const cam = (deviceId: string, label: string) =>
  ({ deviceId, label, kind: 'videoinput' }) as MediaDeviceInfo

describe('mainBackCamera', () => {
  it('picks camera 0 on Android, not the ultra-wide the browser may open', () => {
    // labels as Chrome on Android lists them; 2 is the 0.5× ultra-wide here
    const devices = [
      cam('front', 'camera2 1, facing front'),
      cam('ultra', 'camera2 2, facing back'),
      cam('main', 'camera2 0, facing back'),
      cam('macro', 'camera2 3, facing back'),
    ]
    expect(mainBackCamera(devices)).toBe('main')
  })

  it('picks the plain back camera on iPhone, not ultra wide or telephoto', () => {
    const devices = [
      cam('uw', 'Back Ultra Wide Camera'),
      cam('front', 'Front Camera'),
      cam('main', 'Back Camera'),
      cam('tele', 'Back Telephoto Camera'),
    ]
    expect(mainBackCamera(devices)).toBe('main')
  })

  it('picks the plain back camera on an iPhone in Portuguese, not a multi-lens one', () => {
    const devices = [
      cam('triple', 'Câmera Tripla Traseira'),
      cam('dual', 'Câmera Dupla Grande-Angular Traseira'),
      cam('uw', 'Câmera Ultra-Angular Traseira'),
      cam('main', 'Câmera Traseira'),
      cam('tele', 'Câmera Teleobjetiva Traseira'),
    ]
    expect(mainBackCamera(devices)).toBe('main')
  })

  it('reads Firefox labels on Android ("Camera 0, Facing back")', () => {
    const devices = [cam('ultra', 'Camera 2, Facing back'), cam('main', 'Camera 0, Facing back')]
    expect(mainBackCamera(devices)).toBe('main')
  })

  it('takes the first back camera that is not ultra-wide, macro or telephoto otherwise', () => {
    const devices = [cam('macro', 'Rear macro camera'), cam('main', 'Rear camera')]
    expect(mainBackCamera(devices)).toBe('main')
  })

  it('leaves the choice to the browser when cameras have no labels or none faces back', () => {
    expect(mainBackCamera([cam('a', ''), cam('b', '')])).toBeNull()
    expect(mainBackCamera([cam('front', 'Front Camera')])).toBeNull()
  })

  it('ignores microphones and speakers', () => {
    const mic = { deviceId: 'mic', label: 'back microphone', kind: 'audioinput' } as MediaDeviceInfo
    expect(mainBackCamera([mic, cam('main', 'camera2 0, facing back')])).toBe('main')
  })
})
