import { mulberry32 } from '../utils/prng'
import type { Card } from './types'

export function getDailySeed(): number {
  const d = new Date()
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()
}

export function getDailyStorageKey(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `sol-daily-${y}-${m}-${day}`
}

export function getChallengeNumber(): number {
  // Day 1 = 2026-03-22 (local midnight, month is 0-indexed)
  const epoch = new Date(2026, 2, 22).getTime()
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  return Math.floor((today - epoch) / 86400000) + 1
}

export function getDailyDeal(seed: number): Card[] {
  const suits: Card['suit'][] = ['S', 'H', 'D', 'C']
  const deck: Card[] = []
  for (const suit of suits) {
    for (let rank = 1; rank <= 13; rank++) {
      deck.push({ suit, rank, faceUp: false })
    }
  }

  const rng = mulberry32(seed)
  // Fisher-Yates shuffle
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }

  return deck
}

export interface DailyResult {
  played: boolean
  won: boolean
  moves: number
  emojiCard: string
  challengeNumber: number
}

export function loadDailyResult(): DailyResult | null {
  try {
    const raw = localStorage.getItem(getDailyStorageKey())
    if (!raw) return null
    const parsed = JSON.parse(raw) as DailyResult
    if (
      !parsed ||
      typeof parsed.emojiCard !== 'string' ||
      typeof parsed.moves !== 'number' ||
      typeof parsed.played !== 'boolean'
    ) return null
    return parsed
  } catch {
    return null
  }
}

export function saveDailyResult(result: DailyResult): void {
  localStorage.setItem(getDailyStorageKey(), JSON.stringify(result))
}

export function buildEmojiCard(tableau: Card[][]): string {
  // 7 emoji, one per column:
  // Empty column (length 0) → '🟩'
  // All face-up (no faceUp===false) → '🟧'
  // Has face-down cards → '🟥'
  return tableau
    .map(col => {
      if (col.length === 0) return '🟩'
      if (col.every(c => c.faceUp)) return '🟧'
      return '🟥'
    })
    .join('')
}

export function buildShareText(
  challengeNumber: number,
  emojiCard: string,
  moves: number,
  won: boolean,
): string {
  const suffix = won ? '✓' : '— unfinished'
  return `Solitaire Daily #${challengeNumber}\n${emojiCard}\nMoves: ${moves} ${suffix}\nactuallyfun.games`
}
