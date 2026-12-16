import './App.css'
import { EditionPicker } from './features/edition-picker/EditionPicker'

function App() {
  return (
    <>
      <header className="app-header">
        <h1>Liga-finder</h1>
      </header>
      <main>
        <EditionPicker />
      </main>
      <footer className="app-footer">
        Não afiliado ao LigaMagic nem à Wizards of the Coast. Dados de cartas: Scryfall.
      </footer>
    </>
  )
}

export default App
