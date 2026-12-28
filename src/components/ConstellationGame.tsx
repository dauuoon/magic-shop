import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { motion } from 'framer-motion'
import { CONSTELLATION_LENGTH, CONSTELLATION_SIZE, updateConstellationPath } from '../data/constellation'
import { CRAFTING_MATERIALS } from '../data/items'
import { MATERIAL_COLORS } from '../data/materialColors'
import './ConstellationGame.css'

const SPARKLES = [
  { along: .16, offset: -3, radius: 1.6 },
  { along: .3, offset: 4, radius: 1.1 },
  { along: .46, offset: -2, radius: 2 },
  { along: .62, offset: 5, radius: 1.3 },
  { along: .78, offset: -4, radius: 1.5 },
  { along: .9, offset: 2, radius: 1 },
]

type Props = {
  board: string[]
  onComplete: (path: number[]) => boolean
  onDone: () => boolean
  error: string
  legacy?: boolean
  initialConfirmed?: boolean
}

export default function ConstellationGame({ board, onComplete, onDone, error, legacy = false, initialConfirmed = false }: Props) {
  const [path, setPath] = useState<number[]>([])
  const [confirmed, setConfirmed] = useState(initialConfirmed)
  const [needsRetry, setNeedsRetry] = useState(false)
  const pathRef = useRef<number[]>([])
  const pointerRef = useRef<number | null>(null)
  const committedRef = useRef(initialConfirmed)
  const wasInitiallyConfirmed = useRef(initialConfirmed)
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone

  useEffect(() => {
    if (!confirmed) return
    const timer = window.setTimeout(() => {
      if (!onDoneRef.current()) setNeedsRetry(true)
    }, wasInitiallyConfirmed.current ? 0 : 1300)
    return () => window.clearTimeout(timer)
  }, [confirmed])

  const setSelection = (next: number[]) => {
    pathRef.current = next
    setPath(next)
  }
  const cellAt = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = (event.clientX - rect.left) / rect.width
    const y = (event.clientY - rect.top) / rect.height
    if (x < 0 || x >= 1 || y < 0 || y >= 1) return null
    return Math.floor(y * CONSTELLATION_SIZE) * CONSTELLATION_SIZE + Math.floor(x * CONSTELLATION_SIZE)
  }
  const commit = () => {
    if (committedRef.current || pathRef.current.length !== CONSTELLATION_LENGTH) return
    committedRef.current = true
    if (onComplete(pathRef.current)) setConfirmed(true)
    else {
      committedRef.current = false
      setSelection([])
    }
  }
  const point = (index: number) => ({
    x: (index % CONSTELLATION_SIZE + 0.5) * 100,
    y: (Math.floor(index / CONSTELLATION_SIZE) + 0.5) * 100,
  })

  return <div role="dialog" aria-modal="true" aria-labelledby="constellation-title"
    className="absolute inset-0 z-[40] flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm">
    <div className="relative flex aspect-[3/4] w-full max-w-[360px] flex-col justify-center px-7 py-8 text-center">
      <img src={`${import.meta.env.BASE_URL}assets/background/back_link.png`} alt="" aria-hidden="true" draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full scale-[1.08]"
        onError={() => console.error('재료 잇기 배경을 불러오지 못했습니다.')} />
      <div className="relative">
      <h2 id="constellation-title" className="text-lg font-bold text-[#f4dfb4]">재료 잇기</h2>
      <p className="mt-2 text-sm text-white/85">{legacy ? '재료 4개를 이어 모아보세요.' : '같은 재료 4개를 이어 모아보세요.'}</p>
      <p aria-live="polite" className="mt-2 text-sm font-bold tabular-nums text-[#e2efff]">{path.length}/4</p>
      <div className="relative mx-auto mt-3 w-full max-w-[300px] touch-none select-none" style={{ aspectRatio: '1 / 1' }}
        onPointerDown={event => {
          if (committedRef.current || pointerRef.current !== null || event.button !== 0 || !event.isPrimary) return
          const cell = cellAt(event)
          if (cell === null) return
          event.preventDefault()
          pointerRef.current = event.pointerId
          event.currentTarget.setPointerCapture(event.pointerId)
          setSelection([cell])
        }}
        onPointerMove={event => {
          if (pointerRef.current !== event.pointerId || committedRef.current) return
          const cell = cellAt(event)
          if (cell !== null) setSelection(updateConstellationPath(pathRef.current, cell, legacy ? undefined : board))
        }}
        onPointerUp={event => {
          if (pointerRef.current !== event.pointerId) return
          pointerRef.current = null
          if (pathRef.current.length === CONSTELLATION_LENGTH) commit()
          else setSelection([])
        }}
        onPointerCancel={event => {
          if (pointerRef.current !== event.pointerId) return
          pointerRef.current = null
          setSelection([])
        }}>
        <div className="absolute inset-0 grid grid-cols-4 grid-rows-4">
          {board.map((id, index) => {
            const selectedIndex = path.indexOf(index)
            const name = CRAFTING_MATERIALS.find(item => item.id === id)?.name ?? id
            return <button key={index} type="button" disabled={confirmed}
              aria-label={`${name}, ${Math.floor(index / 4) + 1}행 ${index % 4 + 1}열${selectedIndex >= 0 ? `, ${selectedIndex + 1}번째 연결` : ''}`}
              onClick={event => {
                if (event.detail === 0 && !committedRef.current) {
                  const next = updateConstellationPath(pathRef.current, index, legacy ? undefined : board)
                  setSelection(next)
                  if (next.length === CONSTELLATION_LENGTH) commit()
                }
              }}
              style={selectedIndex >= 0 ? { background: MATERIAL_COLORS[id] ?? '#65799e' } : undefined}
              className={`relative m-1 rounded-xl border ${selectedIndex >= 0 ? 'border-transparent' : 'border-white/15 bg-white/5'}`}>
              <motion.img src={`${import.meta.env.BASE_URL}assets/item/it/it_${id}.png`} alt="" draggable={false}
                animate={confirmed && selectedIndex >= 0 ? { y: [0, -9, 0], opacity: [1, 0.7, 1] } : { y: 0 }}
                transition={{ duration: 0.55, delay: Math.max(0, selectedIndex) * 0.14 }}
                className="mx-auto h-[65%] w-[65%] object-contain" />
              {selectedIndex >= 0 && <span className="absolute right-0 top-0 grid h-5 w-5 place-items-center rounded-full bg-[#dceaff] text-[10px] font-bold text-[#202b42]">{selectedIndex + 1}</span>}
            </button>
          })}
        </div>
        <svg aria-hidden="true" viewBox="0 0 400 400" className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
          {path.slice(1).map((cell, index) => {
            const from = point(path[index])
            const to = point(cell)
            const dx = to.x - from.x
            const dy = to.y - from.y
            const length = Math.hypot(dx, dy)
            return <g key={`${path[index]}-${cell}`}>
              <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="#f6db9d" strokeWidth="9" strokeLinecap="round" opacity=".2" />
              <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="#fff4dd" strokeWidth="3.5" strokeLinecap="round" opacity=".95" />
              {SPARKLES.map((sparkle, sparkleIndex) => <circle key={sparkleIndex}
                cx={from.x + dx * sparkle.along - dy / length * sparkle.offset}
                cy={from.y + dy * sparkle.along + dx / length * sparkle.offset}
                r={sparkle.radius} fill={sparkleIndex % 2 ? '#ffe4a3' : '#fff'}
                className="constellation-sparkle" style={{ animationDelay: `${sparkleIndex * -0.22}s` }} />)}
              {confirmed && <motion.line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke="#fff" strokeWidth="5"
                initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0] }} transition={{ duration: 0.45, delay: index * 0.2 }} />}
            </g>
          })}
        </svg>
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-red-200">{error}</p>}
      {confirmed && needsRetry && <button type="button" onClick={() => {
        if (onDone()) setNeedsRetry(false)
      }} className="mt-3 rounded-lg border border-[#e4cda1]/45 bg-[#72523c]/80 px-4 py-2 text-sm text-[#f8e4c3]">다시 시도</button>}
      </div>
    </div>
  </div>
}
