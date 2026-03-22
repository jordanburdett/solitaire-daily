import { useEffect, useState } from 'react'
import type { DailyResult } from '../game/DailyChallenge'
import { buildShareText, getChallengeNumber } from '../game/DailyChallenge'

interface StreakData {
  count: number
  lastWonDate: string // 'YYYY-MM-DD'
}

function getTodayString(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function getYesterdayString(): string {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function loadStreak(): StreakData {
  try {
    const raw = localStorage.getItem('sol-streak')
    if (!raw) return { count: 0, lastWonDate: '' }
    return JSON.parse(raw) as StreakData
  } catch {
    return { count: 0, lastWonDate: '' }
  }
}

function saveStreak(data: StreakData): void {
  localStorage.setItem('sol-streak', JSON.stringify(data))
}

function computeStreak(won: boolean): number {
  const today = getTodayString()
  const yesterday = getYesterdayString()
  const streak = loadStreak()

  if (!won) {
    // Lost: don't update streak
    return streak.lastWonDate === today
      ? streak.count
      : streak.lastWonDate === yesterday
        ? streak.count
        : 0
  }

  // Won today — update if we haven't already credited today
  if (streak.lastWonDate === today) {
    // Already recorded today's win
    return streak.count
  }

  let newCount: number
  if (streak.lastWonDate === yesterday) {
    // Consecutive day
    newCount = streak.count + 1
  } else {
    // Streak broken or first win
    newCount = 1
  }

  saveStreak({ count: newCount, lastWonDate: today })
  return newCount
}

interface ResultCardProps {
  result: DailyResult
  onPlayFree: () => void
}

export function ResultCard({ result, onPlayFree }: ResultCardProps) {
  const emojis = result.emojiCard.split(/(?<=\p{Emoji})/u).filter(Boolean)
  const [visibleCount, setVisibleCount] = useState(0)
  const [copied, setCopied] = useState(false)
  const streak = computeStreak(result.won)

  // Reveal emoji one at a time with 120ms delay
  useEffect(() => {
    if (visibleCount >= emojis.length) return
    const timer = setTimeout(() => {
      setVisibleCount(v => v + 1)
    }, 120)
    return () => clearTimeout(timer)
  }, [visibleCount, emojis.length])

  const shareText = buildShareText(
    result.challengeNumber,
    result.emojiCard,
    result.moves,
    result.won,
  )

  function handleShare() {
    navigator.clipboard.writeText(shareText).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }).catch(() => {
      // Clipboard unavailable — fail silently
    })
  }

  return (
    <div className="result-card" role="dialog" aria-label="Daily challenge result">
      <div className="result-card__inner">
        <h2 className="result-card__title">
          Solitaire Daily #{getChallengeNumber()}
        </h2>

        <p className={`result-card__status ${result.won ? 'result-card__status--win' : 'result-card__status--loss'}`}>
          {result.won ? 'Solved!' : 'Unfinished'}
        </p>

        <div className="result-card__emoji-row" aria-label="Board snapshot">
          {emojis.map((emoji, i) => (
            <span
              key={i}
              className={`result-card__emoji ${i < visibleCount ? 'result-card__emoji--visible' : ''}`}
              aria-hidden="true"
            >
              {emoji}
            </span>
          ))}
        </div>

        <p className="result-card__moves">
          Moves: <strong>{result.moves}</strong>
        </p>

        {streak > 0 && (
          <p className="result-card__streak">
            {streak === 1 ? '1 day streak' : `${streak} day streak`}
          </p>
        )}

        <div className="result-card__actions">
          <button
            className="result-card__btn result-card__btn--share"
            onClick={handleShare}
            aria-label="Copy result to clipboard"
          >
            {copied ? 'Copied!' : 'Share'}
          </button>
          <button
            className="result-card__btn result-card__btn--free"
            onClick={onPlayFree}
            aria-label="Play free-play mode"
          >
            Play Free
          </button>
        </div>
      </div>
    </div>
  )
}
