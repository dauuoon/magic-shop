import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import TopBar from './TopBar'
import ParticlesCanvas from './ParticlesCanvas'
import { ITEMS } from '../data/items'
import useAppStore from '../lib/store'
import { getStoryUnlocks } from '../data/chapterTwo'
import { getRarityByItemId, INVENTORY_RARITY_UI, SPIRIT_RARITY_TOKENS } from '../data/rarity'
import type { SpiritRarity } from '../types/game'
import { TRACE_ITEM_BY_STAGE } from '../data/items'
import { isCraftedItem, STONE_FRAMES } from '../data/itemCrafting'
import { GLOW_POWDERS } from '../data/glowPowder'
import { getOrnamentName } from '../data/stoneOrnaments'
import { getAppraisalBonusLabel } from '../data/trade'
import CraftedItemIcon from './CraftedItemIcon'
import GoldAmount from './GoldAmount'
import { REGIONS } from '../data/regions'
import { formatRuneEffects } from '../lib/runeBoard'
import { EXPEDITION_SKIP_TRACE_COST } from '../data/progression'

const INVENTORY_ICON_SCALE_BY_FILE: Record<string, number> = {
  'it_flower.png': 0.95,
  'it_leaf.png': 1.16,
  'it_soil.png': 0.86,
  'it_water.png': 1.31,
  'it_fire.png': 0.91,
  'it_wind.png': 1.14,
  'it_star.png': 1.18,
  'it_moon.png': 1.02,
  'it_light.png': 1.09,
  'it_magic.png': 0.94,
  'it_ether.png': 1.08,
  'it_gem.png': 1.03,
  'it_forestmap.png': 0.67,
  'it_windmap.png': 0.63,
  'it_lakemap.png': 0.65,
  'it_ruinsmap.png': 0.66,
  'it_finalmap.png': 0.62,
}

const ITEM_DESCRIPTION_BY_ID: Record<string, string> = {
  forest_trace: '숲 지역을 탐험하며 남긴 흔적입니다.',
  wind_trace: '바람 지역의 정령 기운이 담긴 흔적입니다.',
  lake_trace: '설원 지역에서 발견되는 차가운 기억의 흔적입니다.',
  ruins_trace: '화염 지역의 잔재가 굳어진 흔적입니다.',
  final_trace: '어둠 지역의 깊은 기운을 머금은 흔적입니다.',
}

