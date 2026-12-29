import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { GLOW_POWDERS, getGlowPowderPointLimit, GLOW_POWDER_PERCENT_PER_POINT, isStoneSurface, MAX_GLOW_POINTS } from '../data/glowPowder'
import type { GlowPaint, GlowPoint, GlowType } from '../data/glowPowder'
import { isInsideCrystal } from '../data/crystal'
import type { CraftRatios, StoneFrame } from '../data/itemCrafting'
import type { RuneBoard } from '../lib/runeBoard'
import CraftedItemIcon from './CraftedItemIcon'
import StoneGlitter from './StoneGlitter'

const SAMPLE_POINTS: GlowPoint[] = [[48, 72], [70, 125], [86, 62], [104, 100], [125, 53], [145, 130], [158, 85]]
const POWDER_POINT_SPACING = 24

type Props = {
  materialIds: [string, string, string]
  modifierMaterialId: string
  craftRatios?: CraftRatios
  liquidSnapshot: string
  runeBoard?: RuneBoard
  frame: StoneFrame
  crystalSeed?: number
  paint: GlowPaint | null
  capacity: number
  onChange: (paint: GlowPaint | null) => boolean
  onDraggingChange: (dragging: boolean) => void
}

export default function StonePowderPainter({ materialIds, modifierMaterialId, craftRatios, liquidSnapshot, runeBoard, frame, crystalSeed, paint, capacity, onChange, onDraggingChange }: Props) {
  const [selected, setSelected] = useState<GlowType | null>(paint?.type ?? null)
  const [working, setWorking] = useState<GlowPaint | null>(paint)
  const [message, setMessage] = useState('')
  const [brush, setBrush] = useState<{ x: number; y: number } | null>(null)
  const previewRef = useRef<HTMLDivElement>(null)
  const soundRef = useRef<HTMLAudioElement | null>(null)
  const dragRef = useRef<{ id: number; before: GlowPaint | null; points: GlowPoint[]; last: GlowPoint | null; sounded: boolean } | null>(null)
  const paintFrameRef = useRef(0)
  const pendingPaintRef = useRef<GlowPaint | null>(null)
  const powderLimit = Math.min(capacity, MAX_GLOW_POINTS)
  const limit = getGlowPowderPointLimit(powderLimit)
  const remaining = Math.max(0, powderLimit - (working?.points.length ?? 0) * GLOW_POWDER_PERCENT_PER_POINT)
  useEffect(() => () => onDraggingChange(false), [onDraggingChange])
  useEffect(() => {
    const sound = new Audio(`${import.meta.env.BASE_URL}assets/sound/twinkle2.mp3`)
    sound.preload = 'auto'
    soundRef.current = sound
    return () => { sound.pause(); soundRef.current = null }
  }, [])
  const pointAt = (clientX: number, clientY: number): GlowPoint | null => {
    const rect = previewRef.current?.querySelector('.crafted-item-icon')?.getBoundingClientRect()
    if (!rect?.width || !rect.height) return null
    const x = (clientX - rect.left) / rect.width
    const y = (clientY - rect.top) / rect.height
    return (crystalSeed === undefined ? isStoneSurface(x, y, frame) : isInsideCrystal(x, y, crystalSeed))
      ? [Math.round(x * 1000), Math.round(y * 1000)] : null
  }
  const queuePaintPreview = (type: GlowType, points: GlowPoint[]) => {
    pendingPaintRef.current = { type, points: [...points] }
    if (paintFrameRef.current) return
    paintFrameRef.current = window.requestAnimationFrame(() => {
      paintFrameRef.current = 0
      const next = pendingPaintRef.current
      pendingPaintRef.current = null
      if (next) setWorking(next)
    })
  }
  const flushPaintPreview = (next: GlowPaint | null) => {
    if (paintFrameRef.current) window.cancelAnimationFrame(paintFrameRef.current)
    paintFrameRef.current = 0
    pendingPaintRef.current = null
    setWorking(next)
  }
  const updateBrush = (event: PointerEvent<HTMLDivElement>, point: GlowPoint | null) => {
    const rect = previewRef.current?.getBoundingClientRect()
    setBrush(point && rect && selected && limit ? { x: event.clientX - rect.left, y: event.clientY - rect.top } : null)
  }
  const addPoint = (drag: NonNullable<typeof dragRef.current>, point: GlowPoint | null) => {
    if (!selected) return
    if (!point) { drag.last = null; return }
    const previousLength = drag.points.length
    if (!drag.last) {
      if (drag.points.length < limit) drag.points.push(point)
      drag.last = point
    } else {
      const [x, y] = drag.last
      const distance = Math.hypot(point[0] - x, point[1] - y)
      const steps = Math.floor(distance / POWDER_POINT_SPACING)
      for (let i = 1; i <= steps && drag.points.length < limit; i++) {
        const ratio = i / steps
        drag.points.push([Math.round(x + (point[0] - x) * ratio), Math.round(y + (point[1] - y) * ratio)])
      }
      if (steps) drag.last = point
    }
    if (!drag.sounded && drag.points.length > previousLength && soundRef.current) {
      drag.sounded = true
      soundRef.current.currentTime = 0
      void soundRef.current.play().catch((error: unknown) => console.warn('가루 효과음을 재생하지 못했습니다.', error))
    }
    queuePaintPreview(selected, drag.points)
  }
  const start = (event: PointerEvent<HTMLDivElement>) => {
    if (!selected || !limit || !event.isPrimary || event.button !== 0 || dragRef.current) return
    if ((working?.points.length ?? 0) >= limit) {
      setMessage('가루를 모두 사용했어요. 지우면 다시 바를 수 있어요.')
      return
    }
    const point = pointAt(event.clientX, event.clientY)
    updateBrush(event, point)
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const drag = { id: event.pointerId, before: working, points: [...(working?.points ?? [])], last: null, sounded: false }
    dragRef.current = drag
    onDraggingChange(true)
    setMessage('')
    addPoint(drag, point)
  }
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    const point = pointAt(event.clientX, event.clientY)
    updateBrush(event, point)
    if (drag?.id !== event.pointerId) return
    const coalesced = event.nativeEvent.getCoalescedEvents?.() ?? []
    for (const sample of coalesced) addPoint(drag, pointAt(sample.clientX, sample.clientY))
    addPoint(drag, point)
  }
  const end = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag || drag.id !== event.pointerId || !selected) return
    if (event.type === 'pointerup' || event.type === 'lostpointercapture') {
      addPoint(drag, pointAt(event.clientX, event.clientY))
    }
    dragRef.current = null
    onDraggingChange(false)
    if (event.pointerType !== 'mouse' || event.type !== 'pointerup') setBrush(null)
    if (event.type !== 'pointerup' && event.type !== 'lostpointercapture') { flushPaintPreview(drag.before); return }
    if (drag.points.length === (drag.before?.points.length ?? 0)) { flushPaintPreview(drag.before); return }
    const next = { type: selected, points: drag.points }
    if (!onChange(next)) {
      flushPaintPreview(drag.before)
      setMessage('반짝이 가루를 저장하지 못했어요. 다시 시도해 주세요.')
    } else {
      flushPaintPreview(next)
      if (drag.points.length >= limit) setMessage('가루를 모두 사용했어요. 지우면 다시 바를 수 있어요.')
    }
  }
  useEffect(() => () => {
    if (paintFrameRef.current) window.cancelAnimationFrame(paintFrameRef.current)
  }, [])
  const clear = () => {
    if (!onChange(null)) { setMessage('반짝이 가루를 지우지 못했어요. 다시 시도해 주세요.'); return }
    setWorking(null)
    setMessage('')
  }

  return <>
    <p className="stone-powder-help">{limit ? '가루를 고른 뒤 점선 안쪽을 문질러 반짝이를 발라 주세요.' : '획득한 가루가 없어요. 가루 없이 계속할 수 있어요.'}</p>
    <div ref={previewRef} className="frame-picker-preview stone-powder-preview">
      <CraftedItemIcon materialIds={materialIds} modifierMaterialId={modifierMaterialId} craftRatios={craftRatios} liquidSnapshot={liquidSnapshot}
        runeBoard={runeBoard ? { ...runeBoard, ornament: undefined } : undefined} glowType={working?.type} glowPoints={working?.points} animateGlow showPaintGuide frame={frame} crystalSeed={crystalSeed} className="h-full w-full" />
      <div role="application" aria-label="마법석에 반짝이 가루 바르기" className={`stone-powder-surface${brush ? ' is-paintable' : ''}`}
        onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
        onPointerLeave={() => { if (!dragRef.current) setBrush(null) }} />
      {brush && selected && <span aria-hidden="true" className="stone-powder-brush"
        style={{ left: brush.x, top: brush.y, borderColor: GLOW_POWDERS[selected].color }} />}
    </div>
    <div className="stone-powder-choices" aria-label="반짝이 가루">
      {(Object.keys(GLOW_POWDERS) as GlowType[]).map(type => <button key={type} type="button" className="stone-powder-choice"
        disabled={!limit} aria-pressed={selected === type} aria-label={`${GLOW_POWDERS[type].name} 가루`}
        onClick={() => setSelected(type)}>
        <StoneGlitter type={type} points={SAMPLE_POINTS} animated sample />
        {GLOW_POWDERS[type].name}
      </button>)}
    </div>
    <div className="stone-powder-amount">
      <div className="stone-powder-meter-wrap">
        <span>남은 가루 {remaining}% / 획득 {powderLimit}%</span>
        <div className="stone-powder-meter" role="meter" aria-label="남은 가루" aria-valuemin={0} aria-valuemax={100} aria-valuenow={remaining}>
          <span style={{ width: `${remaining}%` }} />
        </div>
      </div>
      <button type="button" className="stone-powder-clear" aria-label="반짝이 지우기" disabled={!working} onClick={clear}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m3 15 9-10a2 2 0 0 1 3-.1l5 4.5a2 2 0 0 1 .1 2.9l-7.5 8.2H7.5L3 17a1.5 1.5 0 0 1 0-2Z" />
          <path d="m8 10 8 7M7.5 20.5H21" />
        </svg>
      </button>
    </div>
    {message && <p className="stone-powder-message" role="alert">{message}</p>}
  </>
}
