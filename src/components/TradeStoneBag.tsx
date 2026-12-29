import { useEffect, useRef, useState } from 'react'
import type { PointerEvent, RefObject } from 'react'
import { createPortal } from 'react-dom'
import { motion, useReducedMotion } from 'framer-motion'
import type { CraftedItemDef } from '../data/itemCrafting'
import { getStoneDisplayName } from '../data/trade'
import { CHAPTER_ONE_LETTER_IMAGE } from '../data/chapterOne'
import { SPIRIT_RARITY_TOKENS } from '../data/rarity'
import type { SpiritRarity } from '../types/game'
import type { StoneAppraisal } from '../data/trade'
import { playStoneDropSound } from '../lib/stoneDropSound'
import { playMailboxSound } from '../lib/mailboxSound'
import { playSlideSound } from '../lib/slideSound'
import CraftedItemIcon from './CraftedItemIcon'
import './SaleScreen.css'

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`
type Drag = { id: string | null; pointerId: number; startX: number; startY: number; mode: 'pending' | 'swipe' | 'stone'; size: number; x: number; y: number; scale: number }
type Visual = { id: string; x: number; y: number; size: number }
type Flight = Visual & { targetX: number; targetY: number; targetSize: number }
export const CHAPTER_ONE_LETTER_ID = '__chapter-one-letter__'

export function TradeStoneIcon({ item, className, animateGlow = false }: { item: CraftedItemDef; className: string; animateGlow?: boolean }) {
  return <CraftedItemIcon materialIds={item.craftedMaterialIds} modifierMaterialId={item.modifierMaterialId}
    craftRatios={item.craftRatios} liquidSnapshot={item.liquidSnapshot} crystalSeed={item.crystalSeed} frame={item.frame} runeBoard={item.runeBoard} glowType={item.glowType} glowPoints={item.glowPoints} animateGlow={animateGlow} ornamentPosition={item.ornamentPosition} className={className} />
}

export function StonePriceTag({ appraisal, inBag = false, rarity }: {
  appraisal?: StoneAppraisal; inBag?: boolean; rarity?: SpiritRarity
}) {
  const showGrade = !inBag && rarity !== undefined
  return appraisal?.status === 'completed'
    ? <span className={`trade-price-tag ${inBag ? 'is-bag' : ''} ${showGrade ? 'has-grade' : ''}`}>
      {showGrade && <>
        <span className="trade-grade-tag" data-rarity={rarity} role="img" aria-label={`${SPIRIT_RARITY_TOKENS[rarity].ko} 등급 택`}
          style={{ backgroundImage: `url("${asset('assets/particle/grade-tag.png')}")` }}>
          <span className="trade-grade-name" aria-hidden>{SPIRIT_RARITY_TOKENS[rarity].ko}</span>
        </span>
        <svg className="trade-tag-cord" viewBox="0 0 40 52" aria-hidden>
          <path d="M4 28 Q13 13 24 7 M4 28 Q13 39 24 40" />
        </svg>
      </>}
      <span className="trade-tag-price">감정가 <img className="trade-tag-gold" src={asset('assets/particle/money.png')} alt="골드" draggable={false} /> {appraisal.finalPrice.toLocaleString()}</span>
    </span>
    : inBag ? <span className="trade-unappraised">미감정</span> : null
}

export default function TradeStoneBag({ items, selectedId, appraisals, targetRef, onSelect, reservedId, disabled = false, showBackground = true,
  storyLetter = false, onSelectStoryLetter }: {
  items: [string, CraftedItemDef][]
  selectedId: string | null
  appraisals: Record<string, StoneAppraisal>
  targetRef: RefObject<HTMLDivElement>
  onSelect: (id: string) => void
  reservedId?: string
  disabled?: boolean
  showBackground?: boolean
  storyLetter?: boolean
  onSelectStoryLetter?: () => void
}) {
  const [page, setPage] = useState(0)
  const [dragVisual, setDragVisual] = useState<Visual | null>(null)
  const [flight, setFlight] = useState<Flight | null>(null)
  const [swipeOffset, setSwipeOffset] = useState(0)
  const [pageWidth, setPageWidth] = useState(0)
  const viewportRef = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const flying = useRef(false)
  const lastPlacedId = useRef<string | null>(null)
  const reducedMotion = useReducedMotion()
  const entryCount = items.length + Number(storyLetter)
  const pageCount = Math.max(1, Math.ceil(entryCount / 3))
  const currentPage = Math.min(page, pageCount - 1)
  const changePage = (nextPage: number) => {
    const next = Math.max(0, Math.min(pageCount - 1, nextPage))
    if (next === currentPage) return
    setPage(next)
    playSlideSound()
  }

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    const resize = () => setPageWidth(viewport.clientWidth)
    const observer = new ResizeObserver(resize)
    observer.observe(viewport)
    resize()
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const index = selectedId === CHAPTER_ONE_LETTER_ID && storyLetter ? items.length : items.findIndex(([id]) => id === selectedId)
    if (index >= 0) setPage(Math.floor(index / 3))
  }, [selectedId, items, storyLetter])

  useEffect(() => {
    if (!selectedId || (selectedId !== CHAPTER_ONE_LETTER_ID && !items.some(([id]) => id === selectedId))) { lastPlacedId.current = null; return }
    if (lastPlacedId.current === selectedId) return
    lastPlacedId.current = selectedId
    if (selectedId === CHAPTER_ONE_LETTER_ID) playMailboxSound('paper')
    else playStoneDropSound()
  }, [selectedId, items])

  const isOverTarget = (x: number, y: number) => {
    const rect = targetRef.current?.getBoundingClientRect()
    if (!rect) return false
    const padding = rect.width * 0.75
    return x >= rect.left - padding && x <= rect.right + padding && y >= rect.top - padding && y <= rect.bottom + padding
  }
  useEffect(() => {
    const target = targetRef.current
    target?.classList.toggle('is-target', Boolean(dragVisual && isOverTarget(dragVisual.x, dragVisual.y)))
    return () => target?.classList.remove('is-target')
  }, [dragVisual, targetRef])

  const select = (id: string) => {
    if (id === CHAPTER_ONE_LETTER_ID) onSelectStoryLetter?.()
    else onSelect(id)
  }
  const place = (visual: Visual) => {
    if (flying.current || visual.id === selectedId || disabled || visual.id === reservedId) return
    const target = targetRef.current?.getBoundingClientRect()
    if (!target || reducedMotion) { select(visual.id); return }
    flying.current = true
    setFlight({ ...visual, targetX: target.left + target.width / 2, targetY: target.top + target.height / 2, targetSize: target.width })
  }
  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0 || flying.current) return
    if (!(event.target instanceof Element)) return
    const button = event.target.closest<HTMLButtonElement>('[data-stone-id]')
    const id = button?.dataset.stoneId ?? null
    event.currentTarget.setPointerCapture(event.pointerId)
    const icon = button?.querySelector('.sale-bag-icon')?.getBoundingClientRect()
    drag.current = {
      id, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, mode: 'pending',
      size: icon?.width ?? 64, x: icon ? icon.left + icon.width / 2 : event.clientX,
      y: icon ? icon.top + icon.height / 2 : event.clientY,
      scale: event.currentTarget.clientWidth / event.currentTarget.getBoundingClientRect().width,
    }
  }
  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current
    if (!current || current.pointerId !== event.pointerId) return
    const dx = event.clientX - current.startX
    const dy = event.clientY - current.startY
    if (current.mode === 'pending') {
      if (Math.hypot(dx, dy) <= 8) return
      current.mode = Math.abs(dx) > Math.abs(dy) ? 'swipe' : 'stone'
      if (current.mode === 'swipe') event.currentTarget.focus({ preventScroll: true })
    }
    if (current.mode === 'swipe') {
      const atEdge = (currentPage === 0 && dx > 0) || (currentPage === pageCount - 1 && dx < 0)
      setSwipeOffset(dx * current.scale * (atEdge ? .2 : 1))
    } else if (current.id && !disabled && current.id !== reservedId) {
      setDragVisual({ id: current.id, x: event.clientX, y: event.clientY, size: current.size })
    }
  }
  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current
    if (!current || current.pointerId !== event.pointerId) return
    if (event.type === 'pointerup') {
      if (current.mode === 'swipe') {
        const dx = event.clientX - current.startX
        if (Math.abs(dx) >= Math.min(50, event.currentTarget.getBoundingClientRect().width * .16)) {
          changePage(currentPage + (dx < 0 ? 1 : -1))
        }
      } else if (current.id) {
        if (current.mode === 'pending') place({ id: current.id, x: current.x, y: current.y, size: current.size })
        else if (isOverTarget(event.clientX, event.clientY)) place({ id: current.id, x: event.clientX, y: event.clientY, size: current.size })
      }
    }
    drag.current = null
    setDragVisual(null)
    setSwipeOffset(0)
  }
  const visual = flight ?? dragVisual
  const visualItem = visual && items.find(([id]) => id === visual.id)?.[1]
  const visualLetter = visual?.id === CHAPTER_ONE_LETTER_ID && storyLetter

  return <div className="sale-bag-surface">
    {showBackground && <img className="sale-bag-background" src={asset('assets/background/sell_back.png')} alt="" draggable={false} />}
    <section className="sale-bag" aria-label="내 마법석 가방">
      {pageCount > 1 && <button type="button" className="sale-page-arrow is-previous" data-suppress-tap-sfx="true"
        aria-label="이전 마법석" disabled={currentPage === 0} onClick={() => changePage(currentPage - 1)} />}
      <div className="sale-bag-viewport" ref={viewportRef} tabIndex={-1} onPointerDown={startDrag} onPointerMove={moveDrag}
        onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag}>
        <motion.div className="sale-bag-track" initial={false}
          animate={{ x: -currentPage * pageWidth + swipeOffset }}
          transition={{ duration: reducedMotion || drag.current?.mode === 'swipe' ? 0 : .26, ease: 'easeOut' }}>
          {Array.from({ length: pageCount }, (_, index) => <div key={index} className="sale-bag-items"
            role="group" aria-label={`${index + 1}번째 마법석 페이지`} aria-hidden={index !== currentPage}>
            {(Math.abs(index - currentPage) <= 1 ? items.slice(index * 3, index * 3 + 3) : []).map(([id, item]) => <button key={id} type="button"
              aria-pressed={selectedId === id} aria-label={getStoneDisplayName(item)} data-stone-id={id} tabIndex={index === currentPage ? 0 : -1}
              disabled={disabled || id === reservedId} data-suppress-tap-sfx="true" draggable={false}
              className={`sale-bag-item ${dragVisual?.id === id ? 'is-dragging' : ''}`}
              onClick={event => {
                if (event.detail !== 0) return
                const icon = event.currentTarget.querySelector('.sale-bag-icon')?.getBoundingClientRect()
                if (icon) place({ id, x: icon.left + icon.width / 2, y: icon.top + icon.height / 2, size: icon.width })
                else onSelect(id)
              }}>
              <span className="sale-bag-icon"><TradeStoneIcon item={item} className="h-[64px] w-[64px]" /></span>
              {id === reservedId ? <span className="sale-bag-locked">경매 진행 중</span> : <StonePriceTag appraisal={appraisals[id]} inBag />}
            </button>)}
            {storyLetter && Math.floor(items.length / 3) === index && Math.abs(index - currentPage) <= 1
              && <button type="button" data-stone-id={CHAPTER_ONE_LETTER_ID} aria-pressed={selectedId === CHAPTER_ONE_LETTER_ID} aria-label="숲속에서 발견한 편지"
                disabled={disabled} data-suppress-tap-sfx="true" draggable={false} tabIndex={index === currentPage ? 0 : -1}
                className={`sale-bag-item is-story-letter ${dragVisual?.id === CHAPTER_ONE_LETTER_ID ? 'is-dragging' : ''}`}
                onClick={event => {
                  if (event.detail !== 0) return
                  const icon = event.currentTarget.querySelector('.sale-bag-icon')?.getBoundingClientRect()
                  if (icon) place({ id: CHAPTER_ONE_LETTER_ID, x: icon.left + icon.width / 2, y: icon.top + icon.height / 2, size: icon.width })
                  else select(CHAPTER_ONE_LETTER_ID)
                }}>
                <span className="sale-bag-icon"><img src={asset(CHAPTER_ONE_LETTER_IMAGE)} alt="" draggable={false} /></span>
                <span>오래된 편지</span>
              </button>}
          </div>)}
        </motion.div>
      </div>
      {pageCount > 1 && <button type="button" className="sale-page-arrow" data-suppress-tap-sfx="true"
        aria-label="다음 마법석" disabled={currentPage >= pageCount - 1} onClick={() => changePage(currentPage + 1)} />}
      {pageCount > 1 && <span className="sale-page-number" aria-live="polite">{currentPage + 1} / {pageCount}</span>}
      {storyLetter && <span className="sr-only">숲속에서 발견한 편지가 마법석 가방에 들어 있어요.</span>}
      {items.length === 0 && !storyLetter && <p className="trade-bag-empty">가방에 마법석이 없어요.</p>}
    </section>
    {visual && (visualItem || visualLetter) && createPortal(flight
      ? <motion.div className="sale-drag-stone" aria-hidden
        initial={{ left: flight.x, top: flight.y, width: flight.size }}
        animate={{ left: flight.targetX, top: flight.targetY, width: flight.targetSize }}
        transition={{ duration: 0.38, ease: 'easeInOut' }}
        onAnimationComplete={() => { flying.current = false; setFlight(null); select(flight.id) }}>
        {visualItem ? <TradeStoneIcon item={visualItem} className="h-full w-full" />
          : <img className="sale-letter-image" src={asset(CHAPTER_ONE_LETTER_IMAGE)} alt="" draggable={false} />}
      </motion.div>
      : <div className="sale-drag-stone" aria-hidden style={{ left: visual.x, top: visual.y, width: visual.size }}>
        {visualItem ? <TradeStoneIcon item={visualItem} className="h-full w-full" />
          : <img className="sale-letter-image" src={asset(CHAPTER_ONE_LETTER_IMAGE)} alt="" draggable={false} />}
      </div>, document.body)}
  </div>
}
