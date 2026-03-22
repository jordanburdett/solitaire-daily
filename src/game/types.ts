export interface Card {
  suit: 'S' | 'H' | 'D' | 'C'
  rank: number // 1=Ace, 11=Jack, 12=Queen, 13=King
  faceUp: boolean
}

export const GameStatus = {
  IDLE: 'IDLE',
  PLAYING: 'PLAYING',
  WON: 'WON',
  STUCK: 'STUCK',
} as const
export type GameStatus = (typeof GameStatus)[keyof typeof GameStatus]

export const DrawMode = {
  DRAW_1: 'DRAW_1',
  DRAW_3: 'DRAW_3',
} as const
export type DrawMode = (typeof DrawMode)[keyof typeof DrawMode]

export const MoveSourceType = {
  TABLEAU: 'TABLEAU',
  WASTE: 'WASTE',
  FOUNDATION: 'FOUNDATION',
} as const
export type MoveSourceType = (typeof MoveSourceType)[keyof typeof MoveSourceType]

export const MoveTargetType = {
  TABLEAU: 'TABLEAU',
  FOUNDATION: 'FOUNDATION',
} as const
export type MoveTargetType = (typeof MoveTargetType)[keyof typeof MoveTargetType]

export interface MoveSource {
  type: MoveSourceType
  /** Column index for TABLEAU, pile index for FOUNDATION, unused for WASTE */
  index: number
  /**
   * For TABLEAU: index of the card within the column (0 = bottom of column).
   * For WASTE / FOUNDATION: ignored (always top card).
   */
  cardIndex?: number
}

export interface MoveTarget {
  type: MoveTargetType
  /** Column index for TABLEAU, pile index for FOUNDATION */
  index: number
}

export interface GameState {
  tableau: Card[][]
  foundations: Card[][]
  stock: Card[]
  waste: Card[]
  gameStatus: GameStatus
  drawMode: DrawMode
  moveCount: number
  score: number
  history: string[]
}
