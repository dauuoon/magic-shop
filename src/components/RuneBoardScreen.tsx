import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, MouseEvent, PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { CRAFTING_MATERIALS } from '../data/items'
import type { CraftRatios } from '../data/itemCrafting'
import { STONE_FRAMES } from '../data/itemCrafting'
import { MATERIAL_COLOR_STOPS } from '../data/materialColors'
import { canPlaceOpenRune, evaluateCraftBoard, evaluateMarkedBoard, getBoardLeaderShape, RUNE_EFFECT_NAMES, RUNE_PUZZLE_SETTINGS, runeCells } from '../lib/runeBoard'
import { STONE_ORNAMENTS } from '../data/stoneOrnaments'
import { getNewRuneConnections, getRuneConnectionScore } from '../lib/runeConnectionScore'
import { playCoinSound } from '../lib/coinSound'
import type { RuneBoard, RuneEffect, RuneFrameMark, RuneLeaderShape, RuneMark, RuneOrnamentMark, RunePowderMark, RunePlacement, RunePoint } from '../lib/runeBoard'
import RuneBlock from './RuneBlock'
import RuneSymbol from './RuneSymbol'
import CraftActionButton from './CraftActionButton'
import TopBar from './TopBar'
import './RuneBoardScreen.css'

type Props = {
  materialIds: [string, string, string]
  ratios: CraftRatios
  modifierId: string
  secondaryId?: string
  leaderShape: RuneLeaderShape
  openCells: RunePoint[]
  marks: RuneMark[]
  frameMark?: RuneFrameMark
  initialBoard: RuneBoard | null
  size?: 3 | 4
  ornament?: RuneOrnamentMark | null
  powder?: RunePowderMark | null
  onRemoveBlockedCell?: (point: RunePoint) => { ok: true } | { ok: false; reason: 'insufficientCoins' | 'storage' | 'invalidSelection' }
  onPlacementsChange?: (placements: RunePlacement[]) => boolean
  onBack: () => void
  onContinue: (board: RuneBoard) => void
}

