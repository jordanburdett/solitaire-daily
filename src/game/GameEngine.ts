import type {
  Card,
  GameState,
  MoveSource,
  MoveTarget,
} from './types'
import {
  DrawMode,
  GameStatus,
  MoveSourceType,
  MoveTargetType,
} from './types'

export { DrawMode, GameStatus } from './types'
export type { Card, GameState, MoveSource, MoveTarget } from './types'

// Suit order for foundations: index 0=S, 1=H, 2=D, 3=C
const SUIT_ORDER: Card['suit'][] = ['S', 'H', 'D', 'C']

function isRed(suit: Card['suit']): boolean {
  return suit === 'H' || suit === 'D'
}

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T
}

function buildDeck(): Card[] {
  const suits: Card['suit'][] = ['S', 'H', 'D', 'C']
  const deck: Card[] = []
  for (const suit of suits) {
    for (let rank = 1; rank <= 13; rank++) {
      deck.push({ suit, rank, faceUp: false })
    }
  }
  return deck
}

function shuffle(deck: Card[], rng: () => number = Math.random): Card[] {
  const d = [...deck]
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[d[i], d[j]] = [d[j], d[i]]
  }
  return d
}

export class GameEngine {
  private state: GameState
  private paused = false

  constructor() {
    this.state = this.createEmptyState('DRAW_1')
  }

  togglePause(): void {
    this.paused = !this.paused
  }

  isPaused(): boolean {
    return this.paused
  }

  private createEmptyState(drawMode: DrawMode): GameState {
    return {
      tableau: [[], [], [], [], [], [], []],
      foundations: [[], [], [], []],
      stock: [],
      waste: [],
      gameStatus: GameStatus.IDLE,
      drawMode,
      moveCount: 0,
      score: 0,
      history: [],
    }
  }

  newGame(drawMode: DrawMode, rng?: () => number): void {
    const deck = shuffle(buildDeck(), rng)
    const tableau: Card[][] = [[], [], [], [], [], [], []]
    let deckIndex = 0

    // Deal to tableau: column i gets i+1 cards, last card face up
    for (let col = 0; col < 7; col++) {
      for (let row = 0; row <= col; row++) {
        const card = { ...deck[deckIndex++] }
        card.faceUp = row === col
        tableau[col].push(card)
      }
    }

    this.state = {
      tableau,
      foundations: [[], [], [], []],
      stock: deck.slice(deckIndex).map(c => ({ ...c, faceUp: false })),
      waste: [],
      gameStatus: GameStatus.PLAYING,
      drawMode,
      moveCount: 0,
      score: 0,
      history: [],
    }
  }

  drawFromStock(): boolean {
    if (this.state.gameStatus !== GameStatus.PLAYING) return false
    this.pushHistory()

    if (this.state.stock.length === 0) {
      // Recycle waste back to stock (reversed, face down)
      this.state.stock = this.state.waste
        .slice()
        .reverse()
        .map(c => ({ ...c, faceUp: false }))
      this.state.waste = []
      this.checkStuck()
      return true
    }

    const count = this.state.drawMode === DrawMode.DRAW_1 ? 1 : 3
    const take = Math.min(count, this.state.stock.length)
    const drawn = this.state.stock.splice(this.state.stock.length - take, take)
    for (const card of drawn) {
      card.faceUp = true
      this.state.waste.push(card)
    }
    return true
  }

