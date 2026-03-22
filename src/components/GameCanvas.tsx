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
} from '../game/renderer'
import type { DragState, HitResult } from '../game/renderer'

interface GameCanvasProps {
  drawMode: DrawMode
  onGameWon?: () => void
}

export function GameCanvas({ drawMode, onGameWon }: GameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<GameEngine>(new GameEngine())
  const stateRef = useRef<GameState | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const dragSourceRef = useRef<HitResult | null>(null)
  const dropTargetRef = useRef<string | null>(null)
  const rafRef = useRef<number>(0)
  const [gameState, setGameState] = useState<GameState | null>(null)

  // Start new game on mount / draw mode change
  useEffect(() => {
    const engine = engineRef.current
    engine.newGame(drawMode)
    const s = engine.getState()
    stateRef.current = s
    setGameState(s)
  }, [drawMode])

  // Notify parent on win
  useEffect(() => {
    if (gameState?.gameStatus === GameStatus.WON && onGameWon) {
      onGameWon()
    }
  }, [gameState?.gameStatus, onGameWon])

  // Render loop
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let running = true

    function loop(time: number) {
      if (!running) return
      if (stateRef.current && ctx) {
        render(ctx, stateRef.current, dragRef.current, time, dropTargetRef.current)
      }
      rafRef.current = requestAnimationFrame(loop)
    }

    rafRef.current = requestAnimationFrame(loop)
    return () => {
      running = false
      cancelAnimationFrame(rafRef.current)
    }
  }, [])

  const refreshState = useCallback(() => {
    const s = engineRef.current.getState()
    stateRef.current = s
    setGameState(s)
  }, [])

  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas || !stateRef.current) return
    const rect = canvas.getBoundingClientRect()
    const scaleX = CANVAS_W / rect.width
    const scaleY = CANVAS_H / rect.height
    const mx = (e.clientX - rect.left) * scaleX
    const my = (e.clientY - rect.top) * scaleY

    const hit = hitTest(mx, my, stateRef.current)
    if (!hit) return

    let cards: Card[] = []
    const state = stateRef.current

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

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!dragRef.current || !canvasRef.current || !stateRef.current) return
    const canvas = canvasRef.current
    const rect = canvas.getBoundingClientRect()
    const scaleX = CANVAS_W / rect.width
    const scaleY = CANVAS_H / rect.height
    const mx = (e.clientX - rect.left) * scaleX
    const my = (e.clientY - rect.top) * scaleY

    dragRef.current = { ...dragRef.current, x: mx, y: my, offsetX: 0, offsetY: 0 }

    // Find drop target
    const hit = hitTest(mx, my, stateRef.current)
    if (hit && (hit.zone === 'tableau' || hit.zone === 'foundation')) {
      dropTargetRef.current = dropZoneKey(hit)
    } else {
      dropTargetRef.current = null
    }
  }, [])

  const handleMouseUp = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas || !stateRef.current || !dragRef.current || !dragSourceRef.current) {
      dragRef.current = null
      dragSourceRef.current = null
      dropTargetRef.current = null
      return
    }

    const rect = canvas.getBoundingClientRect()
    const scaleX = CANVAS_W / rect.width
    const scaleY = CANVAS_H / rect.height
    const mx = (e.clientX - rect.left) * scaleX
    const my = (e.clientY - rect.top) * scaleY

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
        const to = dropHit.zone === 'foundation'
          ? { type: MoveTargetType.FOUNDATION, index: dropHit.index ?? 0 }
          : { type: MoveTargetType.TABLEAU, index: dropHit.index ?? 0 }
        engineRef.current.moveCards(from, to)
        refreshState()
      }
    }

    dragRef.current = null
    dragSourceRef.current = null
    dropTargetRef.current = null
  }, [refreshState])

  const handleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!stateRef.current) return
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const scaleX = CANVAS_W / rect.width
    const scaleY = CANVAS_H / rect.height
    const mx = (e.clientX - rect.left) * scaleX
    const my = (e.clientY - rect.top) * scaleY

    const hit = hitTest(mx, my, stateRef.current)
    if (!hit) return

    if (hit.zone === 'stock') {
      engineRef.current.drawFromStock()
      refreshState()
    }
  }, [refreshState])

  const handleDoubleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!stateRef.current) return
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const scaleX = CANVAS_W / rect.width
    const scaleY = CANVAS_H / rect.height
    const mx = (e.clientX - rect.left) * scaleX
    const my = (e.clientY - rect.top) * scaleY

    const hit = hitTest(mx, my, stateRef.current)
    if (!hit) return

    if (hit.zone === 'tableau' && hit.index !== undefined) {
      engineRef.current.autoMove(hit.index)
      refreshState()
    } else if (hit.zone === 'waste') {
      engineRef.current.autoMoveFromWaste()
      refreshState()
    }
  }, [refreshState])

  const handleNewGame = useCallback(() => {
    engineRef.current.newGame(drawMode)
    refreshState()
  }, [drawMode, refreshState])

  const handleUndo = useCallback(() => {
    engineRef.current.undo()
    refreshState()
  }, [refreshState])

  const score = gameState?.score ?? 0
  const moveCount = gameState?.moveCount ?? 0
  const status = gameState?.gameStatus ?? GameStatus.IDLE
  const historyLen = gameState?.history.length ?? 0

  return (
    <div className="game-wrapper">
      <div className="hud" role="toolbar" aria-label="Game controls">
        <span className="hud-stat">Score: <strong>{score}</strong></span>
        <span className="hud-stat">Moves: <strong>{moveCount}</strong></span>
        <span className="hud-badge">{drawMode === DrawMode.DRAW_1 ? 'Draw 1' : 'Draw 3'}</span>
        {status === GameStatus.WON && (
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
        <button
          className="hud-btn hud-btn--primary"
          onClick={handleNewGame}
          aria-label="Start a new game"
        >
          New Game
        </button>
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
      />
    </div>
  )
}
