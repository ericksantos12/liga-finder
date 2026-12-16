import { useState } from 'react'
import './App.css'
import { CameraCapture } from './features/camera/CameraCapture'
import { CapturePreview } from './features/camera/CapturePreview'
import type { Capture } from './features/camera/capture'
import { EditionPicker } from './features/edition-picker/EditionPicker'

type Screen =
  { name: 'search'; focus?: boolean } | { name: 'camera' } | { name: 'preview'; capture: Capture }

function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'search' })
  const toSearch = (focus = false) => setScreen({ name: 'search', focus })

  if (screen.name === 'camera') {
    return (
      <CameraCapture
        onCapture={(capture) => setScreen({ name: 'preview', capture })}
        onCancel={() => toSearch()}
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
            onDone={() => toSearch(true)}
          />
        ) : (
          <EditionPicker autoFocus={screen.focus} />
        )}
      </main>
      <footer className="app-footer">
        Não afiliado ao LigaMagic nem à Wizards of the Coast. Dados de cartas: Scryfall.
      </footer>
    </>
  )
}

export default App
