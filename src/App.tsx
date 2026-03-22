import { useState } from 'react'
import { ModeSelect } from './components/ModeSelect'
import { GameCanvas } from './components/GameCanvas'
import { DrawMode } from './game/types'
import './App.css'

type AppMode = 'menu' | 'free-play'

function App() {
  const [mode, setMode] = useState<AppMode>('menu')
  const [drawMode, setDrawMode] = useState<DrawMode>(DrawMode.DRAW_1)

  if (mode === 'free-play') {
    return (
      <div className="app">
        <header className="app-header">
          <button
            className="back-btn"
            onClick={() => setMode('menu')}
            aria-label="Return to main menu"
          >
            ← Menu
          </button>
          <h1 className="app-title">Solitaire Daily</h1>
        </header>
        <main className="app-main">
          <GameCanvas drawMode={drawMode} />
        </main>
      </div>
    )
  }

  return (
    <div className="app">
      <ModeSelect
        onSelect={(_mode, dm) => {
          setDrawMode(dm)
          setMode('free-play')
        }}
      />
    </div>
  )
}

export default App
