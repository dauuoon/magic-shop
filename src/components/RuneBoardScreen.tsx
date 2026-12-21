import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, MouseEvent, PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { CRAFTING_MATERIALS } from '../data/items'
import type { CraftRatios } from '../data/itemCrafting'
import { MATERIAL_COLOR_STOPS } from '../data/materialColors'
import { canPlaceOpenRune, evaluateMarkedBoard, RUNE_EFFECT_NAMES, runeCells } from '../lib/runeBoard'
import type { RuneBoard, RuneMark, RunePlacement, RunePoint } from '../lib/runeBoard'
import { RUNE_SYMBOL_PATHS } from './runeSymbols'
import RuneBlock from './RuneBlock'
import StoneEngraving from './StoneEngraving'
import CraftActionButton from './CraftActionButton'
import TopBar from './TopBar'
import './RuneBoardScreen.css'

type Props = {
  materialIds: [string, string, string]
  ratios: CraftRatios
  modifierId: string
  mark: RuneMark
  initialBoard: RuneBoard | null
  onBack: () => void
  onContinue: (board: RuneBoard) => void
}

const nameOf = (id: string) => CRAFTING_MATERIALS.find(material => material.id === id)?.name ?? id
const same = ([x, y]: RunePoint, [otherX, otherY]: RunePoint) => x === otherX && y === otherY
const boundsOf = (piece: RunePlacement, leaderId: string) => {
  const cells = runeCells(piece, leaderId)
  return {
    x: Math.min(...cells.map(point => point[0])),
    y: Math.min(...cells.map(point => point[1])),
  }
}

type DragVisual = {
  materialId: string
  turns: number
  offset: RunePoint
  x: number
  y: number
  cellWidth: number
  cellHeight: number
  columnGap: number
  rowGap: number
}

