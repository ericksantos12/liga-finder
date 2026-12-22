import { useState } from 'react'
import './App.css'
import { CameraCapture } from './features/camera/CameraCapture'
import { CapturePreview } from './features/camera/CapturePreview'
import type { Capture } from './features/camera/capture'
import { EditionPicker } from './features/edition-picker/EditionPicker'
import type { Found } from './features/recognition/recognize'

type Screen =
  | { name: 'search'; focus?: 'name' | 'scan'; found?: Found }
  | { name: 'camera' }
  | { name: 'preview'; capture: Capture }

function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'search' })
  const toSearch = (focus: 'name' | 'scan') => setScreen({ name: 'search', focus })

  if (screen.name === 'camera') {
    return (
      <CameraCapture
        onCapture={(capture) => setScreen({ name: 'preview', capture })}
        onCancel={() => toSearch('scan')}
      />
    )
  }

  return (
    <>
      <header className="app-header">
        <h1>Liga-finder</h1>
        {screen.name === 'search' && (
          <button
            type="button"
            className="btn-secondary"
            // Back from the camera: focus returns to where the user left.
            autoFocus={screen.focus === 'scan'}
            onClick={() => setScreen({ name: 'camera' })}
          >
            Escanear carta
          </button>
        )}
      </header>
      <main>
        {screen.name === 'preview' ? (
          <CapturePreview
            capture={screen.capture}
            onRetry={() => setScreen({ name: 'camera' })}
            onDone={() => toSearch('name')}
            onFound={(found) => setScreen({ name: 'search', found })}
          />
        ) : (
          <EditionPicker autoFocus={screen.focus === 'name'} found={screen.found} />
        )}
      </main>
      <footer className="app-footer">
        Não afiliado ao LigaMagic nem à Wizards of the Coast. Dados de cartas: Scryfall.
      </footer>
    </>
  )
}

export default App
