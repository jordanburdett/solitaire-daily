import { useState } from 'react'
import { ModeSelect } from './components/ModeSelect'
import { GameCanvas } from './components/GameCanvas'
import { DrawMode } from './game/types'
import {
  loadDailyResult,
  getDailySeed,
  getChallengeNumber,
} from './game/DailyChallenge'
import type { DailyResult } from './game/DailyChallenge'
import './App.css'

type AppMode = 'menu' | 'free-play' | 'daily'

function App() {
  const [mode, setMode] = useState<AppMode>('menu')
  const [drawMode, setDrawMode] = useState<DrawMode>(DrawMode.DRAW_1)
  // Read from localStorage synchronously during initial render (not in an effect)
  const [dailyResult, setDailyResult] = useState<DailyResult | null>(() => loadDailyResult())

  function handleModeSelect(selectedMode: 'free-play' | 'daily', dm: DrawMode) {
    if (selectedMode === 'daily') {
      // Reload daily result in case it changed
      const result = loadDailyResult()
      setDailyResult(result)
      setMode('daily')
    } else {
      setDrawMode(dm)
      setMode('free-play')
    }
  }

  function handleBackToMenu() {
    // Reload daily result when returning to menu (result may have been saved)
    const result = loadDailyResult()
    setDailyResult(result)
    setMode('menu')
  }

  function handlePlayFree() {
    setDrawMode(DrawMode.DRAW_1)
    setMode('free-play')
  }

  if (mode === 'free-play') {
    return (
      <div className="app">
        <header className="app-header">
          <button
            className="back-btn"
            onClick={handleBackToMenu}
            aria-label="Return to main menu"
          >
            ← Menu
          </button>
          <h1 className="app-title">Solitaire Daily</h1>
        </header>
        <main className="app-main">
          <GameCanvas drawMode={drawMode} mode="free-play" />
        </main>
      </div>
    )
  }

  if (mode === 'daily') {
    const seed = getDailySeed()
    const challengeNumber = getChallengeNumber()
    return (
      <div className="app">
        <header className="app-header">
          <button
            className="back-btn"
            onClick={handleBackToMenu}
            aria-label="Return to main menu"
          >
            ← Menu
          </button>
          <h1 className="app-title">Daily #{challengeNumber}</h1>
        </header>
        <main className="app-main">
          <GameCanvas
            drawMode={DrawMode.DRAW_1}
            mode="daily"
            dailySeed={seed}
            existingDailyResult={dailyResult}
            onPlayFree={handlePlayFree}
          />
        </main>
      </div>
    )
  }

  return (
    <div className="app">
      <ModeSelect
        onSelect={handleModeSelect}
        dailyResult={dailyResult}
      />
    </div>
  )
}

export default App
