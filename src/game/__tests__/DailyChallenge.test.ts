import { describe, it, expect } from 'vitest'
import {
  getDailySeed,
  getDailyDeal,
  getDailyStorageKey,
  getChallengeNumber,
  buildEmojiCard,
  buildShareText,
} from '../DailyChallenge'
import type { Card } from '../types'

describe('DailyChallenge', () => {
  // Test 1: getDailySeed() returns a number representing current date
  it('getDailySeed() returns a number', () => {
    const seed = getDailySeed()
    expect(typeof seed).toBe('number')
    // Should be a number like 20260322 — 8 digits
    expect(seed).toBeGreaterThan(20000000)
    expect(seed).toBeLessThan(99999999)
  })

  // Test 2: Same seed produces identical 52-card shuffle order (deterministic)
  it('same seed produces identical 52-card shuffle order', () => {
    const seed = 20260322
    const deal1 = getDailyDeal(seed)
    const deal2 = getDailyDeal(seed)
    expect(deal1.length).toBe(52)
    expect(deal2.length).toBe(52)
    for (let i = 0; i < 52; i++) {
      expect(deal1[i].suit).toBe(deal2[i].suit)
      expect(deal1[i].rank).toBe(deal2[i].rank)
    }
  })

  // Test 3: Different seeds produce different shuffle orders
  it('different seeds produce different shuffle orders', () => {
    const deal1 = getDailyDeal(20260322)
    const deal2 = getDailyDeal(20260323)
    // Check at least one card differs somewhere in the first 10 positions
    const anyDiffers = deal1
      .slice(0, 10)
      .some((c, i) => c.suit !== deal2[i].suit || c.rank !== deal2[i].rank)
    expect(anyDiffers).toBe(true)
  })

  // Test 4: getDailyStorageKey() returns 'sol-daily-YYYY-MM-DD' format with correct today's date
  it('getDailyStorageKey() returns correct format with today\'s date', () => {
    const key = getDailyStorageKey()
    const d = new Date()
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    expect(key).toBe(`sol-daily-${y}-${m}-${day}`)
  })

  // Test 5: getChallengeNumber() returns >= 1 (since 2026-03-22)
  it('getChallengeNumber() returns >= 1', () => {
    const num = getChallengeNumber()
    expect(num).toBeGreaterThanOrEqual(1)
  })

  // Test 6: buildEmojiCard: empty column → '🟩'
  it('buildEmojiCard: empty column maps to green square', () => {
    const tableau: Card[][] = [[], [], [], [], [], [], []]
    const result = buildEmojiCard(tableau)
    expect(result).toBe('🟩🟩🟩🟩🟩🟩🟩')
  })

  // Test 7: buildEmojiCard: all face-up column → '🟧'
  it('buildEmojiCard: all face-up column maps to orange square', () => {
    const allFaceUp: Card[] = [
      { suit: 'S', rank: 5, faceUp: true },
      { suit: 'H', rank: 4, faceUp: true },
    ]
    const tableau: Card[][] = [allFaceUp, [], [], [], [], [], []]
    const result = buildEmojiCard(tableau)
    expect(result[0]).not.toBe('🟥')
    // Check just the first column maps to orange
    expect(result.startsWith('🟧')).toBe(true)
  })

  // Test 8: buildEmojiCard: column with face-down card → '🟥'
  it('buildEmojiCard: column with face-down card maps to red square', () => {
    const hasFaceDown: Card[] = [
      { suit: 'S', rank: 5, faceUp: false },
      { suit: 'H', rank: 4, faceUp: true },
    ]
    const tableau: Card[][] = [hasFaceDown, [], [], [], [], [], []]
    const result = buildEmojiCard(tableau)
    expect(result.startsWith('🟥')).toBe(true)
  })

  // Test 9: buildShareText format correct for a win
  it('buildShareText produces correct format for a win', () => {
    const text = buildShareText(5, '🟥🟧🟩🟥🟧🟩🟥', 42, true)
    expect(text).toBe(
      'Solitaire Daily #5\n🟥🟧🟩🟥🟧🟩🟥\nMoves: 42 ✓\nactuallyfun.games',
    )
  })

  // Test 10: buildShareText format correct for unfinished
  it('buildShareText produces correct format for unfinished', () => {
    const text = buildShareText(5, '🟥🟧🟩🟥🟧🟩🟥', 17, false)
    expect(text).toBe(
      'Solitaire Daily #5\n🟥🟧🟩🟥🟧🟩🟥\nMoves: 17 — unfinished\nactuallyfun.games',
    )
  })
})
