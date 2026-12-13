import { useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { CRAFTING_MATERIALS } from '../data/items'
import { moveCraftBoundary } from '../data/itemCrafting'
import type { CraftRatios } from '../data/itemCrafting'

type Props = {
  materialIds: string[]
  ratios: CraftRatios
  onChange: (ratios: CraftRatios) => void
}

const MATERIAL_COLORS: Record<string, string> = {
  flower: 'linear-gradient(#c97c9e,#88445f)',
  ether: 'linear-gradient(#c97c9e,#88445f)',
  leaf: 'linear-gradient(#76a96f,#476c45)',
  soil: 'linear-gradient(#ab805d,#72513d)',
  water: 'linear-gradient(#739bd2,#3d6198)',
  wind: 'linear-gradient(#739bd2,#3d6198)',
  fire: 'linear-gradient(#c9716b,#913f3e)',
  star: 'linear-gradient(#d5ad5c,#957039)',
  light: 'linear-gradient(#d5ad5c,#957039)',
  moon: 'linear-gradient(#9b80c3,#604982)',
  magic: 'linear-gradient(#9b80c3,#604982)',
  gem: 'linear-gradient(#9b80c3,#604982)',
}

export default function CraftRatioSlider({ materialIds, ratios, onChange }: Props) {
  const barRef = useRef<HTMLDivElement>(null)
  const handleRefs = useRef<Array<HTMLButtonElement | null>>([])
  const dragRef = useRef<{ pointerId: number; boundary: 0 | 1; startX: number; startPosition: number; ratios: CraftRatios } | null>(null)
  const [hitSize, setHitSize] = useState(44)
  const displayRatios = materialIds.length === 1 ? [100] : materialIds.length === 2 ? [50, 50] : ratios
  const positions = [ratios[0], ratios[0] + ratios[1]]

  useLayoutEffect(() => {
    const bar = barRef.current
    if (!bar) return
    const measure = () => {
      const scale = bar.getBoundingClientRect().width / bar.offsetWidth
      if (scale > 0) setHitSize(Math.max(44, 44 / scale))
    }
    const observer = new ResizeObserver(measure)
    observer.observe(bar)
    window.addEventListener('resize', measure)
    measure()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (dragRef.current || (event.pointerType === 'mouse' && event.button !== 0)) return
    const rect = barRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0) return
    const position = (event.clientX - rect.left) / rect.width * 100
    const boundary = Math.abs(position - positions[0]) <= Math.abs(position - positions[1]) ? 0 : 1
    dragRef.current = { pointerId: event.pointerId, boundary, startX: event.clientX, startPosition: positions[boundary], ratios }
    event.currentTarget.setPointerCapture(event.pointerId)
    handleRefs.current[boundary]?.focus({ preventScroll: true })
    event.preventDefault()
  }

  const drag = (event: PointerEvent<HTMLDivElement>) => {
    const current = dragRef.current
    const rect = barRef.current?.getBoundingClientRect()
    if (!current || current.pointerId !== event.pointerId || !rect || rect.width <= 0) return
    onChange(moveCraftBoundary(current.ratios, current.boundary, current.startPosition + (event.clientX - current.startX) / rect.width * 100))
  }

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null
  }

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, boundary: 0 | 1) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    onChange(moveCraftBoundary(ratios, boundary, positions[boundary] + (event.key === 'ArrowRight' ? 5 : -5)))
  }

  return (
    <div className="w-full" data-tutorial-target="craft-slots">
      <div className="flex h-[25px] items-center">
        {displayRatios.map((ratio, index) => (
          <div key={materialIds[index]} style={{ width: `${ratio}%` }} className="text-center text-[16px] font-bold leading-none tabular-nums text-[#fff1d2]">
            {ratio}%
          </div>
        ))}
      </div>
      <div ref={barRef} className="relative h-[48px] rounded-xl outline outline-2 outline-[#211a2d]">
        <div className="flex h-full overflow-hidden rounded-xl">
          {materialIds.map((id, index) => {
            const material = CRAFTING_MATERIALS.find((item) => item.id === id)
            return (
              <div key={id} style={{ width: `${displayRatios[index]}%`, background: MATERIAL_COLORS[id] }} className={`flex min-w-0 items-center justify-center ${materialIds.length === 2 && index > 0 ? 'border-l border-white/40' : ''}`}>
                <span className="whitespace-nowrap text-[14px] font-semibold leading-tight text-[#fff1d2]">{material?.name}</span>
              </div>
            )
          })}
        </div>
        {materialIds.length === 3 && <div
          className="absolute inset-0 touch-none"
          onPointerDown={startDrag}
          onPointerMove={drag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onLostPointerCapture={endDrag}
        >
          {([0, 1] as const).map((boundary) => (
            <button
              key={boundary}
              ref={(element) => { handleRefs.current[boundary] = element }}
              type="button"
              role="slider"
              aria-label={`${boundary === 0 ? '첫 번째' : '두 번째'} 배합 경계`}
              aria-valuemin={boundary === 0 ? 20 : ratios[0] + 20}
              aria-valuemax={boundary === 0 ? ratios[0] + ratios[1] - 20 : 80}
              aria-valuenow={positions[boundary]}
              aria-valuetext={`${CRAFTING_MATERIALS.find(item => item.id === materialIds[boundary])?.name} ${ratios[boundary]}%, ${CRAFTING_MATERIALS.find(item => item.id === materialIds[boundary + 1])?.name} ${ratios[boundary + 1]}%`}
              onKeyDown={(event) => onKeyDown(event, boundary)}
              style={{ left: `${positions[boundary]}%`, width: hitSize, height: hitSize }}
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
            >
              <span
                aria-hidden
                className="pointer-events-none absolute left-1/2 top-1/2 h-[54px] w-[16px] -translate-x-1/2 -translate-y-1/2 bg-[#4b351d] drop-shadow-[0_2px_3px_rgba(0,0,0,0.65)]"
                style={{ clipPath: 'polygon(50% 0, 100% 14%, 100% 86%, 50% 100%, 0 86%, 0 14%)' }}
              >
                <span
                  className="absolute inset-[1px] flex items-center justify-center gap-[3px] bg-gradient-to-r from-[#9d7140] via-[#f2d18a] to-[#9b6b34]"
                  style={{ clipPath: 'polygon(50% 0, 100% 14%, 100% 86%, 50% 100%, 0 86%, 0 14%)' }}
                >
                  <span className="h-[24px] w-px bg-[#70502d]/90" />
                  <span className="h-[24px] w-px bg-[#70502d]/90" />
                </span>
              </span>
            </button>
          ))}
        </div>}
      </div>
    </div>
  )
}
