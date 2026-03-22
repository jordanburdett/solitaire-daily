import { describe, it, expect, beforeEach } from 'vitest'
import { GameEngine, DrawMode, GameStatus } from '../GameEngine'
import { MoveSourceType, MoveTargetType } from '../types'

describe('GameEngine', () => {
  let engine: GameEngine

  beforeEach(() => {
    engine = new GameEngine()
    engine.newGame(DrawMode.DRAW_1)
  })

  // Test 1: Initial deal — column n has n+1 cards, exactly 1 face-up (the top)
  it('initial deal: column n has n+1 cards, exactly 1 face-up (top)', () => {
    const state = engine.getState()
    for (let col = 0; col < 7; col++) {
      const column = state.tableau[col]
      expect(column.length).toBe(col + 1)
      const faceUpCards = column.filter(c => c.faceUp)
      expect(faceUpCards.length).toBe(1)
      expect(column[column.length - 1].faceUp).toBe(true)
    }
  })

  // Test 2: Tableau move — valid alternating-color descending move returns true
  it('valid alternating-color descending-rank tableau move returns true', () => {
    // Build a controlled state
    const state = engine.getState()
    state.tableau[0] = [
      { suit: 'S', rank: 7, faceUp: true }, // black 7
    ]
    state.tableau[1] = [
      { suit: 'H', rank: 8, faceUp: true }, // red 8
    ]
    engine._setState(state)

    const moved = engine.moveCards(
      { type: MoveSourceType.TABLEAU, index: 0, cardIndex: 0 },
      { type: MoveTargetType.TABLEAU, index: 1 },
    )
    expect(moved).toBe(true)
    const newState = engine.getState()
    expect(newState.tableau[1].length).toBe(2)
    expect(newState.tableau[1][1].suit).toBe('S')
    expect(newState.tableau[1][1].rank).toBe(7)
  })

  // Test 3: Tableau move — invalid same-color move returns false
  it('invalid same-color tableau move returns false', () => {
    const state = engine.getState()
    state.tableau[0] = [
      { suit: 'S', rank: 7, faceUp: true }, // black 7
    ]
    state.tableau[1] = [
      { suit: 'C', rank: 8, faceUp: true }, // also black 8
    ]
    engine._setState(state)

    const moved = engine.moveCards(
      { type: MoveSourceType.TABLEAU, index: 0, cardIndex: 0 },
      { type: MoveTargetType.TABLEAU, index: 1 },
    )
    expect(moved).toBe(false)
  })

  // Test 4: Foundation move — Ace to empty foundation returns true
  it('Ace to empty foundation returns true', () => {
    const state = engine.getState()
    state.foundations[0] = [] // Empty S foundation
    state.tableau[0] = [{ suit: 'S', rank: 1, faceUp: true }]
    engine._setState(state)

    const moved = engine.moveCards(
      { type: MoveSourceType.TABLEAU, index: 0, cardIndex: 0 },
      { type: MoveTargetType.FOUNDATION, index: 0 },
    )
    expect(moved).toBe(true)
    const newState = engine.getState()
    expect(newState.foundations[0].length).toBe(1)
    expect(newState.foundations[0][0].rank).toBe(1)
  })

  // Test 5: Foundation move — rank 3 to foundation with rank 1 on top returns false
  it('rank 3 to foundation with rank 1 on top returns false', () => {
    const state = engine.getState()
    state.foundations[0] = [{ suit: 'S', rank: 1, faceUp: true }] // only Ace
    state.tableau[0] = [{ suit: 'S', rank: 3, faceUp: true }]
    engine._setState(state)

    const moved = engine.moveCards(
      { type: MoveSourceType.TABLEAU, index: 0, cardIndex: 0 },
      { type: MoveTargetType.FOUNDATION, index: 0 },
    )
    expect(moved).toBe(false)
  })

  // Test 6: Draw 1 — exactly 1 card moves from stock to waste face-up
  it('Draw 1: one card moves from stock to waste face-up', () => {
    engine.newGame(DrawMode.DRAW_1)
    const before = engine.getState()
    const stockBefore = before.stock.length
    const wasteBefore = before.waste.length

    engine.drawFromStock()

    const after = engine.getState()
    expect(after.stock.length).toBe(stockBefore - 1)
    expect(after.waste.length).toBe(wasteBefore + 1)
    expect(after.waste[after.waste.length - 1].faceUp).toBe(true)
  })

  // Test 7: Draw 3 — up to 3 cards move from stock to waste
  it('Draw 3: up to 3 cards move from stock to waste', () => {
    engine.newGame(DrawMode.DRAW_3)
    const before = engine.getState()
    const stockBefore = before.stock.length
    const wasteBefore = before.waste.length

    engine.drawFromStock()

    const after = engine.getState()
    const drawn = after.waste.length - wasteBefore
    expect(drawn).toBeGreaterThanOrEqual(1)
    expect(drawn).toBeLessThanOrEqual(3)
    expect(after.stock.length).toBe(stockBefore - drawn)
    // All drawn cards should be face-up
    for (let i = wasteBefore; i < after.waste.length; i++) {
      expect(after.waste[i].faceUp).toBe(true)
    }
  })

  // Test 8: Stock recycle — empty stock draw recycles waste back to stock
  it('stock recycle: empty stock draw recycles waste back to stock', () => {
    const state = engine.getState()
    // Empty stock, put cards in waste
    const wasteCards = [
      { suit: 'S' as const, rank: 2, faceUp: true },
      { suit: 'H' as const, rank: 3, faceUp: true },
    ]
    state.stock = []
    state.waste = wasteCards
    engine._setState(state)

    engine.drawFromStock()

    const after = engine.getState()
    expect(after.waste.length).toBe(0)
    expect(after.stock.length).toBe(2)
    // Stock cards should be face-down
    for (const card of after.stock) {
      expect(card.faceUp).toBe(false)
    }
    // Order should be reversed
    expect(after.stock[0].rank).toBe(3)
    expect(after.stock[1].rank).toBe(2)
  })

  // Test 9: Auto-flip — after moving top face-up card, new top becomes face-up
  it('auto-flip: moving top face-up card exposes face-down card beneath', () => {
    const state = engine.getState()
    state.tableau[0] = [
      { suit: 'D', rank: 9, faceUp: false }, // face down
      { suit: 'S', rank: 8, faceUp: true },  // top, face up
    ]
    state.tableau[1] = [
      { suit: 'H', rank: 9, faceUp: true }, // red 9, valid target for black 8
    ]
    engine._setState(state)

    const moved = engine.moveCards(
      { type: MoveSourceType.TABLEAU, index: 0, cardIndex: 1 },
      { type: MoveTargetType.TABLEAU, index: 1 },
    )
    expect(moved).toBe(true)

    const after = engine.getState()
    expect(after.tableau[0].length).toBe(1)
    expect(after.tableau[0][0].faceUp).toBe(true) // was face-down, now flipped
  })

  // Test 10: Win detection — all 4 foundations with 13 cards sets WON status
  it('win detection: all foundations complete sets gameStatus to WON', () => {
    const state = engine.getState()
    const suits: Array<'S' | 'H' | 'D' | 'C'> = ['S', 'H', 'D', 'C']
    for (let i = 0; i < 4; i++) {
      state.foundations[i] = Array.from({ length: 13 }, (_, r) => ({
        suit: suits[i],
        rank: r + 1,
        faceUp: true,
      }))
    }
    state.gameStatus = GameStatus.PLAYING
    engine._setState(state)

    engine.checkWinCondition()

    const after = engine.getState()
    expect(after.gameStatus).toBe(GameStatus.WON)
  })
})
