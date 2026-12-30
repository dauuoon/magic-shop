import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { CRAFTING_MATERIALS, ITEMS } from '../data/items'
import { isCraftedItem, STONE_FRAMES } from '../data/itemCrafting'
import { GLOW_POWDERS } from '../data/glowPowder'
import { getOrnamentName } from '../data/stoneOrnaments'
import { getStoryUnlocks } from '../data/chapterTwo'
import { getAppraisalBonusLabel } from '../data/trade'
import { INVENTORY_RARITY_UI, SPIRIT_RARITY_TOKENS } from '../data/rarity'
import { formatRuneEffects } from '../lib/runeBoard'
import useAppStore from '../lib/store'
import TopBar from './TopBar'
import GoldAmount from './GoldAmount'
import StoneBagSurface, { BagStoneArt, playBagSound, setStoneTilt } from './StoneBagSurface'
import './InventoryScreen.css'

const PAGE_SIZE = 12

export default function InventoryScreen() {
  const inventory = useAppStore(s => s.inventory)
  const craftedItems = useAppStore(s => s.craftedItems)
  const layout = useAppStore(s => s.stoneBagLayout)
  const bagSelectedItemId = useAppStore(s => s.bagSelectedItemId)
  const stoneAppraisals = useAppStore(s => s.stoneAppraisals)
  const openTrade = useAppStore(s => s.openTrade)
  const acknowledge = useAppStore(s => s.acknowledgeBagNotifications)
  const chapterOne = useAppStore(s => s.chapterOne.phase)
  const chapterTwo = useAppStore(s => s.chapterTwo)
  const chapterThree = useAppStore(s => s.chapterThree)
  const progressionEnabled = useAppStore(s => s.progressionEnabled)
  const day = useAppStore(s => s.gameDay.day)
  const unlocks = getStoryUnlocks(chapterOne, chapterTwo, progressionEnabled, day, chapterThree)
  const stones = useMemo(() => [...ITEMS, ...Object.values(craftedItems)]
    .filter(item => isCraftedItem(item) && Boolean(item.liquidSnapshot) && (inventory[item.id] ?? 0) > 0)
    .filter(isCraftedItem), [craftedItems, inventory])
  const stoneCount = stones.reduce((total, item) => total + inventory[item.id], 0)
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    stones.some(item => item.id === bagSelectedItemId) ? bagSelectedItemId : null)
  const [page, setPage] = useState(() => Math.max(0, Math.floor(stones.findIndex(item => item.id === bagSelectedItemId) / PAGE_SIZE)))
  const [saveError, setSaveError] = useState(false)
  const reducedMotion = useReducedMotion()
  const detailArt = useRef<HTMLDivElement>(null)
  const detailDrag = useRef<{ pointerId: number; x: number; y: number; tiltX: number; tiltY: number } | null>(null)
  const tilt = useRef({ x: 0, y: 0 })
  const pageCount = Math.max(1, Math.ceil(stones.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount - 1)
  const pageItems = stones.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE)
  const selected = stones.find(item => item.id === selectedId)
  const rarity = selected?.rarity ?? 'common'
  const appraisal = selected ? stoneAppraisals[selected.id] : undefined
  const materialNames = selected?.craftedMaterialIds
    .map(id => CRAFTING_MATERIALS.find(material => material.id === id)?.name)
    .filter((name): name is string => Boolean(name)) ?? []

  useEffect(() => { acknowledge() }, [acknowledge])

  const closeDetail = () => {
    if (!selectedId) return
    playBagSound('lower')
    detailDrag.current = null
    tilt.current = { x: 0, y: 0 }
    setSelectedId(null)
  }

  const changeTilt = (x: number, y: number) => {
    tilt.current = { x: Math.max(-8, Math.min(8, x)), y: Math.max(-8, Math.min(8, y)) }
    if (detailArt.current) setStoneTilt(detailArt.current, tilt.current.x, tilt.current.y)
  }

  const tiltStart = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0 || detailDrag.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    playBagSound('detail')
    detailDrag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, tiltX: tilt.current.x, tiltY: tilt.current.y }
  }
  const tiltMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = detailDrag.current
    if (!drag || drag.pointerId !== event.pointerId) return
    changeTilt(drag.tiltX - (event.clientY - drag.y) * .12, drag.tiltY + (event.clientX - drag.x) * .12)
  }
  const tiltEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (detailDrag.current?.pointerId === event.pointerId) detailDrag.current = null
  }
  const tiltKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const directions: Record<string, [number, number]> = { ArrowLeft: [0, -3], ArrowRight: [0, 3], ArrowUp: [-3, 0], ArrowDown: [3, 0] }
    const next = directions[event.key]
    if (!next) return
    event.preventDefault()
    changeTilt(tilt.current.x + next[0], tilt.current.y + next[1])
  }

  return <div className="stone-bag-screen">
    <img className="stone-bag-background" src={`${import.meta.env.BASE_URL}assets/background/back_bag.png`}
      alt="" data-screen-editor-background draggable={false}
      onError={() => console.error('가방 배경 이미지를 불러오지 못했습니다.')} />
    <LayoutGroup>
      <div aria-hidden={Boolean(selected) || undefined} ref={node => { if (node) node.inert = Boolean(selected) }}>
        <TopBar title="마법석 가방" />
        <p className="stone-bag-count">마법석 {stoneCount}개</p>
        {pageItems.length > 0 ? <StoneBagSurface key={pageItems.map(item => item.id).join('|')} items={pageItems}
          layout={layout} counts={inventory} selectedId={selected?.id ?? null} onSelect={setSelectedId} onSaveError={setSaveError} /> :
          <p className="stone-bag-empty">아직 마법석이 없어요.<br />공방에서 첫 마법석을 만들어 보세요.</p>}
        {pageCount > 1 && <nav className="stone-bag-pages" aria-label="마법석 가방 페이지">
          <button type="button" aria-label="이전 페이지" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>‹</button>
          <span>{currentPage + 1} / {pageCount}</span>
          <button type="button" aria-label="다음 페이지" disabled={currentPage === pageCount - 1} onClick={() => setPage(currentPage + 1)}>›</button>
        </nav>}
        {saveError && <p className="stone-bag-error" role="alert">배치를 저장하지 못했어요. 저장 공간을 확인해 주세요.</p>}
      </div>
      <AnimatePresence>
        {selected && <motion.div className="bag-detail" role="dialog" aria-modal="true" aria-labelledby="bag-detail-name"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reducedMotion ? 0 : .2 }}
          onKeyDown={event => { if (event.key === 'Escape') closeDetail() }}>
          <img className="bag-detail-background" src={`${import.meta.env.BASE_URL}assets/background/make2_back.png`} alt="" draggable={false} />
          <div className="bag-detail-background-shade" aria-hidden="true" />
          <TopBar title="마법석 상세" onBack={closeDetail} backAutoFocus />
          <div className="bag-detail-content" onClick={event => { if (event.target === event.currentTarget) closeDetail() }}>
            <div className="bag-detail-layout" onClick={event => { if (event.target === event.currentTarget) closeDetail() }}>
              <div className="bag-detail-top">
                <motion.div layoutId={`bag-stone-${selected.id}`} className="bag-detail-lift"
                  transition={reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 280, damping: 27 }}>
                  <div ref={detailArt} className="bag-detail-art bag-light-controlled" role="img"
                    aria-label={`${selected.name} 확대 보기. 드래그하거나 방향키로 기울이기`} tabIndex={0} data-suppress-tap-sfx="true"
                    onPointerDown={tiltStart} onPointerMove={tiltMove} onPointerUp={tiltEnd} onPointerCancel={tiltEnd}
                    onLostPointerCapture={tiltEnd} onKeyDown={tiltKey}>
                    <BagStoneArt item={selected} />
                  </div>
                </motion.div>
                <p>드래그하여 마법석을 기울여 보세요</p>
              </div>
              <div className="bag-detail-sheet">
                <h1 id="bag-detail-name" className={INVENTORY_RARITY_UI[rarity].titleClass}>{selected.name} ({inventory[selected.id]})</h1>
                <p className="bag-detail-materials">
                  <span style={{ color: SPIRIT_RARITY_TOKENS[rarity].mainColor }}>{SPIRIT_RARITY_TOKENS[rarity].ko}</span>
                  {materialNames.length > 0 && ` · ${materialNames.join(' · ')}`}
                </p>
                {selected.mixTenths !== undefined && selected.targetMixTenths !== undefined && <p className="bag-detail-mix">
                  혼합률 {(selected.mixTenths / 10).toFixed(1)}% · 목표 {(selected.targetMixTenths / 10).toFixed(1)}%
                </p>}
                <div className="bag-detail-tags">
                  {appraisal?.status === 'completed' && <span>감정 완료</span>}
                  {selected.crystalSeed === undefined && <span>{STONE_FRAMES[selected.frame ?? 'classic'].name}</span>}
                  {selected.crystalSeed === undefined && selected.runeBoard && <span>{formatRuneEffects(selected.runeBoard)}</span>}
                  {selected.glowType && <span>{GLOW_POWDERS[selected.glowType].name} 가루</span>}
                  {selected.runeBoard?.ornament && <span>{getOrnamentName(selected.runeBoard.ornament, selected.runeBoard.ornamentStyle === 'light')}</span>}
                </div>
                {appraisal?.status === 'completed' && <p className="bag-detail-appraisal">
                  감정가 <GoldAmount amount={appraisal.finalPrice} />{appraisal.bonusFeature && <> · {getAppraisalBonusLabel(selected, appraisal)} <GoldAmount amount={appraisal.bonusAmount} prefix="+" /></>}
                </p>}
                <div className="bag-detail-actions">
                  <button type="button" disabled={!unlocks.sale} onClick={() => openTrade('sale', 'bag', selected.id)}
                    style={{ backgroundColor: SPIRIT_RARITY_TOKENS[rarity].mainColor, borderColor: SPIRIT_RARITY_TOKENS[rarity].borderColor }}>
                    {appraisal?.status === 'completed' ? '감정 가격표 확인' : '감정하기'}
                  </button>
                  <button type="button" disabled={!unlocks.auction} onClick={() => openTrade('auction', 'bag', selected.id)}>경매 출품</button>
                </div>
              </div>
            </div>
          </div>
        </motion.div>}
      </AnimatePresence>
    </LayoutGroup>
  </div>
}
