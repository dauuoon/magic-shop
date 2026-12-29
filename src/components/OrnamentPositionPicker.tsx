import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import type { CraftedItemDef, CraftRatios, StoneFrame } from '../data/itemCrafting'
import { findOrnamentPosition, getOrnamentAnchor, getOrnamentFocus, ORNAMENT_POSITIONS, ORNAMENT_POSITION_NAMES, ORNAMENT_SIZE, STONE_LIGHT_EFFECTS, STONE_ORNAMENTS } from '../data/stoneOrnaments'
import type { OrnamentPosition } from '../data/stoneOrnaments'
import type { RuneBoard } from '../lib/runeBoard'
import type { GlowPoint, GlowType } from '../data/glowPowder'
import CraftedItemIcon from './CraftedItemIcon'
import StoneLightEffect from './StoneLightEffect'
import './OrnamentPositionPicker.css'

type Props = {
  materialIds: CraftedItemDef['craftedMaterialIds']
  modifierMaterialId: string
  craftRatios?: CraftRatios
  liquidSnapshot: string
  runeBoard: RuneBoard
  glowType?: GlowType | null
  glowPoints?: readonly GlowPoint[]
  frame: StoneFrame
  crystalSeed?: number
  position?: OrnamentPosition
  onChange: (position: OrnamentPosition) => void
  onDraggingChange: (dragging: boolean) => void
}

export default function OrnamentPositionPicker({ materialIds, modifierMaterialId, craftRatios, liquidSnapshot, runeBoard, glowType, glowPoints, frame, crystalSeed, position, onChange, onDraggingChange }: Props) {
  const stoneRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null)
  const [drag, setDrag] = useState<{ x: number; y: number; target: OrnamentPosition | null } | null>(null)
  const [snap, setSnap] = useState(0)
  const [message, setMessage] = useState('')
  useEffect(() => () => onDraggingChange(false), [onDraggingChange])
  useEffect(() => {
    if (!snap || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const image = stoneRef.current?.querySelector('.stone-ornament, .stone-light-aura')
    const animation = image?.animate([
      { scale: .85 }, { scale: 1.12 }, { scale: 1 },
    ], { duration: 240, easing: 'ease-out' })
    return () => animation?.cancel()
  }, [snap])
  const kind = runeBoard.ornament
  if (!kind) return null
  const ornament = STONE_ORNAMENTS[kind]
  const light = crystalSeed !== undefined
  const name = light ? STONE_LIGHT_EFFECTS[kind].name : ornament.name
  const shownPosition = drag?.target ?? position
  const showAttached = drag ? Boolean(drag.target) : light || position !== undefined
  const focus = light ? getOrnamentAnchor(frame, shownPosition ?? 'top', crystalSeed) : getOrnamentFocus(kind, frame, shownPosition, crystalSeed)
  const image = `${import.meta.env.BASE_URL}${ornament.image}`

  const attach = (next: OrnamentPosition) => {
    onChange(next)
    setSnap(value => value + 1)
    setMessage('')
  }
  const start = (event: PointerEvent<HTMLButtonElement>) => {
    if (!event.isPrimary || event.button !== 0 || dragRef.current) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
    setDrag({ x: 0, y: 0, target: null })
    onDraggingChange(true)
  }
  const move = (event: PointerEvent<HTMLButtonElement>) => {
    const current = dragRef.current
    const rect = stoneRef.current?.getBoundingClientRect()
    if (!current || current.id !== event.pointerId || !rect) return
    current.moved ||= Math.hypot(event.clientX - current.x, event.clientY - current.y) > 5
    setDrag({ x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height,
      target: findOrnamentPosition((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height, frame, crystalSeed) })
  }
  const end = (event: PointerEvent<HTMLButtonElement>, cancelled = false) => {
    const current = dragRef.current
    if (!current || current.id !== event.pointerId) return
    const rect = stoneRef.current?.getBoundingClientRect()
    const target = !cancelled && current.moved && rect
      ? findOrnamentPosition((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height, frame, crystalSeed) : null
    dragRef.current = null
    setDrag(null)
    onDraggingChange(false)
    if (target) attach(target)
    else if (!cancelled && current.moved) setMessage(light ? '빛 효과는 마법석 가장자리에 놓아 주세요.' : '장식은 마법석 가장자리에 놓아 주세요.')
  }
  const handlers = {
    onPointerDown: start, onPointerMove: move,
    onPointerUp: (event: PointerEvent<HTMLButtonElement>) => end(event),
    onPointerCancel: (event: PointerEvent<HTMLButtonElement>) => end(event, true),
    onLostPointerCapture: (event: PointerEvent<HTMLButtonElement>) => end(event, true),
  }

  return <div className="ornament-position-picker">
    <p className="ornament-position-help">{light ? '빛 효과의 위치를 선택해 주세요.' : '장식 위치를 선택해 붙여 주세요.'}</p>
    <p className="ornament-position-status" role="status">{name}({position ? `${ORNAMENT_POSITION_NAMES[position]} ${light ? '선택' : '부착'}` : '기본 위치'})</p>
    {message && <p className="ornament-position-error" role="alert">{message}</p>}
    <div ref={stoneRef} className="ornament-position-stone">
      <div className="ornament-position-art">
        <CraftedItemIcon materialIds={materialIds} modifierMaterialId={modifierMaterialId} craftRatios={craftRatios} liquidSnapshot={liquidSnapshot}
          runeBoard={showAttached ? { ...runeBoard, ...(light ? { ornamentStyle: 'light' as const } : {}) } : { ...runeBoard, ornament: undefined }} glowType={glowType} glowPoints={glowPoints} animateGlow disableCrystalRock frame={frame} crystalSeed={crystalSeed} ornamentPosition={shownPosition} className="h-full w-full" />
      </div>
      {ORNAMENT_POSITIONS.map(next => {
        const anchor = getOrnamentAnchor(frame, next, crystalSeed)
        return <button key={next} type="button" className={`ornament-position-anchor ${drag?.target === next ? 'is-preview' : ''} ${showAttached && shownPosition === next ? 'is-occupied' : ''}`}
          style={{ left: `${anchor.x * 100}%`, top: `${anchor.y * 100}%` }}
          aria-label={`${ORNAMENT_POSITION_NAMES[next]}에 ${light ? '빛 효과' : '장식'} ${light ? '놓기' : '부착'}`} aria-pressed={position === next} onClick={() => attach(next)} />
      })}
      {position !== undefined && <button type="button" {...handlers} className="ornament-position-attached" aria-label={`${name} 위치 옮기기`}
        style={{ left: `${focus.x * 100}%`, top: `${focus.y * 100}%` }} />}
      {drag && dragRef.current?.moved && !drag.target && (light
        ? <span className="ornament-position-ghost" style={{ left: `${drag.x * 100}%`, top: `${drag.y * 100}%`, width: '30%', height: '30%' }}><StoneLightEffect kind={kind} className="ornament-light-icon" /></span>
        : <img className="ornament-position-ghost" src={image} alt="" draggable={false}
          style={{ left: `${drag.x * 100}%`, top: `${drag.y * 100}%`, width: `${ORNAMENT_SIZE * 100}%`, height: `${ORNAMENT_SIZE * 100}%` }} />)}
    </div>
    {position === undefined && <button type="button" {...handlers} className="ornament-position-tray" aria-label={`${name} 드래그하여 ${light ? '놓기' : '부착'}`}>
      {light ? <StoneLightEffect kind={kind} className="ornament-light-icon" /> : <img src={image} alt="" draggable={false} />}
    </button>}
  </div>
}
