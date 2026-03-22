import { DrawMode } from '../game/types'
import { getChallengeNumber } from '../game/DailyChallenge'
import type { DailyResult } from '../game/DailyChallenge'

interface ModeSelectProps {
  onSelect: (mode: 'free-play' | 'daily', drawMode: DrawMode) => void
  dailyResult?: DailyResult | null
}

export function ModeSelect({ onSelect, dailyResult }: ModeSelectProps) {
  const challengeNumber = getChallengeNumber()
  const dailyPlayed = dailyResult?.played === true

  return (
    <div className="mode-select" role="main">
      <h1 className="mode-select__title">Solitaire Daily</h1>
      <p className="mode-select__subtitle">Classic Klondike Solitaire</p>
      <div className="mode-select__cards">
        <div className="mode-card mode-card--daily">
          <div className="mode-card__header">
            <h2>Daily Challenge</h2>
            <span className="mode-card__number">#{challengeNumber}</span>
          </div>
          <p>One puzzle per day, same deal for everyone. Draw 1 mode. One attempt — make it count.</p>
          {dailyPlayed && (
            <div className="mode-card__badge mode-card__badge--completed" aria-label="Today's challenge completed">
              {dailyResult.won ? 'Completed' : 'Played'}
            </div>
          )}
          <div className="mode-card__actions">
            <button
              className="mode-btn mode-btn--daily"
              onClick={() => onSelect('daily', DrawMode.DRAW_1)}
              aria-label={dailyPlayed ? 'View today\'s daily challenge result' : 'Play today\'s daily challenge'}
            >
              {dailyPlayed ? 'View Result' : 'Play'}
            </button>
          </div>
        </div>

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