export default function InventoryScreen() {
  const a = (p: string) => `${import.meta.env.BASE_URL}${p.replace(/^[\/]?/, '')}`
  const inventory = useAppStore(s => s.inventory)
  const craftedItems = useAppStore(s => s.craftedItems)
  const chapterOne = useAppStore(s => s.chapterOne.phase)
  const chapterTwo = useAppStore(s => s.chapterTwo)
  const chapterThree = useAppStore(s => s.chapterThree)
  const progressionEnabled = useAppStore(s => s.progressionEnabled)
  const unlocks = getStoryUnlocks(chapterOne, chapterTwo, progressionEnabled, useAppStore(s => s.gameDay.day), chapterThree)
  const openTrade = useAppStore(s => s.openTrade)
  const bagSelectedItemId = useAppStore(s => s.bagSelectedItemId)
  const auctionTickets = useAppStore(s => s.auction.tickets)
  const stoneAppraisals = useAppStore(s => s.stoneAppraisals)
  const setScreen = useAppStore(s => s.setScreen)
  const seenOwnedItemIds = useAppStore(s => s.seenOwnedItemIds)
  const acknowledgeBagNotifications = useAppStore(s => s.acknowledgeBagNotifications)
  const filters = ['마법석', '재료', '기타'] as const
  const [tab, setTab] = useState<(typeof filters)[number]>('마법석')
  const [selectedItemId, setSelectedItemId] = useState<string | null>(bagSelectedItemId)
  const [entrySeenOwnedItemIds] = useState<string[]>(() => seenOwnedItemIds)
  const detailSheetRef = useRef<HTMLDivElement | null>(null)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const allItems = useMemo(() => [...ITEMS, ...Object.values(craftedItems)], [craftedItems])
  const getCategory = (id: string): '재료' | '기타' => allItems.find((it) => it.id === id)?.category ?? '재료'
  const getRarity = (id: string): SpiritRarity => craftedItems[id]?.rarity ?? getRarityByItemId(id, getCategory(id))
  const getDescription = (id: string): string => {
    const fixed = ITEM_DESCRIPTION_BY_ID[id]
    if (fixed) {
      if (id.endsWith('_trace')) {
        return `${fixed}\n10개가 모이면 숨겨진 흔적이 이어집니다.`
      }
      return fixed
    }
    return getCategory(id) === '재료'
      ? '정령 제작에 사용하는 기본 재료입니다.'
      : craftedItems[id]
        ? craftedItems[id].liquidSnapshot
          ? '공방에서 저어 만든 무늬가 담긴 마법석입니다.'
          : '공방에서 재료를 배합해 만든 아이템입니다.'
        : '탐험을 통해 얻을 수 있는 특별한 아이템입니다.'
  }

  useEffect(() => {
    acknowledgeBagNotifications()
  }, [acknowledgeBagNotifications])

  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0
  }, [tab])

  useEffect(() => {
    if (!selectedItemId) return

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (!target) return
      if (detailSheetRef.current?.contains(target)) return
      setSelectedItemId(null)
    }

    window.addEventListener('pointerdown', handlePointerDown, true)
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true)
    }
  }, [selectedItemId])

  const selectedItem = useMemo(
    () => allItems.find((it) => it.id === selectedItemId) ?? null,
    [allItems, selectedItemId],
  )
  const selectedCount = selectedItem ? (inventory[selectedItem.id] ?? 0) : 0
  const selectedCategory = selectedItem ? getCategory(selectedItem.id) : null
  const selectedRarity = selectedItem ? getRarity(selectedItem.id) : null
  const selectedDescription = selectedItem ? getDescription(selectedItem.id) : null
  const selectedHighDropRegions = useMemo(() => {
    if (!selectedItem) return [] as Array<{ stage: 1 | 2 | 3 | 4 | 5; name: string; weight: number }>

    const topByDropTable = REGIONS
      .map((region, index) => {
        const matchedEntry = region.dropTable.find((entry) => entry.itemId === selectedItem.id)
        if (!matchedEntry) return null
        return {
          stage: (index + 1) as 1 | 2 | 3 | 4 | 5,
          name: region.name,
          weight: matchedEntry.weight,
        }
      })
      .filter((entry): entry is { stage: 1 | 2 | 3 | 4 | 5; name: string; weight: number } => Boolean(entry))
      .sort((left, right) => right.weight - left.weight || left.stage - right.stage)

    if (topByDropTable.length > 0) {
      return topByDropTable.slice(0, 2)
    }

    const traceStageById: Record<string, 1 | 2 | 3 | 4 | 5> = {
      [TRACE_ITEM_BY_STAGE[1]]: 1,
      [TRACE_ITEM_BY_STAGE[2]]: 2,
      [TRACE_ITEM_BY_STAGE[3]]: 3,
      [TRACE_ITEM_BY_STAGE[4]]: 4,
      [TRACE_ITEM_BY_STAGE[5]]: 5,
    }
    const traceStage = traceStageById[selectedItem.id]
    if (!traceStage) return []
    const traceRegion = REGIONS[traceStage - 1]
    if (!traceRegion) return []
    return [{ stage: traceStage, name: traceRegion.name, weight: 0 }]
  }, [selectedItem])
  const traceStageByItemId = useMemo(() => {
    return {
      [TRACE_ITEM_BY_STAGE[1]]: 1,
      [TRACE_ITEM_BY_STAGE[2]]: 2,
      [TRACE_ITEM_BY_STAGE[3]]: 3,
      [TRACE_ITEM_BY_STAGE[4]]: 4,
      [TRACE_ITEM_BY_STAGE[5]]: 5,
    } as const
  }, [])
  const selectedTraceStage = selectedItem ? traceStageByItemId[selectedItem.id as keyof typeof traceStageByItemId] ?? null : null
  const moveToExpeditionFromHint = () => {
    setSelectedItemId(null)
    setScreen('expedition')
  }

  const visibleItems = useMemo(() => {
    const owned = allItems.filter((it) => (inventory[it.id] ?? 0) > 0)
    return owned.filter((it) => (
      tab === '마법석'
        ? isCraftedItem(it) && Boolean(it.liquidSnapshot)
        : tab === '기타'
          ? it.category === '기타' && !(isCraftedItem(it) && it.liquidSnapshot)
          : it.category === '재료'
    ))
  }, [tab, inventory, allItems])
  
  // owned counts per category (types owned with count > 0)
  const ownedCounts = useMemo(() => {
    let mat = 0, stone = 0, etc = 0
    for (const it of allItems) {
      const cnt = inventory[it.id] ?? 0
      if (cnt > 0) {
        if (isCraftedItem(it) && it.liquidSnapshot) stone++
        else if (it.category === '재료') mat++
        else etc++
      }
    }
    return { '마법석': stone, '재료': mat, '기타': etc } as const
  }, [inventory, allItems])

  const ownedItemIds = useMemo(() => {
    return allItems.filter((it) => (inventory[it.id] ?? 0) > 0).map((it) => it.id)
  }, [inventory, allItems])

  const newlyOwnedItemIds = useMemo(() => {
    const seenOwnedItemIdSet = new Set(entrySeenOwnedItemIds)
    return new Set(ownedItemIds.filter((id) => !seenOwnedItemIdSet.has(id)))
  }, [ownedItemIds, entrySeenOwnedItemIds])

  return (
    <div className="relative w-full h-full bg-black">
      {/* background (match Book) */}
      <img
        src={a('assets/background/book.png')}
        alt="Inventory background"
        data-screen-editor-background
        className="absolute inset-0 w-full h-full object-cover"
        onError={(e) => {
          (e.currentTarget as HTMLImageElement).src = a('assets/background/main_back_em.png')
        }}
      />

      {/* particles */}
      <div className="absolute inset-0 z-[3] opacity-55 pointer-events-none">
        <ParticlesCanvas density={0.00006} baseAlpha={0.18} swingAlpha={0.65} sizeScale={1.2} />
      </div>

      <div className="absolute inset-0 z-[6] flex flex-col pointer-events-none">
        <div className="relative min-h-[220px] shrink-0">
          <div className="absolute inset-x-0 top-0 h-[220px] bg-gradient-to-b from-[rgba(10,12,30,0.98)] via-[rgba(10,12,30,0.92)] to-[rgba(10,12,30,0)]" />
          <img
            src={a('assets/background/book_top.png')}
            alt=""
            className="block w-full h-auto object-cover"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none'
            }}
          />
        </div>
      <div ref={scrollRef} className="pointer-events-auto min-h-0 flex-1 pt-3 pb-6 px-5 overflow-y-auto book-scroll">
        <motion.div layout className="grid grid-cols-3 gap-x-4 gap-y-4">
          <AnimatePresence initial={false} mode="popLayout">
            {visibleItems.map((it) => {
              const count = inventory[it.id] ?? 0
              const iconSrc = a(it.icon ?? `assets/item/it/it_${it.id}.png`)
              const iconFileName = iconSrc.split('/').pop() ?? ''
              const iconScale = INVENTORY_ICON_SCALE_BY_FILE[iconFileName] ?? 1
              const rarity = getRarity(it.id)
              return (
                <motion.button
                  key={it.id}
                  layout
                  type="button"
                  onClick={() => setSelectedItemId(it.id)}
                  initial={{ opacity: 0, y: 10, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.97 }}
                  transition={{ duration: 0.22, ease: 'easeOut' }}
                  className="select-none w-full bg-transparent border-0 p-0 text-left"
                >
                  <div
                    className="relative mx-auto w-full max-w-[100px] overflow-visible bg-center bg-cover bg-no-repeat flex items-center justify-center"
                    style={{ aspectRatio: '1 / 1', backgroundImage: `url(${a(INVENTORY_RARITY_UI[rarity].bgImage)})` }}
                  >
                    {newlyOwnedItemIds.has(it.id) && (
                      <span
                        aria-hidden
                        className="absolute top-[-2px] right-[-2px] z-[3] inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#DE4E57] px-[5px] text-[10px] font-extrabold leading-none text-white shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
                      >
                        N
                      </span>
                    )}
                    {isCraftedItem(it) ? (
                      <CraftedItemIcon
                        materialIds={it.craftedMaterialIds}
                        modifierMaterialId={it.modifierMaterialId}
                        craftRatios={it.craftRatios}
                        liquidSnapshot={it.liquidSnapshot}
                        crystalSeed={it.crystalSeed}
                        frame={it.frame}
                        ornamentPosition={it.ornamentPosition}
                        runeBoard={it.runeBoard}
                        glowType={it.glowType}
                        glowPoints={it.glowPoints}
                        animateReveal
                        className={`pointer-events-none ${it.liquidSnapshot ? 'h-[68%] w-[68%]' : 'h-[81%] w-[81%]'} select-none`}
                      />
                    ) : (
                      <img
                        src={iconSrc}
                        alt={it.name}
                        className="h-[72%] w-[72%] object-contain pointer-events-none select-none"
                        style={{ transform: `scale(${iconScale})` }}
                        draggable={false}
                        onError={(e) => {
                          const el = e.currentTarget as HTMLImageElement
                          el.style.display = 'none'
                        }}
                      />
                    )}
                    <span className="absolute left-1/2 -bottom-[2px] -translate-x-1/2 min-w-[38px] px-2.5 h-[20px] rounded-full border border-[#b7afe1]/25 bg-[rgba(10,12,30,0.82)] text-[12px] font-semibold text-[#ebc8ab] leading-[18px] text-center pointer-events-none select-none tabular-nums">
                      {count}
                    </span>
                  </div>
                  <div className="mt-[8px] min-h-[36px] text-center flex items-start justify-center px-[2px]">
                    <span className="block text-[14px] font-semibold text-[#ebc8ab] drop-shadow-[0_2px_5px_rgba(0,0,0,0.7)] leading-[1.25] break-words [word-break:keep-all] overflow-hidden text-ellipsis [display:-webkit-box] [-webkit-line-clamp:3] [-webkit-box-orient:vertical]"
                      style={isCraftedItem(it) ? { color: SPIRIT_RARITY_TOKENS[rarity].mainColor } : undefined}>
                      {it.name}
                    </span>
                  </div>
                </motion.button>
              )
            })}
          </AnimatePresence>
          {visibleItems.length === 0 && (
            <div className="col-span-3 py-10 text-center text-white/60 text-[13px]">표시할 아이템이 없습니다.</div>
          )}
        </motion.div>
      </div>
      </div>

      <TopBar />

      <div className="absolute left-5 right-5 top-[70px] z-[20]">
        <div className="mb-2">
          <h2 className="text-[#b78960] text-[26px] font-medium drop-shadow-[0_2px_10px_rgba(0,0,0,0.5)]">가방</h2>
        </div>
        <div className="mt-[20px] mb-1 flex w-[84%] min-w-max items-center gap-1">
          {filters.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              aria-pressed={tab === t}
              className={
                `min-w-max flex-1 whitespace-nowrap px-1 py-2 rounded-full text-[12px] transition-colors border ` +
                (tab === t
                  ? 'text-white bg-[linear-gradient(180deg,#6F49C6_0%,#8C66E8_100%)] border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_6px_18px_rgba(78,41,141,0.45)]'
                  : 'text-[#E3BD87]/80 bg-white/[0.04] border-[#6A59A8]/30 hover:bg-white/[0.08]')
              }
            >
              {t}{'('}{ownedCounts[t]}{')'}
            </button>
          ))}
        </div>
      </div>

      <AnimatePresence>
        {selectedItem && selectedCategory && selectedRarity && selectedDescription && (
          <motion.div
            className="pointer-events-none absolute inset-0 z-[40]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              ref={detailSheetRef}
              initial={{ y: 220, opacity: 0.96 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 220, opacity: 0.96 }}
              transition={{ duration: 0.24, ease: 'easeOut' }}
              className={`pointer-events-auto absolute left-0 right-0 bottom-0 ${isCraftedItem(selectedItem) && selectedItem.liquidSnapshot ? 'max-h-[55%] overflow-y-auto' : 'h-[176px]'} rounded-t-[18px] border-t border-white/15 bg-[linear-gradient(180deg,rgb(26_22_42_/_100%)_0%,rgb(9_11_26_/_100%)_100%)] shadow-[0_-14px_36px_rgba(0,0,0,0.45)] px-4 py-4`}
            >
              <button
                type="button"
                onClick={() => setSelectedItemId(null)}
                className="absolute right-4 top-3 w-7 h-7 rounded-full border border-white/20 text-white/80 text-[12px] hover:bg-white/10"
                aria-label="닫기"
              >
                X
              </button>

              <div className="flex items-start gap-3 pr-9">
                {isCraftedItem(selectedItem) ? (
                  <CraftedItemIcon
                    materialIds={selectedItem.craftedMaterialIds}
                    modifierMaterialId={selectedItem.modifierMaterialId}
                    craftRatios={selectedItem.craftRatios}
                    liquidSnapshot={selectedItem.liquidSnapshot}
                    crystalSeed={selectedItem.crystalSeed}
                    frame={selectedItem.frame}
                    ornamentPosition={selectedItem.ornamentPosition}
                    runeBoard={selectedItem.runeBoard}
                    glowType={selectedItem.glowType}
                    glowPoints={selectedItem.glowPoints}
                    animateGlow
                    animateReveal
                    className={`${selectedItem.liquidSnapshot ? 'h-[52px] w-[52px]' : 'h-[64px] w-[64px]'} shrink-0`}
                  />
                ) : (
                  <img
                    src={a(selectedItem.icon ?? `assets/item/it/it_${selectedItem.id}.png`)}
                    alt={selectedItem.name}
                    className="w-[64px] h-[64px] object-contain"
                    draggable={false}
                  />
                )}
                <div className="min-w-0">
                  <div className={`text-[17px] font-semibold leading-tight [word-break:keep-all] ${INVENTORY_RARITY_UI[selectedRarity].titleClass}`}>
                    {selectedItem.name} ({selectedCount})
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px]">
                    {!(isCraftedItem(selectedItem) && selectedItem.liquidSnapshot) && <span className="px-2 py-0.5 rounded-full border border-white/20 bg-white/10 text-white/80">
                      {selectedCategory}
                    </span>}
                    <span className={`px-2 py-0.5 rounded-full border ${INVENTORY_RARITY_UI[selectedRarity].badgeClass}`}>
                      {SPIRIT_RARITY_TOKENS[selectedRarity].ko}
                    </span>
                    {isCraftedItem(selectedItem) && selectedItem.liquidSnapshot && <>
                      {selectedItem.crystalSeed === undefined && <span className="px-2 py-0.5 rounded-full border border-white/20 bg-white/10 text-white/80">{STONE_FRAMES[selectedItem.frame ?? 'classic'].name}</span>}
                      {selectedItem.crystalSeed === undefined && selectedItem.runeBoard && <span className="px-2 py-0.5 rounded-full border border-white/20 bg-white/10 text-white/80">{formatRuneEffects(selectedItem.runeBoard)}</span>}
                      {selectedItem.glowType && <span className="px-2 py-0.5 rounded-full border border-white/20 bg-white/10 text-white/80">{GLOW_POWDERS[selectedItem.glowType].name} 가루</span>}
                      {selectedItem.runeBoard?.ornament && <span className="px-2 py-0.5 rounded-full border border-white/20 bg-white/10 text-white/80">{getOrnamentName(selectedItem.runeBoard.ornament, selectedItem.runeBoard.ornamentStyle === 'light')}</span>}
                    </>}
                  </div>
                  <p className="mt-3 whitespace-pre-line text-[13px] leading-relaxed text-white/80">
                    {selectedDescription}
                  </p>
                  {isCraftedItem(selectedItem) && !selectedItem.liquidSnapshot && selectedItem.runeBoard && <p className="mt-2 text-[12px] text-[#f4d395]">세공 효과 · {formatRuneEffects(selectedItem.runeBoard)}</p>}
                  {isCraftedItem(selectedItem) && selectedItem.liquidSnapshot && (() => {
                    const appraisal = stoneAppraisals[selectedItem.id]
                    return appraisal?.status === 'completed' && <p className="mt-2 text-[12px] text-[#f4d395]">
                      감정가 <GoldAmount amount={appraisal.finalPrice} />{appraisal.bonusFeature && <> · {getAppraisalBonusLabel(selectedItem, appraisal)} <GoldAmount amount={appraisal.bonusAmount} prefix="+" /></>}
                    </p>
                  })()}
                  {isCraftedItem(selectedItem) && selectedItem.liquidSnapshot && selectedCount > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-[12px]">
                      <button type="button" disabled={!unlocks.sale} className="rounded-full border border-[#d6b88f]/45 bg-[rgba(104,78,44,0.56)] px-3 py-2 font-semibold text-[#f8e4c3] disabled:opacity-40" onClick={() => openTrade('sale', 'bag', selectedItem.id)}>{stoneAppraisals[selectedItem.id]?.status === 'completed' ? '감정 가격표 확인' : '감정하기'}</button>
                      <button type="button" disabled={!unlocks.auction} className="rounded-full border border-[#d6b88f]/45 bg-[rgba(104,78,44,0.56)] px-3 py-2 font-semibold text-[#f8e4c3] disabled:opacity-40" onClick={() => openTrade('auction', 'bag', selectedItem.id)}>경매 출품</button>
                      <span>경매권 {auctionTickets}장</span>
                    </div>
                  )}
                  {selectedHighDropRegions.length > 0 && (
                    <div className="mt-2 text-[12px] leading-relaxed text-white/72">
                      {selectedHighDropRegions.map((region, index) => (
                        <span key={`${selectedItem.id}-drop-region-${region.stage}`}>
                          <button
                            type="button"
                            onClick={moveToExpeditionFromHint}
                            className="underline underline-offset-2 text-[#d5b486] hover:text-[#efd2a7]"
                          >
                            {region.name}
                          </button>
                          {index < selectedHighDropRegions.length - 1 ? ', ' : ''}
                        </span>
                      ))}
                      <span className="text-white">에서 높은 확률로 볼 수 있다.</span>
                    </div>
                  )}
                  {selectedTraceStage && <p className="mt-2 text-[12px] text-[#f2d8ab]">
                    해당 지역 탐험 스킵 {Math.floor(selectedCount / EXPEDITION_SKIP_TRACE_COST)}회 · {selectedCount % EXPEDITION_SKIP_TRACE_COST}/{EXPEDITION_SKIP_TRACE_COST}개
                  </p>}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
