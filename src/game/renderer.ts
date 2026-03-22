import type { Card, GameState } from './types'

export let CARD_W = 70
export let CARD_H = 100
export const CANVAS_W = 800
export const CANVAS_H = 620

const BG_COLOR = '#1A4731'
const CARD_FACE_COLOR = '#FEFDF8'
const CARD_BORDER_COLOR = '#C9A84C'
const RED_COLOR = '#C0392B'
const BLACK_COLOR = '#1C1C1E'
const CARD_BACK_PATTERN = '#1A4731'
const LATTICE_COLOR = '#C9A84C'

const SUIT_GLYPHS: Record<Card['suit'], string> = {
  S: '♠',
  H: '♥',
  D: '♦',
  C: '♣',
}

const RANK_LABELS: Record<number, string> = {
  1: 'A',
  11: 'J',
  12: 'Q',
  13: 'K',
}

function rankLabel(rank: number): string {
  return RANK_LABELS[rank] ?? String(rank)
}

function suitColor(suit: Card['suit']): string {
  return suit === 'H' || suit === 'D' ? RED_COLOR : BLACK_COLOR
}

// ── Responsive sizing ─────────────────────────────────────────────────────────

/**
 * Recalculate card dimensions based on canvas display width.
 * Minimum CARD_W: 50px. Reference: 70px at 800px canvas.
 */
export function updateCardSize(canvasDisplayWidth: number): void {
  const scale = canvasDisplayWidth / CANVAS_W
  const rawW = Math.round(70 * scale)
  CARD_W = Math.max(50, rawW)
  CARD_H = Math.round(CARD_W * (100 / 70))
}

// ── Layout helpers ────────────────────────────────────────────────────────────

const PADDING_X = 18
const PADDING_Y = 16

function getColGap(): number {
  return (CANVAS_W - PADDING_X * 2 - CARD_W * 7) / 6
}

function getColSpacing(): number {
  return CARD_W + getColGap()
}

function colX(col: number): number {
  return PADDING_X + col * getColSpacing()
}

const TABLEAU_Y = PADDING_Y + CARD_H + 20
const BASE_FACE_DOWN_OFFSET = 18
const FACE_UP_OFFSET = 28

function getFaceDownOffset(): number {
  return Math.min(BASE_FACE_DOWN_OFFSET, Math.round(CARD_H * 0.18))
}

function tableauCardY(colCards: Card[], cardIdx: number): number {
  let y = TABLEAU_Y
  const fdOffset = getFaceDownOffset()
  for (let i = 0; i < cardIdx; i++) {
    y += colCards[i].faceUp ? FACE_UP_OFFSET : fdOffset
  }
  return y
}

export interface RenderLayout {
  stockX: number
  stockY: number
  wasteX: number
  wasteY: number
  foundationX: (i: number) => number
  foundationY: number
  tableauColX: (col: number) => number
  tableauColTopY: number
}

export function getLayout(): RenderLayout {
  return {
    stockX: colX(0),
    stockY: PADDING_Y,
    wasteX: colX(1),
    wasteY: PADDING_Y,
    foundationX: (i: number) => colX(3 + i),
    foundationY: PADDING_Y,
    tableauColX: colX,
    tableauColTopY: TABLEAU_Y,
  }
}

// ── Noise grain (drawn once to offscreen canvas) ──────────────────────────────

let grainCanvas: HTMLCanvasElement | null = null

function getGrainCanvas(): HTMLCanvasElement {
  if (grainCanvas) return grainCanvas
  grainCanvas = document.createElement('canvas')
  grainCanvas.width = CANVAS_W
  grainCanvas.height = CANVAS_H
  const gctx = grainCanvas.getContext('2d')!
  for (let i = 0; i < 2000; i++) {
    const x = Math.random() * CANVAS_W
    const y = Math.random() * CANVAS_H
    gctx.fillStyle = 'rgba(0,0,0,0.03)'
    gctx.fillRect(x, y, 1, 1)
  }
  return grainCanvas
}

