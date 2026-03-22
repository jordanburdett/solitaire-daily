import { useCallback, useEffect, useRef, useState } from 'react'
import { GameEngine } from '../game/GameEngine'
import {
  MoveSourceType,
  MoveTargetType,
  DrawMode,
  GameStatus,
} from '../game/types'
import type { Card, MoveSource, GameState } from '../game/types'
import {
  render,
  hitTest,
  dropZoneKey,
  CANVAS_W,
  CANVAS_H,
  updateCardSize,
} from '../game/renderer'
import type { DragState, HitResult, CascadeParticle, FlipAnimation, DealState } from '../game/renderer'
import { mulberry32 } from '../utils/prng'
import {
  buildEmojiCard,
  saveDailyResult,
  getChallengeNumber,
} from '../game/DailyChallenge'
import type { DailyResult } from '../game/DailyChallenge'
import { ResultCard } from './ResultCard'
import { AudioEngine } from '../utils/AudioEngine'

interface GameCanvasProps {
  drawMode: DrawMode
  onGameWon?: () => void
  mode?: 'free-play' | 'daily'
  dailySeed?: number
  existingDailyResult?: DailyResult | null
  onPlayFree?: () => void
}

// Deal sequence: total 28 cards dealt in Klondike order
const DEAL_TOTAL = 28
const DEAL_CARD_INTERVAL_MS = 20

// Cascade physics constants
const CASCADE_GRAVITY = 0.4
const CASCADE_BOUNCE = -0.55
const CASCADE_SHOW_OVERLAY_MS = 4000

