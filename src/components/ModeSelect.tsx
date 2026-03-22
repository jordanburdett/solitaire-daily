import { DrawMode } from '../game/types'

interface ModeSelectProps {
  onSelect: (mode: 'free-play', drawMode: DrawMode) => void
}

export function ModeSelect({ onSelect }: ModeSelectProps) {
  return (
    <div className="mode-select" role="main">
      <h1 className="mode-select__title">Solitaire Daily</h1>
      <p className="mode-select__subtitle">Classic Klondike Solitaire</p>
      <div className="mode-select__cards">
        <div className="mode-card">
          <h2>Free Play</h2>
          <p>Play at your own pace with unlimited undo. Choose your draw mode below.</p>
          <div className="mode-card__actions">
            <button
              className="mode-btn mode-btn--draw1"
              onClick={() => onSelect('free-play', DrawMode.DRAW_1)}
              aria-label="Free Play — Draw 1 card at a time"
            >
              Draw 1
            </button>
            <button
              className="mode-btn mode-btn--draw3"
              onClick={() => onSelect('free-play', DrawMode.DRAW_3)}
              aria-label="Free Play — Draw 3 cards at a time"
            >
              Draw 3
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