// ── Rounded rect helper ───────────────────────────────────────────────────────

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.arc(x + w - r, y + r, r, -Math.PI / 2, 0)
  ctx.lineTo(x + w, y + h - r)
  ctx.arc(x + w - r, y + h - r, r, 0, Math.PI / 2)
  ctx.lineTo(x + r, y + h)
  ctx.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI)
  ctx.lineTo(x, y + r)
  ctx.arc(x + r, y + r, r, Math.PI, (3 * Math.PI) / 2)
  ctx.closePath()
}

// ── Draw individual card ──────────────────────────────────────────────────────

function drawCardFace(
  ctx: CanvasRenderingContext2D,
  card: Card,
  x: number,
  y: number,
) {
  const r = 4
  // Background
  roundedRect(ctx, x, y, CARD_W, CARD_H, r)
  ctx.fillStyle = CARD_FACE_COLOR
  ctx.fill()
  ctx.strokeStyle = CARD_BORDER_COLOR
  ctx.lineWidth = 1
  ctx.stroke()

  const color = suitColor(card.suit)
  const label = rankLabel(card.rank)
  const glyph = SUIT_GLYPHS[card.suit]

  // Top-left rank + suit
  ctx.fillStyle = color
  ctx.font = 'bold 11px system-ui'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText(label, x + 4, y + 3)
  ctx.font = '9px system-ui'
  ctx.fillText(glyph, x + 4, y + 14)

  // Center large suit
  ctx.font = '32px system-ui'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(glyph, x + CARD_W / 2, y + CARD_H / 2)

  // Bottom-right (rotated 180°)
  ctx.save()
  ctx.translate(x + CARD_W - 4, y + CARD_H - 3)
  ctx.rotate(Math.PI)
  ctx.fillStyle = color
  ctx.font = 'bold 11px system-ui'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText(label, 0, 0)
  ctx.font = '9px system-ui'
  ctx.fillText(glyph, 0, 11)
  ctx.restore()
}