export default function RuneBoardScreen({ materialIds, ratios, modifierId, mark, initialBoard, onBack, onContinue }: Props) {
  const [placements, setPlacements] = useState<RunePlacement[]>(initialBoard?.placements ?? [])
  const [selected, setSelected] = useState<string | null>(null)
  const [turns, setTurns] = useState(0)
  const [preview, setPreview] = useState<RunePlacement | null>(null)
  const [dragVisual, setDragVisual] = useState<DragVisual | null>(null)
  const [landing, setLanding] = useState<{ id: string; sequence: number } | null>(null)
  const [message, setMessage] = useState('')
  const moldRef = useRef<HTMLDivElement>(null)
  const placementSoundRef = useRef<HTMLAudioElement | null>(null)
  const dragRef = useRef<{ id: number; x: number; y: number; moved: boolean; visual: DragVisual | null; onTap: () => void } | null>(null)
  const board = evaluateMarkedBoard(placements, modifierId, mark)
  const coveringPiece = placements.find(piece => runeCells(piece, modifierId).some(cell => same(cell, mark.position)))
  const markCovered = Boolean(coveringPiece && dragVisual?.materialId !== coveringPiece.materialId)
  const markStyle: CSSProperties & { '--stone-accent': string } = {
    left: `calc(${mark.position[0]} * (var(--rune-cell) + var(--rune-gap)))`,
    top: `calc(${mark.position[1]} * (var(--rune-cell) + var(--rune-gap)))`,
    '--stone-accent': MATERIAL_COLOR_STOPS[modifierId][0],
  }
  const complete = materialIds.every(id => placements.some(piece => piece.materialId === id))
    && board.effects.length === 1

  useEffect(() => {
    const sound = new Audio(`${import.meta.env.BASE_URL}assets/sound/percent.mp3`)
    sound.preload = 'auto'
    placementSoundRef.current = sound
    return () => {
      placementSoundRef.current = null
      sound.pause()
      sound.removeAttribute('src')
      sound.load()
    }
  }, [])

  const returnToTray = (piece: RunePlacement) => {
    setPlacements(current => current.filter(entry => entry.materialId !== piece.materialId))
    setSelected(piece.materialId)
    if (piece.materialId === modifierId) setTurns(piece.turns)
    setMessage('')
  }

  const place = (piece: RunePlacement) => {
    if (!canPlaceOpenRune(piece, placements, modifierId)) {
      setMessage('틀 밖이거나 다른 블록과 겹쳐요.')
      return
    }
    const previous = placements.find(entry => entry.materialId === piece.materialId)
    if (previous && previous.turns === piece.turns && same(previous.anchor, piece.anchor)) {
      setSelected(null)
      setPreview(null)
      setMessage('')
      return
    }
    const sound = placementSoundRef.current ?? new Audio(`${import.meta.env.BASE_URL}assets/sound/percent.mp3`)
    sound.currentTime = 0
    void sound.play().catch((error: unknown) => console.warn('블록 배치 효과음을 재생하지 못했습니다.', error))
    setPlacements(current => [...current.filter(entry => entry.materialId !== piece.materialId), piece])
    setLanding(current => ({ id: piece.materialId, sequence: (current?.sequence ?? 0) + 1 }))
    setSelected(null)
    setPreview(null)
    setMessage('')
  }
  const pointAt = (x: number, y: number): RunePoint | null => {
    const node = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-rune-cell]')
    return node ? [Number(node.dataset.x), Number(node.dataset.y)] : null
  }
  const startDrag = (event: PointerEvent<HTMLElement>, onTap: () => void, id?: string, rotation = 0, offset?: RunePoint) => {
    if (!event.isPrimary || event.button !== 0) return
    const moldNode = moldRef.current
    const socket = moldNode?.querySelector<HTMLElement>('[data-rune-cell]')
    if (!moldNode || !socket) return
    if (id && !offset && id === modifierId) {
      const image = event.currentTarget.querySelector<SVGSVGElement>('.rune-card-image')
      if (image) {
        const imageBounds = image.getBoundingClientRect()
        const piece = { materialId: id, anchor: [0, 0] as RunePoint, turns: rotation }
        const cells = runeCells(piece, modifierId)
        const origin = boundsOf(piece, modifierId)
        offset = cells.reduce((closest, cell) => {
          const distance = ([x, y]: RunePoint) => Math.hypot(
            event.clientX - (imageBounds.left + (x - origin.x + 0.5) * imageBounds.width / 2),
            event.clientY - (imageBounds.top + (y - origin.y + 0.5) * imageBounds.height / 2),
          )
          return distance(cell) < distance(closest) ? cell : closest
        })
      }
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    const bounds = socket.getBoundingClientRect()
    const moldBounds = moldNode.getBoundingClientRect()
    const style = window.getComputedStyle(moldNode)
    dragRef.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY, moved: false,
      onTap,
      visual: id ? {
        materialId: id, turns: rotation, offset: offset ?? [0, 0], x: event.clientX, y: event.clientY,
        cellWidth: bounds.width, cellHeight: bounds.height,
        columnGap: parseFloat(style.columnGap) * moldBounds.width / parseFloat(style.width),
        rowGap: parseFloat(style.rowGap) * moldBounds.height / parseFloat(style.height),
      } : null,
    }
  }
  const moveDrag = (event: PointerEvent<HTMLElement>) => {
    const drag = dragRef.current
    if (!drag || drag.id !== event.pointerId) return
    const moved = drag.moved || Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 4
    if (!moved) return
    drag.moved = true
    if (!drag.visual) return
    const visual = { ...drag.visual, x: event.clientX, y: event.clientY }
    setDragVisual(visual)
    const point = pointAt(event.clientX, event.clientY)
    setPreview(point ? { materialId: visual.materialId, turns: visual.turns, anchor: [point[0] - visual.offset[0], point[1] - visual.offset[1]] } : null)
  }
  const endDrag = (event: PointerEvent<HTMLElement>) => {
    const drag = dragRef.current
    if (!drag || drag.id !== event.pointerId) return
    if (event.type === 'pointerup' && !drag.moved) {
      drag.onTap()
    } else if (event.type === 'pointerup' && drag.moved && drag.visual) {
      const point = pointAt(event.clientX, event.clientY)
      const tray = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-rune-tray]')
      const visual = drag.visual
      if (point) {
        place({ materialId: visual.materialId, turns: visual.turns, anchor: [point[0] - visual.offset[0], point[1] - visual.offset[1]] })
      } else if (tray?.dataset.runeTray === visual.materialId) {
        returnToTray({ materialId: visual.materialId, turns: visual.turns, anchor: [0, 0] })
      }
    }
    setPreview(null)
    setDragVisual(null)
    dragRef.current = null
  }
  const pointerHandlers = (onTap: () => void, id?: string, rotation?: number, offset?: RunePoint) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => startDrag(event, onTap, id, rotation, offset),
    onPointerMove: moveDrag,
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
    onLostPointerCapture: endDrag,
    onClick: (event: MouseEvent<HTMLElement>) => { if (event.detail === 0) onTap() },
  })
  const rotate = () => {
    if (placements.some(piece => piece.materialId === modifierId) || dragRef.current) return
    setSelected(modifierId)
    setTurns(current => (current + 1) % 4)
    setMessage('')
  }

  return (
    <div className="rune-screen">
      <div className="rune-backdrop" aria-hidden style={{ backgroundImage: `url("${import.meta.env.BASE_URL}assets/background/make2_back.png")` }} />
      <TopBar title="마법석 세공" hideResources onBack={onBack} />
      <main className="rune-content">
        <div className="rune-workspace">
          <div className="rune-mold-frame">
            <div className="rune-mold" ref={moldRef} aria-label="마법석 조합 틀">
              {Array.from({ length: 9 }, (_, index) => {
                const x = index % 3
                const y = Math.floor(index / 3)
                const point: RunePoint = [x, y]
                const piece = placements.find(item => runeCells(item, modifierId).some(cell => same(cell, point)))
                const highlighted = preview && runeCells(preview, modifierId).some(cell => same(cell, point))
                const valid = preview && canPlaceOpenRune(preview, placements, modifierId)
                const onTap = () => {
                  if (piece) {
                    returnToTray(piece)
                  } else if (selected) {
                    place({ materialId: selected, anchor: point, turns: selected === modifierId ? turns : 0 })
                  }
                }
                return (
                  <button key={`${x},${y}`} type="button" data-rune-cell data-x={x} data-y={y} data-suppress-tap-sfx="true"
                    aria-label={`${y + 1}행 ${x + 1}열${piece ? ` ${nameOf(piece.materialId)}` : ' 빈칸'}${same(point, mark.position) ? ` ${RUNE_EFFECT_NAMES[mark.effect]} 각인` : ''}`}
                    {...pointerHandlers(onTap, piece?.materialId, piece?.turns, piece ? [x - piece.anchor[0], y - piece.anchor[1]] : undefined)}
                    className={`rune-socket ${highlighted && valid ? 'is-preview' : ''}`}
                    style={{ gridColumn: x + 1, gridRow: y + 1 }} />
                )
              })}
              {placements.map(piece => {
                const bounds = boundsOf(piece, modifierId)
                const large = piece.materialId === modifierId
                const style: CSSProperties & { '--rune-glow': string } = {
                  left: `calc(${bounds.x} * (var(--rune-cell) + var(--rune-gap)))`,
                  top: `calc(${bounds.y} * (var(--rune-cell) + var(--rune-gap)))`,
                  width: large ? 'calc(2 * var(--rune-cell) + var(--rune-gap))' : 'var(--rune-cell)',
                  height: large ? 'calc(2 * var(--rune-cell) + var(--rune-gap))' : 'var(--rune-cell)',
                  '--rune-glow': MATERIAL_COLOR_STOPS[piece.materialId][0],
                }
                return (
                  <span key={`${piece.materialId}-${landing?.id === piece.materialId ? landing.sequence : 0}`}
                    className={`rune-placed-image ${large ? 'is-large' : ''} ${landing?.id === piece.materialId ? 'is-landing' : ''} ${dragVisual?.materialId === piece.materialId ? 'is-dragging' : ''}`}
                    style={style} aria-hidden>
                    <RuneBlock materialId={piece.materialId} large={large} turns={piece.turns} />
                  </span>
                )
              })}
              <span className={`rune-mark ${markCovered ? 'is-covered' : ''}`} data-rune-mark={mark.effect} aria-hidden style={markStyle}>
                {markCovered
                  ? <StoneEngraving effects={[mark.effect]} />
                  : <svg viewBox="-30 -32 60 64"><path d={RUNE_SYMBOL_PATHS[mark.effect]} /></svg>}
              </span>
              {placements.flatMap(piece => {
                const cells = runeCells(piece, modifierId)
                return cells.flatMap(([x, y]) => ([[1, 0], [0, 1]] as RunePoint[]).flatMap(([dx, dy]) => {
                  if (!cells.some(cell => same(cell, [x + dx, y + dy]))) return []
                  return [
                    <span key={`${piece.materialId}-${x}-${y}-${dx}-${dy}`}
                      className={`rune-seam ${dragVisual?.materialId === piece.materialId ? 'is-dragging' : ''}`} data-suppress-tap-sfx="true" aria-hidden
                      {...pointerHandlers(() => returnToTray(piece), piece.materialId, piece.turns, [x - piece.anchor[0], y - piece.anchor[1]])}
                      style={{
                        left: `calc(${x} * (var(--rune-cell) + var(--rune-gap)) + ${dx} * var(--rune-cell))`,
                        top: `calc(${y} * (var(--rune-cell) + var(--rune-gap)) + ${dy} * var(--rune-cell))`,
                        width: dx ? 'var(--rune-gap)' : 'var(--rune-cell)',
                        height: dy ? 'var(--rune-gap)' : 'var(--rune-cell)',
                      }} />,
                  ]
                }))
              })}
            </div>
          </div>
        </div>
        <div className="rune-materials" aria-label="재료 블록">
          {materialIds.map((id, index) => {
            const large = id === modifierId
            const existing = placements.find(entry => entry.materialId === id)
            const piece = { materialId: id, anchor: [0, 0] as RunePoint, turns: existing?.turns ?? (large ? turns : 0) }
            const placed = Boolean(existing)
            const onTap = () => {
              if (existing) returnToTray(existing)
              else {
                setSelected(id)
                setMessage('')
              }
            }
            return (
              <div key={id} className="rune-card-slot">
                <button type="button" data-rune-tray={id} data-suppress-tap-sfx="true" aria-label={`${nameOf(id)} ${ratios[index]}%${placed ? ' 배치됨' : ''}`} aria-pressed={selected === id}
                  {...pointerHandlers(onTap, placed ? undefined : id, piece.turns)}
                  className={`rune-card ${selected === id ? 'is-selected' : ''} ${placed ? 'is-placed' : ''}`}>
                  <span className="rune-card-picture" aria-hidden>
                    <span className="rune-pedestal" style={{ backgroundImage: `linear-gradient(to bottom, transparent 0%, ${MATERIAL_COLOR_STOPS[id][0]}aa 100%)` }} />
                    <RuneBlock materialId={id} large={large} turns={piece.turns} className={`rune-card-image ${large ? 'is-large' : ''} ${placed || dragVisual?.materialId === id ? 'is-hidden' : ''}`} />
                  </span>
                  <span>{nameOf(id)}</span><span className="rune-ratio">{ratios[index]}%</span>
                </button>
                {large && (
                  <button type="button" className="rune-rotate rune-rotate-tray" aria-label="3칸 블록 돌리기"
                    disabled={placed || dragVisual?.materialId === id} onClick={rotate}>회전</button>
                )}
              </div>
            )
          })}
        </div>
        <div className="rune-footer">
          <p className="rune-message" role="status">{message || (board.effects.length ? `${RUNE_EFFECT_NAMES[mark.effect]} 각인이 적용됩니다.` : `${RUNE_EFFECT_NAMES[mark.effect]} 각인 칸을 블록으로 덮어 주세요.`)}</p>
          <CraftActionButton disabled={!complete} onClick={() => onContinue(board)}>솥으로 옮기기</CraftActionButton>
        </div>
      </main>
      {dragVisual && createPortal(
        <div className="rune-drag-visual" aria-hidden style={{ left: dragVisual.x, top: dragVisual.y }}>
          {(() => {
            const large = dragVisual.materialId === modifierId
            const bounds = boundsOf({ materialId: dragVisual.materialId, anchor: [0, 0], turns: dragVisual.turns }, modifierId)
            const cellWidth = dragVisual.cellWidth * 0.72
            const cellHeight = dragVisual.cellHeight * 0.72
            const columnGap = dragVisual.columnGap * 0.72
            const rowGap = dragVisual.rowGap * 0.72
            const style: CSSProperties = {
              width: large ? 2 * cellWidth + columnGap : cellWidth,
              height: large ? 2 * cellHeight + rowGap : cellHeight,
              left: (bounds.x - dragVisual.offset[0]) * (cellWidth + columnGap) - cellWidth / 2,
              top: (bounds.y - dragVisual.offset[1]) * (cellHeight + rowGap) - cellHeight / 2,
            }
            return <RuneBlock materialId={dragVisual.materialId} large={large} turns={dragVisual.turns} className="rune-drag-image" style={style} />
          })()}
        </div>,
        document.body,
      )}
    </div>
  )
}