const nameOf = (id: string) => CRAFTING_MATERIALS.find(material => material.id === id)?.name ?? id
const same = ([x, y]: RunePoint, [otherX, otherY]: RunePoint) => x === otherX && y === otherY
const boundsOf = (piece: RunePlacement, leaderId: string, leaderShape: RuneLeaderShape, secondaryId?: string) => {
  const cells = runeCells(piece, leaderId, leaderShape, secondaryId)
  const x = Math.min(...cells.map(point => point[0]))
  const y = Math.min(...cells.map(point => point[1]))
  return {
    x, y,
    width: Math.max(...cells.map(point => point[0])) - x + 1,
    height: Math.max(...cells.map(point => point[1])) - y + 1,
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

type DropCell = { point: RunePoint; left: number; right: number; top: number; bottom: number }

const DRAG_BLOCK_SCALE = 0.72
const MAX_FOOTPRINT_SNAP_DISTANCE = 1.4

export function findRuneDropTarget(x: number, y: number, cells: DropCell[], isValid: (point: RunePoint) => boolean): RunePoint | null {
  let nearest: RunePoint | null = null
  let nearestDistance = Infinity
  let nearestValid: RunePoint | null = null
  let nearestValidDistance = Infinity
  for (const cell of cells) {
    const dx = Math.max(cell.left - x, 0, x - cell.right)
    const dy = Math.max(cell.top - y, 0, y - cell.bottom)
    const distance = Math.hypot(dx, dy)
    if (distance > Math.min(cell.right - cell.left, cell.bottom - cell.top) * 0.85) continue
    if (distance < nearestDistance) {
      nearest = cell.point
      nearestDistance = distance
    }
    if (distance < nearestValidDistance && isValid(cell.point)) {
      nearestValid = cell.point
      nearestValidDistance = distance
    }
  }
  return nearestValid ?? nearest
}

export function findRuneDropPlacement(
  x: number, y: number, cells: DropCell[], offsets: RunePoint[], grabbed: RunePoint,
  strideX: number, strideY: number, isValid: (anchor: RunePoint) => boolean,
): RunePoint | null {
  const anchorFor = (point: RunePoint, offset: RunePoint): RunePoint => [point[0] - offset[0], point[1] - offset[1]]
  const direct = findRuneDropTarget(x, y, cells, point => isValid(anchorFor(point, grabbed)))
  const directAnchor = direct && anchorFor(direct, grabbed)
  if (directAnchor && isValid(directAnchor)) return directAnchor

  const nearBoard = offsets.some(offset => findRuneDropTarget(
    x + (offset[0] - grabbed[0]) * strideX,
    y + (offset[1] - grabbed[1]) * strideY,
    cells, () => true,
  ))
  if (!nearBoard || offsets.length === 1) return null

  let best: RunePoint | null = null
  let bestDistance = Infinity
  for (const { point: anchor } of cells) {
    if (!isValid(anchor)) continue
    let distance = 0
    for (const part of offsets) {
      const cell = cells.find(candidate => same(candidate.point, [anchor[0] + part[0], anchor[1] + part[1]]))
      if (!cell) { distance = Infinity; break }
      const dx = (x + (part[0] - grabbed[0]) * strideX - (cell.left + cell.right) / 2) / (cell.right - cell.left)
      const dy = (y + (part[1] - grabbed[1]) * strideY - (cell.top + cell.bottom) / 2) / (cell.bottom - cell.top)
      distance += dx * dx + dy * dy
    }
    if (distance / offsets.length <= MAX_FOOTPRINT_SNAP_DISTANCE ** 2 && distance < bestDistance) {
      best = anchor
      bestDistance = distance
    }
  }
  return best
}

export default function RuneBoardScreen({ materialIds, ratios, modifierId, secondaryId, leaderShape: selectedShape, openCells, marks, frameMark, initialBoard, size = 3, ornament, powder, onRemoveBlockedCell, onPlacementsChange, onBack, onContinue }: Props) {
  const leaderShape = initialBoard ? getBoardLeaderShape(initialBoard) ?? selectedShape : selectedShape
  const secondaryMaterialId = initialBoard?.secondaryId ?? secondaryId
  const cellsOf = (piece: RunePlacement) => runeCells(piece, modifierId, leaderShape, secondaryMaterialId)
  const [placements, setPlacements] = useState<RunePlacement[]>(initialBoard?.placements ?? [])
  const [selected, setSelected] = useState<string | null>(null)
  const [turnsByMaterial, setTurnsByMaterial] = useState<Record<string, number>>({})
  const [preview, setPreview] = useState<RunePlacement | null>(null)
  const [dragVisual, setDragVisual] = useState<DragVisual | null>(null)
  const [landing, setLanding] = useState<{ id: string; sequence: number } | null>(null)
  const [connectionFlash, setConnectionFlash] = useState<{ ids: string[]; sequence: number } | null>(null)
  const [selectedEffect, setSelectedEffect] = useState<RuneEffect | null>(initialBoard?.mark?.effect ?? null)
  const [message, setMessage] = useState('')
  const [blockedSelection, setBlockedSelection] = useState<RunePoint | null>(null)
  const [removalError, setRemovalError] = useState('')
  const [removedCells, setRemovedCells] = useState<{ point: RunePoint; id: number }[]>([])
  const moldRef = useRef<HTMLDivElement>(null)
  const placementSoundRef = useRef<HTMLAudioElement | null>(null)
  const connectionSoundRef = useRef<HTMLAudioElement | null>(null)
  const removalSoundRef = useRef<HTMLAudioElement | null>(null)
  const removalSequenceRef = useRef(0)
  const connectionSequenceRef = useRef(0)
  const dragRef = useRef<{ id: number; x: number; y: number; moved: boolean; visual: DragVisual | null; onTap: () => void } | null>(null)
  const coveredMarks = marks.filter(mark => placements.some(piece => cellsOf(piece).some(cell => same(cell, mark.position))))
  const chosenMark = coveredMarks.length === 1 ? coveredMarks[0] : coveredMarks.find(mark => mark.effect === selectedEffect)
  const puzzle = { size, openCells, marks: [marks[0]] as [RuneMark], ...(frameMark ? { frameMark } : {}), ornament: ornament ?? null, ...(powder !== undefined ? { powder } : {}) }
  const board = ornament !== undefined || frameMark || secondaryMaterialId
    ? evaluateCraftBoard(placements, modifierId, leaderShape, puzzle, secondaryMaterialId)
    : evaluateMarkedBoard(placements, modifierId, chosenMark ?? marks[0], leaderShape, openCells)
  const ornamentPiece = ornament && placements.find(piece => cellsOf(piece).some(cell => same(cell, ornament.position)))
  const ornamentCovered = Boolean(ornamentPiece && dragVisual?.materialId !== ornamentPiece.materialId)
  const ornamentBlooming = ornamentCovered && landing && ornamentPiece?.materialId === landing.id
  const powderPiece = powder && placements.find(piece => cellsOf(piece).some(cell => same(cell, powder.position)))
  const powderCovered = Boolean(powderPiece && dragVisual?.materialId !== powderPiece.materialId)
  const framePiece = frameMark && placements.find(piece => cellsOf(piece).some(cell => same(cell, frameMark.position)))
  const frameCovered = Boolean(framePiece && dragVisual?.materialId !== framePiece.materialId)
  const complete = materialIds.every(id => placements.some(piece => piece.materialId === id))
    && Boolean(chosenMark) && (!frameMark || frameCovered) && !dragVisual
  const displayedMark = chosenMark ?? (marks.length === 1 ? marks[0] : null)

  const cancelRemoval = () => {
    if (blockedSelection) {
      moldRef.current?.querySelector<HTMLButtonElement>(`[data-x="${blockedSelection[0]}"][data-y="${blockedSelection[1]}"]`)?.focus()
    }
    setBlockedSelection(null)
    setRemovalError('')
  }

  useEffect(() => {
    const sound = new Audio(`${import.meta.env.BASE_URL}assets/sound/thud.mp3`)
    sound.preload = 'auto'
    sound.volume = 0.7
    placementSoundRef.current = sound
    const connectionSound = new Audio(`${import.meta.env.BASE_URL}assets/sound/shine_0.mp3`)
    connectionSound.preload = 'auto'
    connectionSoundRef.current = connectionSound
    const removalSound = new Audio(`${import.meta.env.BASE_URL}assets/sound/stone-delete.mp3`)
    removalSound.preload = 'auto'
    removalSoundRef.current = removalSound
    return () => {
      placementSoundRef.current = null
      connectionSoundRef.current = null
      removalSoundRef.current = null
      sound.pause()
      sound.removeAttribute('src')
      sound.load()
      connectionSound.pause()
      connectionSound.removeAttribute('src')
      connectionSound.load()
      removalSound.pause()
      removalSound.removeAttribute('src')
      removalSound.load()
    }
  }, [])

  useEffect(() => {
    if (!connectionFlash) return
    const timer = window.setTimeout(() => setConnectionFlash(null), 900)
    return () => window.clearTimeout(timer)
  }, [connectionFlash])

  const returnToTray = (piece: RunePlacement) => {
    const next = placements.filter(entry => entry.materialId !== piece.materialId)
    if (onPlacementsChange && !onPlacementsChange(next)) {
      setMessage('배치를 저장하지 못했습니다. 다시 시도해 주세요.')
      return
    }
    if (marks.some(mark => mark.effect === selectedEffect && cellsOf(piece).some(cell => same(cell, mark.position)))) setSelectedEffect(null)
    setPlacements(next)
    setSelected(piece.materialId)
    if (piece.materialId === modifierId || piece.materialId === secondaryMaterialId) {
      setTurnsByMaterial(current => ({ ...current, [piece.materialId]: piece.turns }))
    }
    setMessage('')
  }

  const place = (piece: RunePlacement) => {
    if (!canPlaceOpenRune(piece, placements, modifierId, leaderShape, openCells, size, secondaryMaterialId)) {
      setMessage('막힌 칸이거나 틀 밖 또는 다른 블록과 겹쳐요.')
      return
    }
    const previous = placements.find(entry => entry.materialId === piece.materialId)
    if (previous && previous.turns === piece.turns && same(previous.anchor, piece.anchor)) {
      setSelected(null)
      setPreview(null)
      setMessage('')
      return
    }
    const nextPlacements = [...placements.filter(entry => entry.materialId !== piece.materialId), piece]
    if (onPlacementsChange && !onPlacementsChange(nextPlacements)) {
      setMessage('배치를 저장하지 못했습니다. 다시 시도해 주세요.')
      return
    }
    const sound = placementSoundRef.current ?? new Audio(`${import.meta.env.BASE_URL}assets/sound/thud.mp3`)
    sound.volume = 0.7
    sound.currentTime = 0
    void sound.play().catch((error: unknown) => console.warn('블록 배치 효과음을 재생하지 못했습니다.', error))
    const newConnections = getNewRuneConnections(placements, piece, modifierId, leaderShape, secondaryMaterialId)
    if (newConnections.length) {
      setConnectionFlash({ ids: [piece.materialId, ...newConnections], sequence: ++connectionSequenceRef.current })
      const connectionSound = connectionSoundRef.current
      if (connectionSound) {
        connectionSound.currentTime = 0
        void connectionSound.play().catch((error: unknown) => console.warn('블록 연결 효과음을 재생하지 못했습니다.', error))
      }
    }
    if (selectedEffect && !marks.some(mark => mark.effect === selectedEffect
      && nextPlacements.some(entry => cellsOf(entry).some(cell => same(cell, mark.position))))) setSelectedEffect(null)
    setPlacements(nextPlacements)
    setLanding(current => ({ id: piece.materialId, sequence: (current?.sequence ?? 0) + 1 }))
    setSelected(null)
    setPreview(null)
    setMessage('')
  }
  const placementAt = (x: number, y: number, visual: DragVisual): RunePlacement | null => {
    const cells = moldRef.current?.querySelectorAll<HTMLElement>('[data-rune-cell]')
    if (!cells) return null
    const candidates = Array.from(cells, cell => {
      const bounds = cell.getBoundingClientRect()
      return { point: [Number(cell.dataset.x), Number(cell.dataset.y)] as RunePoint, left: bounds.left, right: bounds.right, top: bounds.top, bottom: bounds.bottom }
    })
    const toPlacement = (anchor: RunePoint): RunePlacement => ({
      materialId: visual.materialId, turns: visual.turns, anchor,
    })
    const offsets = cellsOf(toPlacement([0, 0]))
    const anchor = findRuneDropPlacement(x, y, candidates, offsets, visual.offset,
      (visual.cellWidth + visual.columnGap) * DRAG_BLOCK_SCALE, (visual.cellHeight + visual.rowGap) * DRAG_BLOCK_SCALE,
      candidate => canPlaceOpenRune(toPlacement(candidate), placements, modifierId, leaderShape, openCells, size, secondaryMaterialId))
    return anchor ? toPlacement(anchor) : null
  }
  const startDrag = (event: PointerEvent<HTMLElement>, onTap: () => void, id?: string, rotation = 0, offset?: RunePoint) => {
    if (!event.isPrimary || event.button !== 0) return
    const moldNode = moldRef.current
    const socket = moldNode?.querySelector<HTMLElement>('[data-rune-cell]')
    if (!moldNode || !socket) return
    if (id) {
      setLanding(null)
      setConnectionFlash(null)
    }
    if (id && !offset && (id === modifierId || id === secondaryMaterialId)) {
      const image = event.currentTarget.querySelector<SVGSVGElement>('.rune-card-image')
      if (image) {
        const imageBounds = image.getBoundingClientRect()
        const piece = { materialId: id, anchor: [0, 0] as RunePoint, turns: rotation }
        const cells = cellsOf(piece)
        const origin = boundsOf(piece, modifierId, leaderShape, secondaryMaterialId)
        offset = cells.reduce((closest, cell) => {
          const distance = ([x, y]: RunePoint) => Math.hypot(
            event.clientX - (imageBounds.left + (x - origin.x + 0.5) * imageBounds.width / origin.width),
            event.clientY - (imageBounds.top + (y - origin.y + 0.5) * imageBounds.height / origin.height),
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
    setPreview(placementAt(event.clientX, event.clientY, visual))
  }
  const endDrag = (event: PointerEvent<HTMLElement>) => {
    const drag = dragRef.current
    if (!drag || drag.id !== event.pointerId) return
    if (event.type === 'pointerup' && !drag.moved) {
      drag.onTap()
    } else if (event.type === 'pointerup' && drag.moved && drag.visual) {
      const tray = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-rune-tray]')
      const visual = drag.visual
      const placement = placementAt(event.clientX, event.clientY, visual)
      if (tray?.dataset.runeTray === visual.materialId) {
        returnToTray({ materialId: visual.materialId, turns: visual.turns, anchor: [0, 0] })
      } else if (placement) {
        place(placement)
      } else {
        setMessage('블록을 놓을 수 있는 빈칸 가까이 옮겨 주세요.')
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
  const rotate = (materialId: string) => {
    if (placements.some(piece => piece.materialId === materialId) || dragRef.current) return
    setSelected(materialId)
    setTurnsByMaterial(current => ({ ...current, [materialId]: ((current[materialId] ?? 0) + 1) % 4 }))
    setMessage('')
  }

  return (
    <div className="rune-screen">
      <div className="rune-backdrop" aria-hidden style={{ backgroundImage: `url("${import.meta.env.BASE_URL}assets/background/make2_back.png")` }} />
      <TopBar title="재료 조합" hideResources onBack={onBack} />
      <main className="rune-content">
        <div className="rune-workspace">
          <div className="rune-mold-frame">
            <div className="rune-mold" ref={moldRef} aria-label="마법석 조합 틀" style={{ '--rune-size': size } as CSSProperties}>
              {Array.from({ length: size * size }, (_, index) => {
                const x = index % size
                const y = Math.floor(index / size)
                const point: RunePoint = [x, y]
                const blocked = !openCells.some(cell => same(cell, point))
                const piece = placements.find(item => cellsOf(item).some(cell => same(cell, point)))
                const mark = marks.find(entry => same(point, entry.position))
                const frameTarget = frameMark && same(point, frameMark.position)
                const highlighted = preview && cellsOf(preview).some(cell => same(cell, point))
                const valid = preview && canPlaceOpenRune(preview, placements, modifierId, leaderShape, openCells, size, secondaryMaterialId)
                const onTap = () => {
                  if (blocked) {
                    setBlockedSelection(point)
                    setRemovalError('')
                    setMessage('')
                  } else if (piece) {
                    returnToTray(piece)
                  } else if (selected) {
                    place({ materialId: selected, anchor: point, turns: turnsByMaterial[selected] ?? 0 })
                  }
                }
                return (
                  <button key={`${x},${y}`} type="button" data-rune-cell data-x={x} data-y={y} data-suppress-tap-sfx="true" disabled={blocked && !onRemoveBlockedCell}
                    aria-label={`${y + 1}행 ${x + 1}열${blocked ? ` 막힌 칸${onRemoveBlockedCell ? ` 제거 ${RUNE_PUZZLE_SETTINGS.blockedCellCost}골드` : ''}` : piece ? ` ${nameOf(piece.materialId)}` : ' 빈칸'}${mark ? ` ${RUNE_EFFECT_NAMES[mark.effect]} 각인` : ''}${frameTarget ? ` ${STONE_FRAMES[frameMark.frame].name} 틀 각인` : ''}${ornament && same(point, ornament.position) ? ` ${STONE_ORNAMENTS[ornament.kind].name} 장식` : ''}${powder && same(point, powder.position) ? ` 가루 ${powder.amount}%` : ''}`}
                    {...pointerHandlers(onTap, piece?.materialId, piece?.turns, piece ? [x - piece.anchor[0], y - piece.anchor[1]] : undefined)}
                    className={`rune-socket ${blocked ? 'is-blocked' : ''} ${(mark || frameTarget) && !piece ? 'is-required' : ''} ${blockedSelection && same(point, blockedSelection) ? 'is-removal-selected' : ''} ${highlighted && valid ? 'is-preview' : ''}`}
                    style={{ gridColumn: x + 1, gridRow: y + 1 }}>
                    {blocked && onRemoveBlockedCell && <span className="rune-remove-hint" aria-hidden="true">×</span>}
                  </button>
                )
              })}
              {removedCells.map(({ point: [x, y], id }) => <span key={id} className="rune-removed-cell" aria-hidden="true"
                style={{
                  left: `calc(${x} * (var(--rune-cell) + var(--rune-gap)))`,
                  top: `calc(${y} * (var(--rune-cell) + var(--rune-gap)))`,
                }} onAnimationEnd={() => setRemovedCells(current => current.filter(cell => cell.id !== id))} />)}
              {placements.map(piece => {
                const bounds = boundsOf(piece, modifierId, leaderShape, secondaryMaterialId)
                const large = piece.materialId === modifierId
                const double = piece.materialId === secondaryMaterialId
                const style: CSSProperties & { '--rune-glow': string } = {
                  left: `calc(${bounds.x} * (var(--rune-cell) + var(--rune-gap)) + 0.04 * var(--rune-cell))`,
                  top: `calc(${bounds.y} * (var(--rune-cell) + var(--rune-gap)) + 0.04 * var(--rune-cell))`,
                  width: `calc(${bounds.width - 0.08} * var(--rune-cell) + ${bounds.width - 1} * var(--rune-gap))`,
                  height: `calc(${bounds.height - 0.08} * var(--rune-cell) + ${bounds.height - 1} * var(--rune-gap))`,
                  '--rune-glow': MATERIAL_COLOR_STOPS[piece.materialId][0],
                }
                return (
                  <span key={`${piece.materialId}-${landing?.id === piece.materialId ? landing.sequence : 0}`}
                    className={`rune-placed-image ${large ? 'is-large' : ''} ${double ? 'is-double' : ''} ${landing?.id === piece.materialId ? 'is-landing' : ''} ${dragVisual?.materialId === piece.materialId ? 'is-dragging' : ''}`}
                    style={style} aria-hidden>
                    <span key={connectionFlash?.ids.includes(piece.materialId) ? connectionFlash.sequence : 0}
                      className={`rune-piece-art ${connectionFlash?.ids.includes(piece.materialId) ? 'is-connecting' : ''}`}>
                      <RuneBlock materialId={piece.materialId} large={large} double={double} turns={piece.turns} leaderShape={leaderShape} />
                    </span>
                  </span>
                )
              })}
              {marks.map(mark => {
                const coveringPiece = placements.find(piece => cellsOf(piece).some(cell => same(cell, mark.position)))
                const covered = Boolean(coveringPiece && dragVisual?.materialId !== coveringPiece.materialId)
                const selectable = covered && coveredMarks.length > 1
                const dimmed = coveredMarks.length > 1 && (chosenMark ? mark.effect !== chosenMark.effect : covered)
                const blooming = covered && landing && coveringPiece?.materialId === landing.id
                const style: CSSProperties = {
                  left: `calc(${mark.position[0]} * (var(--rune-cell) + var(--rune-gap)))`,
                  top: `calc(${mark.position[1]} * (var(--rune-cell) + var(--rune-gap)))`,
                }
                return (
                  <span key={`${mark.effect}-${blooming ? landing.sequence : 0}`}
                    className={`rune-mark ${covered ? 'is-covered' : ''} ${blooming ? 'is-blooming' : ''} ${dimmed ? 'is-dimmed' : ''}`}
                    data-rune-mark={mark.effect} style={style}>
                    <RuneSymbol effect={mark.effect} />
                    {selectable && <button type="button" className="rune-mark-select"
                      aria-label={`${RUNE_EFFECT_NAMES[mark.effect]} 각인 선택`} aria-pressed={chosenMark?.effect === mark.effect}
                      onClick={() => { setSelectedEffect(mark.effect); setMessage('') }} />}
                  </span>
                )
              })}
              {frameMark && <span data-rune-frame={frameMark.frame}
                className={`rune-frame-mark ${frameCovered ? 'is-covered' : ''}`}
                aria-label={`${STONE_FRAMES[frameMark.frame].name} 틀 각인 ${frameCovered ? '완성' : '덮기'}`}
                style={{
                  left: `calc(${frameMark.position[0]} * (var(--rune-cell) + var(--rune-gap)))`,
                  top: `calc(${frameMark.position[1]} * (var(--rune-cell) + var(--rune-gap)))`,
                }}>
                <img src={`${import.meta.env.BASE_URL}${STONE_FRAMES[frameMark.frame].image}`} alt="" draggable={false} />
              </span>}
              {ornament && <span key={`${ornament.kind}-${ornamentBlooming ? landing.sequence : 0}`}
                data-rune-ornament={ornament.kind}
                className={`rune-ornament ${ornamentCovered ? 'is-covered' : ''} ${ornamentBlooming ? 'is-blooming' : ''}`}
                aria-hidden style={{
                  left: `calc(${ornament.position[0]} * (var(--rune-cell) + var(--rune-gap)))`,
                  top: `calc(${ornament.position[1]} * (var(--rune-cell) + var(--rune-gap)))`,
                }}>
                <img src={`${import.meta.env.BASE_URL}${STONE_ORNAMENTS[ornament.kind].image}`} alt="" draggable={false}
                  onError={() => console.error('세공 장식 이미지를 불러오지 못했습니다.', ornament.kind)} />
              </span>}
              {powder && <span data-rune-powder={powder.amount}
                className={`rune-powder ${powderCovered ? 'is-covered' : ''}`} aria-hidden style={{
                  left: `calc(${powder.position[0]} * (var(--rune-cell) + var(--rune-gap)))`,
                  top: `calc(${powder.position[1]} * (var(--rune-cell) + var(--rune-gap)))`,
                }}>
                <svg className="rune-powder-image" viewBox="0 0 48 32" fill="currentColor">
                  <path d="M22 5 24.5 13 32 15.5 24.5 18 22 26 19.5 18 12 15.5 19.5 13Z" />
                  <path d="M36 5 37.2 9 41 10.2 37.2 11.4 36 15.4 34.8 11.4 31 10.2 34.8 9Z" />
                  <path d="M9 17 10.1 20.3 13.5 21.5 10.1 22.7 9 26 7.9 22.7 4.5 21.5 7.9 20.3Z" />
                </svg>
                <span>{powder.amount}%</span>
              </span>}
              {placements.flatMap(piece => {
                const cells = cellsOf(piece)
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
            const double = id === secondaryMaterialId
            const existing = placements.find(entry => entry.materialId === id)
            const piece = { materialId: id, anchor: [0, 0] as RunePoint, turns: existing?.turns ?? turnsByMaterial[id] ?? 0 }
            const bounds = boundsOf(piece, modifierId, leaderShape, secondaryMaterialId)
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
                    <RuneBlock materialId={id} large={large} double={double} turns={piece.turns} leaderShape={leaderShape}
                      style={(large && leaderShape === 'line') || double ? { width: `calc(var(--rune-mini) * ${bounds.width})`, height: `calc(var(--rune-mini) * ${bounds.height})` } : undefined}
                      className={`rune-card-image ${large ? 'is-large' : ''} ${double ? 'is-double' : ''} ${placed || dragVisual?.materialId === id ? 'is-hidden' : ''}`} />
                  </span>
                  <span>{nameOf(id)}</span><span className="rune-ratio">{ratios[index]}%</span>
                </button>
                {(large || double) && (
                  <button type="button" className="rune-rotate rune-rotate-tray" aria-label={`${large ? 3 : 2}칸 블록 돌리기`}
                    disabled={placed || dragVisual?.materialId === id} onClick={() => rotate(id)}>회전</button>
                )}
              </div>
            )
          })}
        </div>
        <div className="rune-footer">
          <div className="rune-message" role="status">
            <div className="rune-status-line">
              필수: {displayedMark
                ? <><strong>{RUNE_EFFECT_NAMES[displayedMark.effect]} 각인</strong> {chosenMark ? '완료' : '필요'}</>
                : coveredMarks.length > 1 ? '각인 선택 필요' : '각인 덮기 필요'}, {frameMark
                ? <><strong>{STONE_FRAMES[frameMark.frame].name} 틀</strong> {frameCovered ? '완료' : '필요'}</>
                : '틀 없음'}
            </div>
            <div className="rune-status-line">
              선택: {ornament
                ? <><strong>{STONE_ORNAMENTS[ornament.kind].name} 장식</strong> {ornamentCovered ? '획득' : '미획득'}</>
                : '장식 없음'}, {powder
                ? <><strong>가루 {powder.amount}%</strong> {powderCovered ? '획득' : '미획득'}</>
                : '가루 없음'} · 연결 ({getRuneConnectionScore(board)}점)
            </div>
            {message && <div>{message}</div>}
          </div>
          <CraftActionButton disabled={!complete} onClick={() => onContinue(board)}>솥으로 옮기기</CraftActionButton>
        </div>
      </main>
      {blockedSelection && onRemoveBlockedCell && <div className="rune-removal-overlay" onKeyDown={event => {
        if (event.key === 'Escape') { event.preventDefault(); cancelRemoval() }
        if (event.key === 'Tab') {
          const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
          const first = buttons[0]
          const last = buttons[buttons.length - 1]
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
        }
      }}>
        <div className="rune-removal-dialog" role="dialog" aria-modal="true" aria-labelledby="rune-removal-title">
          <p id="rune-removal-title" className="rune-removal-title">블럭을 제거할까요?</p>
          <p>{blockedSelection[1] + 1}행 {blockedSelection[0] + 1}열 · <span className="rune-removal-cost" aria-label={`${RUNE_PUZZLE_SETTINGS.blockedCellCost}골드 소모`}>
            <img src={`${import.meta.env.BASE_URL}assets/particle/money.png`} alt="" draggable={false} />
            {RUNE_PUZZLE_SETTINGS.blockedCellCost} 소모
          </span></p>
          {removalError && <p className="rune-removal-error" role="alert">{removalError}</p>}
          <div className="rune-removal-actions">
            <button type="button" autoFocus onClick={cancelRemoval}>취소</button>
            <button type="button" data-suppress-tap-sfx="true" onClick={() => {
              const result = onRemoveBlockedCell(blockedSelection)
              if (!result.ok) {
                setRemovalError(result.reason === 'insufficientCoins' ? '골드가 부족합니다.' : '블럭을 제거하지 못했습니다. 다시 시도해 주세요.')
                return
              }
              playCoinSound()
              const id = ++removalSequenceRef.current
              setRemovedCells(current => [...current, { point: blockedSelection, id }])
              const sound = removalSoundRef.current
              if (sound) {
                sound.currentTime = 0
                void sound.play().catch((error: unknown) => console.warn('막힌 칸 제거 효과음을 재생하지 못했습니다.', error))
              }
              setBlockedSelection(null)
              setRemovalError('')
              setMessage('블럭을 제거했습니다.')
            }}>제거</button>
          </div>
        </div>
      </div>}
      {dragVisual && createPortal(
        <div className="rune-drag-visual" aria-hidden style={{ left: dragVisual.x, top: dragVisual.y }}>
          {(() => {
            const large = dragVisual.materialId === modifierId
            const double = dragVisual.materialId === secondaryMaterialId
            const bounds = boundsOf({ materialId: dragVisual.materialId, anchor: [0, 0], turns: dragVisual.turns }, modifierId, leaderShape, secondaryMaterialId)
            const cellWidth = dragVisual.cellWidth * DRAG_BLOCK_SCALE
            const cellHeight = dragVisual.cellHeight * DRAG_BLOCK_SCALE
            const columnGap = dragVisual.columnGap * DRAG_BLOCK_SCALE
            const rowGap = dragVisual.rowGap * DRAG_BLOCK_SCALE
            const style: CSSProperties = {
              width: bounds.width * cellWidth + (bounds.width - 1) * columnGap,
              height: bounds.height * cellHeight + (bounds.height - 1) * rowGap,
              left: (bounds.x - dragVisual.offset[0]) * (cellWidth + columnGap) - cellWidth / 2,
              top: (bounds.y - dragVisual.offset[1]) * (cellHeight + rowGap) - cellHeight / 2,
            }
            return <RuneBlock materialId={dragVisual.materialId} large={large} double={double} turns={dragVisual.turns} leaderShape={leaderShape} className="rune-drag-image" style={style} />
          })()}
        </div>,
        document.body,
      )}
    </div>
  )
}