  canMove(from: MoveSource, to: MoveTarget): boolean {
    const cards = this.getMovingCards(from)
    if (cards.length === 0) return false

    if (to.type === MoveTargetType.FOUNDATION) {
      // Only single cards can go to foundation
      if (cards.length !== 1) return false
      const card = cards[0]
      const foundationIndex = SUIT_ORDER.indexOf(card.suit)
      // Must target the correct foundation pile for this card's suit
      if (to.index !== foundationIndex) return false
      const pile = this.state.foundations[to.index]
      if (pile.length === 0) {
        return card.rank === 1
      }
      return pile[pile.length - 1].rank === card.rank - 1
    }

    if (to.type === MoveTargetType.TABLEAU) {
      const targetCol = this.state.tableau[to.index]
      const bottomMoving = cards[0]
      if (targetCol.length === 0) {
        return bottomMoving.rank === 13 // Kings only on empty columns
      }
      const targetTop = targetCol[targetCol.length - 1]
      return (
        isRed(bottomMoving.suit) !== isRed(targetTop.suit) &&
        targetTop.rank === bottomMoving.rank + 1
      )
    }

    return false
  }

  moveCards(from: MoveSource, to: MoveTarget): boolean {
    if (this.state.gameStatus !== GameStatus.PLAYING) return false
    if (!this.canMove(from, to)) return false

    this.pushHistory()
    const cards = this.getMovingCards(from)

    // Remove cards from source
    this.removeMovingCards(from)

    // Add cards to target
    if (to.type === MoveTargetType.FOUNDATION) {
      const card = cards[0]
      this.state.foundations[to.index].push(card)
      // Score: +10 for normal, but Draw-3 waste-to-foundation gets +15
      if (
        from.type === MoveSourceType.WASTE &&
        this.state.drawMode === DrawMode.DRAW_3
      ) {
        this.state.score += 15
      } else {
        this.state.score += 10
      }
    } else {
      for (const card of cards) {
        this.state.tableau[to.index].push(card)
      }
    }

    this.state.moveCount++

    // Auto-flip new top card in source tableau column
    if (from.type === MoveSourceType.TABLEAU) {
      const col = this.state.tableau[from.index]
      if (col.length > 0 && !col[col.length - 1].faceUp) {
        col[col.length - 1].faceUp = true
      }
    }

    this.checkWin()
    if (this.state.gameStatus === GameStatus.PLAYING) {
      this.checkStuck()
    }
    return true
  }

  autoMove(columnIndex: number): boolean {
    if (this.state.gameStatus !== GameStatus.PLAYING) return false
    const col = this.state.tableau[columnIndex]
    if (col.length === 0) return false
    const topCard = col[col.length - 1]
    if (!topCard.faceUp) return false

    const foundationIndex = SUIT_ORDER.indexOf(topCard.suit)
    const from: MoveSource = {
      type: MoveSourceType.TABLEAU,
      index: columnIndex,
      cardIndex: col.length - 1,
    }
    const to: MoveTarget = {
      type: MoveTargetType.FOUNDATION,
      index: foundationIndex,
    }
    return this.moveCards(from, to)
  }

  autoMoveFromWaste(): boolean {
    if (this.state.gameStatus !== GameStatus.PLAYING) return false
    if (this.state.waste.length === 0) return false
    const topCard = this.state.waste[this.state.waste.length - 1]
    const foundationIndex = SUIT_ORDER.indexOf(topCard.suit)
    const from: MoveSource = {
      type: MoveSourceType.WASTE,
      index: 0,
    }
    const to: MoveTarget = {
      type: MoveTargetType.FOUNDATION,
      index: foundationIndex,
    }
    return this.moveCards(from, to)
  }

  undo(): boolean {
    if (this.state.history.length === 0) return false
    const currentScore = this.state.score  // post-move score
    const prev = this.state.history.pop()!
    const restored: GameState = JSON.parse(prev) as GameState
    // Preserve history stack (we already popped the last entry)
    restored.history = this.state.history
    // Deduct from the post-move score, not the pre-move (restored) score
    restored.score = Math.max(0, currentScore - 5)
    this.state = restored
    if (this.state.gameStatus === GameStatus.PLAYING) {
      this.checkStuck()
    }
    return true
  }

  getState(): GameState {
    return deepClone(this.state)
  }