export function GameCanvas({
  drawMode,
  onGameWon,
  mode = 'free-play',
  dailySeed,
  existingDailyResult,
  onPlayFree,
}: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<GameEngine>(new GameEngine())
  const stateRef = useRef<GameState | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const dragSourceRef = useRef<HitResult | null>(null)
  const dropTargetRef = useRef<string | null>(null)
  const rafRef = useRef<number>(0)
  // Track whether daily result has been recorded to avoid double-saving
  const dailyRecordedRef = useRef(false)

  // AudioEngine: lazy-initializes AudioContext on first play call
  const [audio] = useState(() => new AudioEngine())

  // Deal animation
  const dealStateRef = useRef<DealState | null>(null)

  // Flip animation
  const flipAnimRef = useRef<FlipAnimation | null>(null)

  // Win cascade
  const cascadeRef = useRef<CascadeParticle[]>([])
  const cascadeStartRef = useRef<number | null>(null)
  const [showVictoryOverlay, setShowVictoryOverlay] = useState(false)
  const [showFreePlayWin, setShowFreePlayWin] = useState(false)

  // Pause state
  const pausedRef = useRef(false)

  // Tutorial overlay
  const [showTutorial, setShowTutorial] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sol-tutorial-seen') !== '1'
    } catch {
      return false
    }
  })

  const [gameState, setGameState] = useState<GameState | null>(null)
  const [dailyResult, setDailyResult] = useState<DailyResult | null>(
    existingDailyResult ?? null,
  )

  const isDaily = mode === 'daily'

  // Long-press touch tracking
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null)
  const touchHitRef = useRef<HitResult | null>(null)

  // Handle window resize for responsive sizing
  useEffect(() => {
    function handleResize() {
      const canvas = canvasRef.current
      if (!canvas) return
      const rect = canvas.getBoundingClientRect()
      updateCardSize(rect.width)
    }
    handleResize()
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  // Start deal animation for new game
  const startDealAnimation = useCallback((now: number) => {
    dealStateRef.current = { progress: 0, lastCardTime: now }
  }, [])

  // Start win cascade
  const startCascade = useCallback((s: GameState) => {
    // Collect all cards from foundations
    const particles: CascadeParticle[] = []
    const layout = {
      foundationX: (i: number) => 18 + (3 + i) * (70 + (CANVAS_W - 18 * 2 - 70 * 7) / 6),
      foundationY: 16,
    }
    for (let fi = 0; fi < 4; fi++) {
      for (const card of s.foundations[fi]) {
        const vx = (Math.random() * 6 + 3) * (Math.random() < 0.5 ? 1 : -1)
        const vy = -(Math.random() * 6 + 4)
        particles.push({
          x: layout.foundationX(fi),
          y: layout.foundationY,
          vx,
          vy,
          card: { ...card, faceUp: true },
          bounced: false,
        })
      }
    }
    cascadeRef.current = particles
    cascadeStartRef.current = performance.now()
  }, [])

  // Start new game on mount / draw mode change
  useEffect(() => {
    const engine = engineRef.current
    if (isDaily && dailySeed !== undefined) {
      const rng = mulberry32(dailySeed)
      engine.newGame(DrawMode.DRAW_1, rng)
    } else {
      engine.newGame(drawMode)
    }
    const s = engine.getState()
    stateRef.current = s
    setGameState(s)
    dailyRecordedRef.current = existingDailyResult != null
    // Start deal animation
    startDealAnimation(performance.now())
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawMode, isDaily, dailySeed])

  // Render loop
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let running = true

    function loop(time: number) {
      if (!running) return

      // Update deal animation (skip if paused)
      if (!pausedRef.current && dealStateRef.current !== null) {
        const deal = dealStateRef.current
        const elapsed = time - deal.lastCardTime
        if (elapsed >= DEAL_CARD_INTERVAL_MS && deal.progress < DEAL_TOTAL) {
          deal.progress += 1
          deal.lastCardTime = time
          if (deal.progress === DEAL_TOTAL) {
            dealStateRef.current = null
          }
        }
      }

      // Update cascade physics (skip if paused)
      if (!pausedRef.current && cascadeRef.current.length > 0) {
        for (const p of cascadeRef.current) {
          p.x += p.vx
          p.y += p.vy
          p.vy += CASCADE_GRAVITY
          // Bounce once at canvas bottom
          if (!p.bounced && p.y + 100 >= CANVAS_H) {
            p.vy *= CASCADE_BOUNCE
            p.bounced = true
          }
        }
      }

      if (stateRef.current && ctx) {
        render(ctx, stateRef.current, dragRef.current, time, dropTargetRef.current, {
          dealState: dealStateRef.current,
          flipAnim: flipAnimRef.current,
          cascadeParticles: cascadeRef.current.length > 0 ? cascadeRef.current : null,
          paused: pausedRef.current,
        })

        // Clear flip animation after 200ms
        if (flipAnimRef.current && time - flipAnimRef.current.startTime > 200) {
          flipAnimRef.current = null
        }
      }

      rafRef.current = requestAnimationFrame(loop)
    }

    rafRef.current = requestAnimationFrame(loop)
    return () => {
      running = false
      cancelAnimationFrame(rafRef.current)
    }
  }, [])

  // Keyboard: P or Escape toggles pause
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        pausedRef.current = !pausedRef.current
        engineRef.current.togglePause()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const checkGameOutcome = useCallback((s: GameState) => {
    if (isDaily && !dailyRecordedRef.current) {
      const won = s.gameStatus === GameStatus.WON
      const stuck = s.gameStatus === GameStatus.STUCK
      if (won || stuck) {
        dailyRecordedRef.current = true
        const emojiCard = buildEmojiCard(s.tableau)
        const challengeNumber = getChallengeNumber()
        const result: DailyResult = {
          played: true,
          won,
          moves: s.moveCount,
          emojiCard,
          challengeNumber,
        }
        saveDailyResult(result)
        setDailyResult(result)
        if (won) {
          audio.playDailyComplete()
          startCascade(s)
          setTimeout(() => setShowVictoryOverlay(true), CASCADE_SHOW_OVERLAY_MS)
        }
      }
    } else if (!isDaily && s.gameStatus === GameStatus.WON && !showFreePlayWin) {
      audio.playWin()
      startCascade(s)
      setTimeout(() => {
        setShowFreePlayWin(true)
        setShowVictoryOverlay(true)
        if (onGameWon) onGameWon()
      }, CASCADE_SHOW_OVERLAY_MS)
    }
  }, [isDaily, onGameWon, audio, startCascade, showFreePlayWin])

  const refreshState = useCallback((playMoveSound = false, colFlipped?: number) => {
    const s = engineRef.current.getState()
    stateRef.current = s
    setGameState(s)
    if (playMoveSound) audio.playMove()
    if (colFlipped !== undefined) {
      flipAnimRef.current = { colIndex: colFlipped, startTime: performance.now() }
      audio.playFlip()
    }
    checkGameOutcome(s)
  }, [checkGameOutcome, audio])

  // Convert client coords to canvas coords
  const toCanvasCoords = useCallback((clientX: number, clientY: number): { mx: number; my: number } => {
    const canvas = canvasRef.current
    if (!canvas) return { mx: 0, my: 0 }
    const rect = canvas.getBoundingClientRect()
    const scaleX = CANVAS_W / rect.width
    const scaleY = CANVAS_H / rect.height
    return {
      mx: (clientX - rect.left) * scaleX,
      my: (clientY - rect.top) * scaleY,
    }
  }, [])

  // ── Shared drag helpers (useCallback so they have stable references) ──────

  const startDrag = useCallback((mx: number, my: number) => {
    const state = stateRef.current
    if (!state) return

    const hit = hitTest(mx, my, state)
    if (!hit) return

    let cards: Card[] = []

    if (hit.zone === 'waste' && state.waste.length > 0) {
      cards = [state.waste[state.waste.length - 1]]
    } else if (hit.zone === 'tableau' && hit.index !== undefined && hit.cardIndex !== undefined && hit.cardIndex >= 0) {
      const col = state.tableau[hit.index]
      const card = col[hit.cardIndex]
      if (card.faceUp) {
        cards = col.slice(hit.cardIndex)
      }
    } else if (hit.zone === 'foundation' && hit.index !== undefined) {
      const pile = state.foundations[hit.index]
      if (pile.length > 0) {
        cards = [pile[pile.length - 1]]
      }
    }

    if (cards.length > 0) {
      dragRef.current = {
        cards,
        x: mx,
        y: my,
        offsetX: mx - (hit.zone === 'tableau' && hit.index !== undefined
          ? CANVAS_W / 7 * hit.index
          : mx),
        offsetY: 0,
      }
      dragSourceRef.current = hit
    }
  }, [])

  const updateDrag = useCallback((mx: number, my: number) => {
    if (!dragRef.current || !stateRef.current) return
    dragRef.current = { ...dragRef.current, x: mx, y: my, offsetX: 0, offsetY: 0 }
    const hit = hitTest(mx, my, stateRef.current)
    if (hit && (hit.zone === 'tableau' || hit.zone === 'foundation')) {
      dropTargetRef.current = dropZoneKey(hit)
    } else {
      dropTargetRef.current = null
    }
  }, [])

  const endDrag = useCallback((mx: number, my: number) => {
    if (!stateRef.current || !dragRef.current || !dragSourceRef.current) {
      dragRef.current = null
      dragSourceRef.current = null
      dropTargetRef.current = null
      return
    }

    const dropHit = hitTest(mx, my, stateRef.current)
    const src = dragSourceRef.current

    if (dropHit && (dropHit.zone === 'tableau' || dropHit.zone === 'foundation')) {
      let from: MoveSource | null = null

      if (src.zone === 'waste') {
        from = { type: MoveSourceType.WASTE, index: 0 }
      } else if (src.zone === 'tableau' && src.index !== undefined && src.cardIndex !== undefined) {
        from = { type: MoveSourceType.TABLEAU, index: src.index, cardIndex: src.cardIndex }
      } else if (src.zone === 'foundation' && src.index !== undefined) {
        from = { type: MoveSourceType.FOUNDATION, index: src.index }
      }

      if (from) {
        const prevState = stateRef.current
        const srcColLen = src.zone === 'tableau' && src.index !== undefined
          ? prevState.tableau[src.index].length
          : 0
        const to = dropHit.zone === 'foundation'
          ? { type: MoveTargetType.FOUNDATION, index: dropHit.index ?? 0 }
          : { type: MoveTargetType.TABLEAU, index: dropHit.index ?? 0 }
        const moved = engineRef.current.moveCards(from, to)
        if (moved) {
          // Check if source tableau column exposed a new face-up card
          let colFlipped: number | undefined
          if (src.zone === 'tableau' && src.index !== undefined) {
            const newState = engineRef.current.getState()
            const newColLen = newState.tableau[src.index].length
            if (newColLen > 0 && newColLen < srcColLen && newState.tableau[src.index][newColLen - 1].faceUp) {
              const oldTopWasFaceUp = prevState.tableau[src.index][newColLen]?.faceUp
              if (!oldTopWasFaceUp) colFlipped = src.index
            }
          }
          refreshState(true, colFlipped)
        } else {
          audio.playError()
        }
      }
    }

    dragRef.current = null
    dragSourceRef.current = null
    dropTargetRef.current = null
  }, [refreshState, audio])

  // ── Mouse events ──────────────────────────────────────────────────────────

  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current || !stateRef.current) return
    if (pausedRef.current) return
    const { mx, my } = toCanvasCoords(e.clientX, e.clientY)
    startDrag(mx, my)
  }, [toCanvasCoords, startDrag])

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!dragRef.current || !canvasRef.current || !stateRef.current) return
    const { mx, my } = toCanvasCoords(e.clientX, e.clientY)
    updateDrag(mx, my)
  }, [toCanvasCoords, updateDrag])

  const handleMouseUp = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas || !stateRef.current || !dragRef.current || !dragSourceRef.current) {
      dragRef.current = null
      dragSourceRef.current = null
      dropTargetRef.current = null
      return
    }
    const { mx, my } = toCanvasCoords(e.clientX, e.clientY)
    endDrag(mx, my)
  }, [toCanvasCoords, endDrag])

  const handleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!stateRef.current || pausedRef.current) return
    const { mx, my } = toCanvasCoords(e.clientX, e.clientY)
    const hit = hitTest(mx, my, stateRef.current)
    if (!hit) return
    if (hit.zone === 'stock') {
      engineRef.current.drawFromStock()
      audio.playDeal()
      refreshState()
    }
  }, [toCanvasCoords, refreshState, audio])

  const handleDoubleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!stateRef.current || pausedRef.current) return
    const { mx, my } = toCanvasCoords(e.clientX, e.clientY)
    const hit = hitTest(mx, my, stateRef.current)
    if (!hit) return
    if (hit.zone === 'tableau' && hit.index !== undefined) {
      const prevState = stateRef.current
      const prevColLen = prevState.tableau[hit.index].length
      const moved = engineRef.current.autoMove(hit.index)
      if (moved) {
        // Check if a card needs to flip (new top was face-down)
        const newState = engineRef.current.getState()
        const newColLen = newState.tableau[hit.index].length
        const didFlip =
          newColLen > 0 &&
          newColLen < prevColLen &&
          newState.tableau[hit.index][newColLen - 1].faceUp
        refreshState(true, didFlip ? hit.index : undefined)
      } else {
        audio.playError()
      }
    } else if (hit.zone === 'waste') {
      const moved = engineRef.current.autoMoveFromWaste()
      if (moved) {
        refreshState(true)
      } else {
        audio.playError()
      }
    }
  }, [toCanvasCoords, refreshState, audio])

  // ── Touch events ──────────────────────────────────────────────────────────

  const handleTouchStart = useCallback((e: React.TouchEvent<HTMLCanvasElement>) => {
    if (!stateRef.current || pausedRef.current) return
    e.preventDefault()
    const touch = e.changedTouches[0]
    const { mx, my } = toCanvasCoords(touch.clientX, touch.clientY)
    touchStartPosRef.current = { x: touch.clientX, y: touch.clientY }

    const hit = hitTest(mx, my, stateRef.current)
    touchHitRef.current = hit

    startDrag(mx, my)

    // Long-press: 300ms timer triggers autoMove
    if (hit && hit.zone === 'tableau' && hit.index !== undefined) {
      const colIndex = hit.index
      longPressTimerRef.current = setTimeout(() => {
        longPressTimerRef.current = null
        // Cancel drag
        dragRef.current = null
        dragSourceRef.current = null
        dropTargetRef.current = null
        // Attempt autoMove
        const prevState = stateRef.current
        if (!prevState) return
        const prevColLen = prevState.tableau[colIndex].length
        const moved = engineRef.current.autoMove(colIndex)
        if (moved) {
          const newState = engineRef.current.getState()
          const newColLen = newState.tableau[colIndex].length
          const didFlip =
            newColLen > 0 &&
            newColLen < prevColLen &&
            newState.tableau[colIndex][newColLen - 1].faceUp
          refreshState(true, didFlip ? colIndex : undefined)
        }
      }, 300)
    }
  }, [toCanvasCoords, startDrag, refreshState, audio])

  const handleTouchMove = useCallback((e: React.TouchEvent<HTMLCanvasElement>) => {
    if (!dragRef.current) return
    e.preventDefault()
    const touch = e.changedTouches[0]

    // Cancel long-press if finger moved > 8px
    if (touchStartPosRef.current) {
      const dx = touch.clientX - touchStartPosRef.current.x
      const dy = touch.clientY - touchStartPosRef.current.y
      if (Math.sqrt(dx * dx + dy * dy) > 8 && longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current)
        longPressTimerRef.current = null
      }
    }

    const { mx, my } = toCanvasCoords(touch.clientX, touch.clientY)
    updateDrag(mx, my)
  }, [toCanvasCoords, updateDrag])

  const handleTouchEnd = useCallback((e: React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault()
    // Clear long-press timer
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = null
    }

    if (!stateRef.current) {
      dragRef.current = null
      dragSourceRef.current = null
      dropTargetRef.current = null
      return
    }

    const touch = e.changedTouches[0]
    const { mx, my } = toCanvasCoords(touch.clientX, touch.clientY)

    // If we just tapped the stock (no meaningful drag), draw from stock
    const hit = touchHitRef.current
    if (hit?.zone === 'stock' && !dragRef.current?.cards.length) {
      engineRef.current.drawFromStock()
      audio.playDeal()
      refreshState()
      touchHitRef.current = null
      return
    }

    endDrag(mx, my)
    touchHitRef.current = null
  }, [toCanvasCoords, endDrag, refreshState, audio])

  const handleNewGame = useCallback(() => {
    engineRef.current.newGame(drawMode)
    cascadeRef.current = []
    cascadeStartRef.current = null
    setShowVictoryOverlay(false)
    setShowFreePlayWin(false)
    startDealAnimation(performance.now())
    refreshState()
  }, [drawMode, refreshState, startDealAnimation])

  const handleUndo = useCallback(() => {
    const did = engineRef.current.undo()
    if (did) {
      audio.playUndo()
      refreshState()
    }
  }, [refreshState, audio])

  // Tutorial dismiss
  const dismissTutorial = useCallback(() => {
    setShowTutorial(false)
    try {
      localStorage.setItem('sol-tutorial-seen', '1')
    } catch {
      // Ignore
    }
  }, [])

  const score = gameState?.score ?? 0
  const moveCount = gameState?.moveCount ?? 0
  const status = gameState?.gameStatus ?? GameStatus.IDLE
  const historyLen = gameState?.history.length ?? 0

  // Show result card overlay when daily game is done and cascade finished
  if (isDaily && dailyResult && showVictoryOverlay) {
    return (
      <div className="game-wrapper">
        <ResultCard
          result={dailyResult}
          onPlayFree={onPlayFree ?? (() => {})}
        />
      </div>
    )
  }

  // For daily mode: show ResultCard immediately if game was already played before mounting
  if (isDaily && dailyResult && existingDailyResult) {
    return (
      <div className="game-wrapper">
        <ResultCard
          result={dailyResult}
          onPlayFree={onPlayFree ?? (() => {})}
        />
      </div>
    )
  }

  return (
    <div className="game-wrapper">
      {/* Tutorial overlay */}
      {showTutorial && (
        <div
          className="tutorial-overlay"
          role="dialog"
          aria-label="Game tutorial"
          onClick={dismissTutorial}
          onTouchEnd={dismissTutorial}
        >
          <div className="tutorial-box">
            <p>Drag cards to move them.</p>
            <p>Double-click to auto-move to foundation.</p>
            <p>Draw 1 or Draw 3 from stock.</p>
            <p className="tutorial-hint">Tap anywhere to dismiss</p>
          </div>
        </div>
      )}
      <div className="hud" role="toolbar" aria-label="Game controls">
        <span className="hud-stat">Score: <strong>{score}</strong></span>
        <span className="hud-stat">Moves: <strong>{moveCount}</strong></span>
        {isDaily ? (
          <span className="hud-badge">Daily</span>
        ) : (
          <span className="hud-badge">{drawMode === DrawMode.DRAW_1 ? 'Draw 1' : 'Draw 3'}</span>
        )}
        {status === GameStatus.WON && !isDaily && !showVictoryOverlay && (
          <span className="hud-win">You Win!</span>
        )}
        <button
          className="hud-btn"
          onClick={handleUndo}
          disabled={historyLen === 0}
          aria-label="Undo last move"
        >
          Undo
        </button>
        {!isDaily && (
          <button
            className="hud-btn hud-btn--primary"
            onClick={handleNewGame}
            aria-label="Start a new game"
          >
            New Game
          </button>
        )}
      </div>
      <canvas
        ref={canvasRef}
        width={CANVAS_W}
        height={CANVAS_H}
        className="game-canvas"
        aria-label="Solitaire game board"
        role="img"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      />
      {!isDaily && showFreePlayWin && (
        <div
          className="victory-overlay"
          role="dialog"
          aria-label="Victory"
        >
          <div className="victory-box">
            <h2 className="victory-heading">You Win!</h2>
            <p className="victory-stats">Score: {score} | Moves: {moveCount}</p>
            <button
              className="hud-btn hud-btn--primary"
              onClick={handleNewGame}
              aria-label="Start a new game"
            >
              New Game
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