function drawCardBack(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
) {
  const r = 4
  roundedRect(ctx, x, y, CARD_W, CARD_H, r)
  ctx.fillStyle = CARD_BACK_PATTERN
  ctx.fill()
  ctx.strokeStyle = CARD_BORDER_COLOR
  ctx.lineWidth = 1
  ctx.stroke()

  // Diamond lattice pattern
  ctx.save()
  ctx.clip()
  ctx.strokeStyle = LATTICE_COLOR
  ctx.lineWidth = 0.6
  ctx.globalAlpha = 0.5
  const step = 10
  for (let dx = -CARD_H; dx < CARD_W + CARD_H; dx += step) {
    ctx.beginPath()
    ctx.moveTo(x + dx, y)
    ctx.lineTo(x + dx + CARD_H, y + CARD_H)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(x + dx + CARD_H, y)
    ctx.lineTo(x + dx, y + CARD_H)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  ctx.restore()
}

function drawCard(
  ctx: CanvasRenderingContext2D,
  card: Card,
  x: number,
  y: number,
  shadow = false,
) {
  if (shadow) {
    ctx.shadowBlur = 8
    ctx.shadowColor = 'rgba(0,0,0,0.5)'
  }
  if (card.faceUp) {
    drawCardFace(ctx, card, x, y)
  } else {
    drawCardBack(ctx, x, y)
  }
  if (shadow) {
    ctx.shadowBlur = 0
    ctx.shadowColor = 'transparent'
  }
}

// ── Draw card with flip animation scaleX transform ────────────────────────────

function drawCardFlipping(
  ctx: CanvasRenderingContext2D,
  card: Card,
  x: number,
  y: number,
  progress: number, // 0..1 overall flip progress
) {
  // First half: face-down shrinks to 0; second half: face-up grows from 0
  const cx = x + CARD_W / 2
  let scaleX: number
  let showFace: boolean

  if (progress < 0.5) {
    scaleX = 1 - progress * 2
    showFace = false
  } else {
    scaleX = (progress - 0.5) * 2
    showFace = true
  }

  ctx.save()
  ctx.transform(scaleX, 0, 0, 1, cx * (1 - scaleX), 0)
  if (showFace) {
    drawCardFace(ctx, card, x, y)
  } else {
    drawCardBack(ctx, x, y)
  }
  ctx.restore()
}

// ── Empty slot placeholders ───────────────────────────────────────────────────

function drawEmptyFoundation(
  ctx: CanvasRenderingContext2D,
  suit: Card['suit'],
  x: number,
  y: number,
) {
  roundedRect(ctx, x, y, CARD_W, CARD_H, 4)
  ctx.strokeStyle = 'rgba(201,168,76,0.3)'
  ctx.lineWidth = 1
  ctx.stroke()

  ctx.fillStyle = `rgba(201,168,76,0.15)`
  ctx.font = '36px system-ui'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(SUIT_GLYPHS[suit], x + CARD_W / 2, y + CARD_H / 2)
}

function drawEmptyTableau(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
) {
  ctx.globalAlpha = 0.15
  ctx.strokeStyle = CARD_BORDER_COLOR
  ctx.lineWidth = 2
  roundedRect(ctx, x, y, CARD_W, CARD_H, 4)
  ctx.stroke()
  ctx.globalAlpha = 1
}

// ── Drag state ────────────────────────────────────────────────────────────────

export interface DragState {
  cards: Card[]
  x: number
  y: number
  offsetX: number
  offsetY: number
}

// ── Cascade particle ──────────────────────────────────────────────────────────

export interface CascadeParticle {
  x: number
  y: number
  vx: number
  vy: number
  card: Card
  bounced: boolean
}

// ── Flip animation state ──────────────────────────────────────────────────────

export interface FlipAnimation {
  colIndex: number
  startTime: number
}

// ── Deal animation counter (exported for tests) ───────────────────────────────

export interface DealState {
  progress: number    // 0..28 cards dealt so far
  lastCardTime: number // timestamp of last card deal
}

// ── Main render function ──────────────────────────────────────────────────────

export interface RenderOptions {
  drag: DragState | null
  time: number
  dropTargetKey: string | null
  dealState?: DealState | null
  flipAnim?: FlipAnimation | null
  cascadeParticles?: CascadeParticle[] | null
  paused?: boolean
}

export function render(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  drag: DragState | null,
  time: number,
  dropTargetKey: string | null,
  options?: Partial<RenderOptions>,
) {
  const opts: RenderOptions = {
    drag,
    time,
    dropTargetKey,
    dealState: options?.dealState ?? null,
    flipAnim: options?.flipAnim ?? null,
    cascadeParticles: options?.cascadeParticles ?? null,
    paused: options?.paused ?? false,
  }

  const w = CANVAS_W
  const h = CANVAS_H

  // Background
  ctx.fillStyle = BG_COLOR
  ctx.fillRect(0, 0, w, h)

  // Grain overlay
  if (typeof document !== 'undefined') {
    try {
      ctx.drawImage(getGrainCanvas(), 0, 0)
    } catch {
      // Ignore grain in test environments
    }
  }

  const layout = getLayout()

  // Figure out how many cards to render in deal animation
  const dealProgress = opts.dealState?.progress ?? 28

  // Build a mapping of which (col, cardIdx) pairs are "dealt" so far
  // Deal order: col0-card0, col1-card0, col1-card1, col2-card0 ... etc
  // Sequence: for row 0..6, for col=row..6: that's the deal order
  // Actually Klondike deals: col0 card0, col1 card0, col1 card1, col2 card0, col2 card1, col2 card2, etc.
  // i.e. for col 0: 1 card; col 1: 2 cards; ... col 6: 7 cards (total 28)
  // Deal order: (0,0), (1,0), (1,1), (2,0),(2,1),(2,2), ... (6,0)...(6,6)
  const dealtSet = new Set<string>()
  if (dealProgress < 28) {
    let count = 0
    outer: for (let col = 0; col < 7; col++) {
      for (let row = 0; row <= col; row++) {
        if (count >= dealProgress) break outer
        dealtSet.add(`${col}-${row}`)
        count++
      }
    }
  }

  // ── Foundations ────────────────────────────────────────────────────────────
  const foundationSuits: Card['suit'][] = ['S', 'H', 'D', 'C']
  for (let i = 0; i < 4; i++) {
    const fx = layout.foundationX(i)
    const fy = layout.foundationY
    const pile = state.foundations[i]
    const key = `foundation-${i}`
    const isTarget = dropTargetKey === key

    if (pile.length === 0) {
      drawEmptyFoundation(ctx, foundationSuits[i], fx, fy)
    } else {
      drawCard(ctx, pile[pile.length - 1], fx, fy)
    }

    if (isTarget) {
      drawValidDropHighlight(ctx, fx, fy, time)
    }
  }

  // ── Stock ─────────────────────────────────────────────────────────────────
  if (state.stock.length > 0) {
    drawCard(ctx, { suit: 'S', rank: 1, faceUp: false }, layout.stockX, layout.stockY)
  } else {
    // Empty stock: show recycle symbol
    ctx.globalAlpha = 0.4
    ctx.strokeStyle = CARD_BORDER_COLOR
    ctx.lineWidth = 1
    roundedRect(ctx, layout.stockX, layout.stockY, CARD_W, CARD_H, 4)
    ctx.stroke()
    ctx.fillStyle = CARD_BORDER_COLOR
    ctx.font = '28px system-ui'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('↺', layout.stockX + CARD_W / 2, layout.stockY + CARD_H / 2)
    ctx.globalAlpha = 1
  }

  // ── Waste ─────────────────────────────────────────────────────────────────
  if (state.waste.length > 0) {
    // In Draw 3 mode, show up to 3 waste cards fanned slightly
    if (state.drawMode === 'DRAW_3') {
      const showCount = Math.min(3, state.waste.length)
      for (let i = state.waste.length - showCount; i < state.waste.length; i++) {
        const offset = (i - (state.waste.length - showCount)) * 16
        const isDraggingTop =
          drag !== null && i === state.waste.length - 1
        if (!isDraggingTop) {
          drawCard(ctx, state.waste[i], layout.wasteX + offset, layout.wasteY)
        }
      }
    } else {
      const isDraggingTop = drag !== null
      if (!isDraggingTop) {
        drawCard(
          ctx,
          state.waste[state.waste.length - 1],
          layout.wasteX,
          layout.wasteY,
        )
      }
    }
  }

  // ── Tableau ───────────────────────────────────────────────────────────────
  for (let col = 0; col < 7; col++) {
    const colCards = state.tableau[col]
    const cx = layout.tableauColX(col)
    const key = `tableau-${col}`
    const isTarget = dropTargetKey === key

    if (colCards.length === 0) {
      drawEmptyTableau(ctx, cx, TABLEAU_Y)
      if (isTarget) drawValidDropHighlight(ctx, cx, TABLEAU_Y, time)
      continue
    }

    for (let ci = 0; ci < colCards.length; ci++) {
      const card = colCards[ci]
      const cy = tableauCardY(colCards, ci)

      // Skip cards not yet dealt during deal animation
      if (dealProgress < 28 && !dealtSet.has(`${col}-${ci}`)) continue

      // Skip dragged cards
      if (drag) {
        const dragging = isDraggingCard(drag, state, col, ci)
        if (dragging) continue
      }

      // Check flip animation for this card
      const isFlipping =
        opts.flipAnim &&
        opts.flipAnim.colIndex === col &&
        ci === colCards.length - 1

      if (isFlipping && opts.flipAnim) {
        const elapsed = time - opts.flipAnim.startTime
        const progress = Math.min(1, elapsed / 200)
        drawCardFlipping(ctx, card, cx, cy, progress)
      } else {
        drawCard(ctx, card, cx, cy)
      }
    }

    if (isTarget) {
      const topY = tableauCardY(colCards, colCards.length - 1)
      drawValidDropHighlight(ctx, cx, topY, time)
    }
  }

  // ── Drag overlay ──────────────────────────────────────────────────────────
  if (drag) {
    for (let i = 0; i < drag.cards.length; i++) {
      drawCard(
        ctx,
        drag.cards[i],
        drag.x - drag.offsetX,
        drag.y - drag.offsetY + i * FACE_UP_OFFSET,
        true,
      )
    }
  }

  // ── Win cascade overlay ───────────────────────────────────────────────────
  if (opts.cascadeParticles && opts.cascadeParticles.length > 0) {
    for (const p of opts.cascadeParticles) {
      ctx.save()
      ctx.globalAlpha = 0.9
      drawCard(ctx, p.card, p.x, p.y)
      ctx.restore()
    }
  }

  // ── Paused overlay ────────────────────────────────────────────────────────
  if (opts.paused) {
    ctx.fillStyle = 'rgba(0,0,0,0.7)'
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#FFFFFF'
    ctx.font = '24px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('PAUSED', w / 2, h / 2)
  }
}

function drawValidDropHighlight(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
) {
  const pulse = 0.5 + 0.5 * Math.sin(time / 300)
  ctx.strokeStyle = CARD_BORDER_COLOR
  ctx.lineWidth = 2
  ctx.globalAlpha = 0.4 + 0.6 * pulse
  roundedRect(ctx, x, y, CARD_W, CARD_H, 4)
  ctx.stroke()
  ctx.globalAlpha = 1
}

function isDraggingCard(
  drag: DragState,
  state: GameState,
  col: number,
  cardIdx: number,
): boolean {
  if (drag.cards.length === 0) return false
  const topCard = drag.cards[0]
  const colCards = state.tableau[col]
  // Check if this card matches the first dragged card
  for (let i = cardIdx; i < colCards.length; i++) {
    if (i - cardIdx < drag.cards.length) {
      const c = colCards[i]
      const d = drag.cards[i - cardIdx]
      if (c.suit === d.suit && c.rank === d.rank && c.faceUp === d.faceUp) {
        // It's part of the drag
        if (i === cardIdx && c === drag.cards[0]) return true
        // Match by value
        const firstColCard = colCards[cardIdx]
        if (
          firstColCard.suit === topCard.suit &&
          firstColCard.rank === topCard.rank
        )
          return true
      }
    }
  }
  return false
}

// ── Hit testing ───────────────────────────────────────────────────────────────

export interface HitResult {
  zone: 'stock' | 'waste' | 'foundation' | 'tableau'
  index?: number
  cardIndex?: number
}

export function hitTest(mx: number, my: number, state: GameState): HitResult | null {
  const layout = getLayout()

  // Stock
  if (
    mx >= layout.stockX &&
    mx <= layout.stockX + CARD_W &&
    my >= layout.stockY &&
    my <= layout.stockY + CARD_H
  ) {
    return { zone: 'stock' }
  }

  // Waste
  if (state.waste.length > 0) {
    if (
      mx >= layout.wasteX &&
      mx <= layout.wasteX + CARD_W &&
      my >= layout.wasteY &&
      my <= layout.wasteY + CARD_H
    ) {
      return { zone: 'waste', cardIndex: state.waste.length - 1 }
    }
  }

  // Foundations
  for (let i = 0; i < 4; i++) {
    const fx = layout.foundationX(i)
    const fy = layout.foundationY
    if (mx >= fx && mx <= fx + CARD_W && my >= fy && my <= fy + CARD_H) {
      return { zone: 'foundation', index: i }
    }
  }

  // Tableau — iterate bottom-up within each column to find topmost card hit
  for (let col = 0; col < 7; col++) {
    const colCards = state.tableau[col]
    const cx = layout.tableauColX(col)

    if (mx < cx || mx > cx + CARD_W) continue

    // Find the topmost card hit in this column
    for (let ci = colCards.length - 1; ci >= 0; ci--) {
      const cy = tableauCardY(colCards, ci)
      const nextCy =
        ci < colCards.length - 1
          ? tableauCardY(colCards, ci + 1)
          : cy + CARD_H

      // Last card: full height; others: only their visible strip
      const bottomY = ci === colCards.length - 1 ? cy + CARD_H : nextCy

      if (my >= cy && my < bottomY) {
        return { zone: 'tableau', index: col, cardIndex: ci }
      }
    }

    // Empty column slot
    if (
      colCards.length === 0 &&
      my >= TABLEAU_Y &&
      my <= TABLEAU_Y + CARD_H
    ) {
      return { zone: 'tableau', index: col, cardIndex: -1 }
    }
  }

  return null
}

export function dropZoneKey(hit: HitResult): string {
  if (hit.zone === 'foundation') return `foundation-${hit.index}`
  if (hit.zone === 'tableau') return `tableau-${hit.index}`
  return hit.zone
}