  /**
   * Returns true if there is at least one legal move available in the current
   * game state. A player is stuck only when ALL of the following are true:
   *   - stock is empty (no more draws)
   *   - waste is empty (no recycling possible, nothing to play from waste)
   *   - no face-up tableau card has any valid move to another tableau column or foundation
   */
  hasLegalMoves(): boolean {
    // Stock non-empty: drawing is always a legal move
    if (this.state.stock.length > 0) return true
    // Waste non-empty: recycling back to stock is a legal move
    if (this.state.waste.length > 0) return true

    // Stock and waste are both empty — check whether any face-up tableau card
    // has a valid destination
    for (let col = 0; col < this.state.tableau.length; col++) {
      const column = this.state.tableau[col]
      for (let cardIdx = 0; cardIdx < column.length; cardIdx++) {
        if (!column[cardIdx].faceUp) continue
        if (this.canMoveCardToAnyTarget(MoveSourceType.TABLEAU, col, cardIdx)) return true
      }
    }

    return false
  }

  /** Force-set state for testing */
  _setState(state: GameState): void {
    this.state = deepClone(state)
  }

  /** Re-check win condition on current state */
  checkWinCondition(): void {
    this.checkWin()
  }

  // ── Private helpers ────────────────────────────────────────────────────────

  private pushHistory(): void {
    // Store snapshot without existing history to avoid exponential size
    const snapshot: GameState = {
      ...this.state,
      history: [],
    }
    this.state.history.push(JSON.stringify(snapshot))
  }

  private getMovingCards(from: MoveSource): Card[] {
    if (from.type === MoveSourceType.WASTE) {
      if (this.state.waste.length === 0) return []
      return [this.state.waste[this.state.waste.length - 1]]
    }
    if (from.type === MoveSourceType.FOUNDATION) {
      const pile = this.state.foundations[from.index]
      if (pile.length === 0) return []
      return [pile[pile.length - 1]]
    }
    // TABLEAU
    const col = this.state.tableau[from.index]
    const cardIndex = from.cardIndex ?? col.length - 1
    if (cardIndex < 0 || cardIndex >= col.length) return []
    if (!col[cardIndex].faceUp) return []
    return col.slice(cardIndex)
  }

  private removeMovingCards(from: MoveSource): void {
    if (from.type === MoveSourceType.WASTE) {
      this.state.waste.pop()
      return
    }
    if (from.type === MoveSourceType.FOUNDATION) {
      this.state.foundations[from.index].pop()
      return
    }
    // TABLEAU
    const col = this.state.tableau[from.index]
    const cardIndex = from.cardIndex ?? col.length - 1
    this.state.tableau[from.index] = col.slice(0, cardIndex)
  }

  private checkWin(): void {
    const allFull = this.state.foundations.every(pile => pile.length === 13)
    if (allFull) {
      this.state.gameStatus = GameStatus.WON
    }
  }

  private checkStuck(): void {
    if (this.state.gameStatus !== GameStatus.PLAYING) return
    if (!this.hasLegalMoves()) {
      this.state.gameStatus = GameStatus.STUCK
    }
  }

  /**
   * Tests whether the card at the given source location has any valid
   * destination in the current tableau columns or foundations.
   */
  private canMoveCardToAnyTarget(
    sourceType: MoveSourceType,
    sourceIndex: number,
    cardIndex?: number,
  ): boolean {
    const from: MoveSource =
      sourceType === MoveSourceType.WASTE
        ? { type: MoveSourceType.WASTE, index: 0 }
        : { type: MoveSourceType.TABLEAU, index: sourceIndex, cardIndex }

    // Check foundations
    for (let fi = 0; fi < this.state.foundations.length; fi++) {
      if (this.canMove(from, { type: MoveTargetType.FOUNDATION, index: fi })) return true
    }

    // Check tableau columns (skip source column for tableau moves)
    for (let ti = 0; ti < this.state.tableau.length; ti++) {
      if (sourceType === MoveSourceType.TABLEAU && ti === sourceIndex) continue
      if (this.canMove(from, { type: MoveTargetType.TABLEAU, index: ti })) return true
    }

    return false
  }
}
