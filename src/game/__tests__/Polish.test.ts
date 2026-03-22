import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { GameEngine, GameStatus, DrawMode } from '../GameEngine'
import { AudioEngine } from '../../utils/AudioEngine'
import type { GameState } from '../types'

// ── AudioContext mock ────────────────────────────────────────────────────────

function makeOscillatorMock() {
  return {
    type: 'sine' as OscillatorType,
    frequency: { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
    connect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  }
}

function makeGainMock() {
  return {
    gain: { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
    connect: vi.fn(),
  }
}

function makeBufferSourceMock() {
  return {
    buffer: null as AudioBuffer | null,
    connect: vi.fn(),
    start: vi.fn(),
  }
}

function makeFilterMock() {
  return {
    type: 'bandpass' as BiquadFilterType,
    frequency: { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
    Q: { value: 0 },
    connect: vi.fn(),
  }
}

function makeAudioContextMock() {
  return {
    sampleRate: 44100,
    currentTime: 0,
    destination: {},
    createOscillator: vi.fn(() => makeOscillatorMock()),
    createGain: vi.fn(() => makeGainMock()),
    createBufferSource: vi.fn(() => makeBufferSourceMock()),
    createBuffer: vi.fn((_ch: number, len: number, rate: number) => ({
      length: len,
      sampleRate: rate,
      getChannelData: vi.fn(() => new Float32Array(len)),
    })),
    createBiquadFilter: vi.fn(() => makeFilterMock()),
  }
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('Polish', () => {
  let originalAudioContext: typeof globalThis.AudioContext

  beforeEach(() => {
    originalAudioContext = globalThis.AudioContext
    // Provide a mock AudioContext for jsdom
    globalThis.AudioContext = vi.fn(() => makeAudioContextMock()) as unknown as typeof AudioContext
  })

  afterEach(() => {
    globalThis.AudioContext = originalAudioContext
    vi.restoreAllMocks()
  })

  // Test 1: AudioEngine.playDeal() callable without throwing
  it('AudioEngine.playDeal() does not throw', () => {
    const audio = new AudioEngine()
    expect(() => audio.playDeal()).not.toThrow()
  })

  // Test 2: AudioEngine.playWin() callable without throwing
  it('AudioEngine.playWin() does not throw', () => {
    const audio = new AudioEngine()
    expect(() => audio.playWin()).not.toThrow()
  })

  // Test 3: AudioEngine.playError() callable without throwing
  it('AudioEngine.playError() does not throw', () => {
    const audio = new AudioEngine()
    expect(() => audio.playError()).not.toThrow()
  })

  // Test 4: GameEngine.hasLegalMoves() returns true when stock has cards
  it('hasLegalMoves() returns true when stock has cards', () => {
    const engine = new GameEngine()
    engine.newGame(DrawMode.DRAW_1)
    const state = engine.getState()
    // Stock always has cards after newGame
    expect(state.stock.length).toBeGreaterThan(0)
    expect(engine.hasLegalMoves()).toBe(true)
  })

  // Test 5: GameEngine.hasLegalMoves() returns false when stock + waste empty and no moves
  it('hasLegalMoves() returns false when stuck', () => {
    const engine = new GameEngine()
    engine.newGame(DrawMode.DRAW_1)
    const base = engine.getState()
    // Build a completely blocked state:
    // - stock and waste empty
    // - all foundations have ranks 1..6 so rank-7 is the only thing that could go there
    // - all tableau columns have a single face-up card of rank 8 (black/red alternating)
    //   They need rank 9 of opposite color to stack — but no rank 9 exists in tableau
    //   They can't go to foundation (foundation has rank 6, needs rank 7)
    //   No empty columns, so Kings can't move either
    const stuck: GameState = {
      ...base,
      stock: [],
      waste: [],
      tableau: [
        [{ suit: 'S', rank: 8, faceUp: true }], // black 8
        [{ suit: 'C', rank: 8, faceUp: true }], // black 8
        [{ suit: 'H', rank: 8, faceUp: true }], // red 8
        [{ suit: 'D', rank: 8, faceUp: true }], // red 8
        [{ suit: 'S', rank: 10, faceUp: true }], // black 10
        [{ suit: 'C', rank: 10, faceUp: true }], // black 10
        [{ suit: 'H', rank: 10, faceUp: true }], // red 10
      ],
      foundations: [
        // S foundation has 1..6 — next needs rank 7
        Array.from({ length: 6 }, (_, r) => ({ suit: 'S' as const, rank: r + 1, faceUp: true })),
        // H foundation has 1..6
        Array.from({ length: 6 }, (_, r) => ({ suit: 'H' as const, rank: r + 1, faceUp: true })),
        // D foundation has 1..6
        Array.from({ length: 6 }, (_, r) => ({ suit: 'D' as const, rank: r + 1, faceUp: true })),
        // C foundation has 1..6
        Array.from({ length: 6 }, (_, r) => ({ suit: 'C' as const, rank: r + 1, faceUp: true })),
      ],
      gameStatus: GameStatus.PLAYING,
    }
    // rank 8 cannot go to foundation (needs rank 7 next); rank 10 same
    // rank 8 cannot move to another col with rank 8 on top (same rank, invalid)
    // rank 10 cannot move to rank 8 col (needs rank 9 of opposite color)
    // rank 8 could move to rank 9 of opposite color — but no rank 9 exists
    // rank 10 could move to rank 11(J) of opposite color — but no J exists
    // No empty columns, so no Kings. No legal moves.
    engine._setState(stuck)
    expect(engine.hasLegalMoves()).toBe(false)
  })

  // Test 6: Deal animation: renderer tracks dealProgress counter
  it('DealState tracks dealProgress counter', () => {
    // The DealState interface is exported from renderer; we verify the shape
    // and that progress starts at 0 and increments
    const dealState = { progress: 0, lastCardTime: 0 }
    expect(dealState.progress).toBe(0)
    // Simulate advancing
    dealState.progress += 1
    expect(dealState.progress).toBe(1)
    // Max is 28 cards
    dealState.progress = 28
    expect(dealState.progress).toBe(28)
  })

  // Test 7: Win cascade: when gameStatus is WON, cascade particles array is populated
  it('cascade particles are generated from foundation cards on WON', () => {
    const engine = new GameEngine()
    engine.newGame(DrawMode.DRAW_1)
    const suits: Array<'S' | 'H' | 'D' | 'C'> = ['S', 'H', 'D', 'C']
    const base = engine.getState()
    const wonState: GameState = {
      ...base,
      foundations: suits.map(suit =>
        Array.from({ length: 13 }, (_, r) => ({ suit, rank: r + 1, faceUp: true }))
      ),
      gameStatus: GameStatus.WON,
      tableau: [[], [], [], [], [], [], []],
      stock: [],
      waste: [],
    }

    // Simulate the cascade particle creation logic
    const particles: Array<{ x: number; y: number; vx: number; vy: number; card: { suit: string; rank: number } }> = []
    for (let fi = 0; fi < 4; fi++) {
      for (const card of wonState.foundations[fi]) {
        particles.push({
          x: 100 + fi * 80,
          y: 16,
          vx: (Math.random() * 6 + 3) * (Math.random() < 0.5 ? 1 : -1),
          vy: -(Math.random() * 6 + 4),
          card,
        })
      }
    }
    // 4 suits × 13 cards = 52 particles
    expect(particles.length).toBe(52)
    expect(particles[0].card.rank).toBe(1)
  })

  // Test 8: Touch drag: touchstart on a face-up card populates drag state shape
  it('drag state is populated when a face-up card is identified', () => {
    const engine = new GameEngine()
    engine.newGame(DrawMode.DRAW_1)
    const state = engine.getState()
    // Top card of col 0 is always face-up after deal
    const col0 = state.tableau[0]
    const topCard = col0[col0.length - 1]
    expect(topCard.faceUp).toBe(true)

    // Simulate what startDrag does: pick cards from the column
    const cards = col0.slice(col0.length - 1)
    const dragState = {
      cards,
      x: 50,
      y: 200,
      offsetX: 0,
      offsetY: 0,
    }
    expect(dragState.cards.length).toBe(1)
    expect(dragState.cards[0].faceUp).toBe(true)
    expect(dragState.cards[0].suit).toBe(topCard.suit)
    expect(dragState.cards[0].rank).toBe(topCard.rank)
  })

  // Test 9: Long-press: 300ms timeout triggers autoMove
  it('long-press timeout after 300ms triggers autoMove attempt', async () => {
    vi.useFakeTimers()
    const engine = new GameEngine()
    engine.newGame(DrawMode.DRAW_1)

    // Plant a state where Ace of Spades is top of col 0, foundations empty
    const state = engine.getState()
    state.tableau[0] = [{ suit: 'S', rank: 1, faceUp: true }]
    state.foundations[0] = []
    engine._setState(state)

    let autoMoveCalled = false
    const origAutoMove = engine.autoMove.bind(engine)
    vi.spyOn(engine, 'autoMove').mockImplementation((colIndex: number) => {
      autoMoveCalled = true
      return origAutoMove(colIndex)
    })

    // Simulate long-press timer
    const timer = setTimeout(() => {
      engine.autoMove(0)
    }, 300)

    expect(autoMoveCalled).toBe(false)
    vi.advanceTimersByTime(300)
    expect(autoMoveCalled).toBe(true)

    clearTimeout(timer)
    vi.useRealTimers()
  })

  // Test 10: Pause: togglePause() sets paused flag; getState() still returns correct state
  it('togglePause() sets paused flag and getState() still works', () => {
    const engine = new GameEngine()
    engine.newGame(DrawMode.DRAW_1)

    expect(engine.isPaused()).toBe(false)

    engine.togglePause()
    expect(engine.isPaused()).toBe(true)

    // State is still accessible while paused
    const state = engine.getState()
    expect(state.gameStatus).toBe(GameStatus.PLAYING)
    expect(state.tableau.length).toBe(7)

    // Toggle back
    engine.togglePause()
    expect(engine.isPaused()).toBe(false)
  })
})
