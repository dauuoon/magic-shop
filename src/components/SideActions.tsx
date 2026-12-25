import { motion } from 'framer-motion'
import type { ReactNode } from 'react'
import useAppStore from '../lib/store'
import { useSceneViewportWidth } from '../lib/screenEditor'
import { DUNGEONS } from '../data/dungeons'
import { ITEMS, TRACE_ITEM_BY_STAGE } from '../data/items'
import { REGIONS } from '../data/regions'
import { EXPEDITION_SKIP_TRACE_COST } from '../data/progression'
import { PERSON_IDS, hasUnreadPreferences } from '../data/appraiserRelationships'

type ActionItem = {
  id: 'expedition' | 'order' | 'bag' | 'book'
  label: string
  icon: string
}

const items: ActionItem[] = [
  { id: 'expedition', label: '탐험', icon: 'assets/particle/dun_icon.png' },
  { id: 'order', label: '제작', icon: 'assets/particle/order_icon.png' },
  { id: 'bag', label: '가방', icon: 'assets/particle/inven_icon.png' },
  { id: 'book', label: '도감', icon: 'assets/particle/book_icon.png' },
]

export function SideActionPanel({ compact, children }: { compact: boolean; children: ReactNode }) {
  return <div className={`rounded-2xl bg-[rgba(10,12,30,0.50)] border border-white/10 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_16px_32px_rgba(0,0,0,0.45)] ${compact ? 'px-2 py-2.5' : 'px-2.5 py-3'}`}>
    <div className={`flex flex-col items-center ${compact ? 'gap-2' : 'gap-2.5'}`}>{children}</div>
  </div>
}

export function SideActionButton({ label, icon, badge, compact, onClick, tutorialTarget, suppressTapSfx }: {
  label: string; icon: string; badge: boolean; compact: boolean; onClick: () => void; tutorialTarget?: string; suppressTapSfx?: boolean
}) {
  return <motion.button type="button" whileTap={{ scale: 0.96 }}
    className="group flex flex-col items-center gap-0.5 pointer-events-auto select-none"
    aria-label={label} data-tutorial-target={tutorialTarget} data-suppress-tap-sfx={suppressTapSfx || undefined} onClick={onClick}>
    <span className={`relative rounded-full bg-transparent flex items-center justify-center ${compact ? 'h-[40px] w-[40px]' : 'h-[44px] w-[44px]'}`}>
      <span aria-hidden className="pointer-events-none absolute -inset-1 rounded-full bg-[radial-gradient(closest-side,rgba(8,10,22,0.95),rgba(8,10,22,0)_70%)] blur-[12px]" />
      {badge && <span role="img" aria-label="새 알림"
        className="absolute top-[4px] right-[3px] w-[15px] h-[15px] rounded-full bg-[#DE4E57] flex items-center justify-center shadow-[0_2px_6px_rgba(0,0,0,0.5)] z-10 transform-gpu will-change-transform origin-top animate-[bell7_7s_ease-in-out_infinite]">
        <span aria-hidden="true" className="text-white text-[9.5px] font-extrabold leading-none">!</span>
      </span>}
      <img src={`${import.meta.env.BASE_URL}${icon}`} alt="" aria-hidden
        className={`object-contain drop-shadow-[0_0_14px_rgba(8,10,22,0.6)] ${compact ? 'h-[28.5px] w-[28.5px]' : 'h-[32.5px] w-[32.5px]'}`} draggable={false} />
    </span>
    <span className={`whitespace-nowrap text-[#ac8a7a] font-semibold leading-none drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)] ${compact ? 'text-[12.5px]' : 'text-[13.5px]'}`}>{label}</span>
  </motion.button>
}

export default function SideActions({ children }: { children: ReactNode }) {
  const isCompactViewport = useSceneViewportWidth() <= 360
  const visitCount = useAppStore(s => s.gameDay.day)
  const visitDayError = useAppStore(s => s.gameDayError)
  const countText = visitDayError || !visitCount ? '—' : String(visitCount)
  const setScreen = useAppStore(s => s.setScreen)
  const relationships = useAppStore(s => s.appraiserRelationships)
  const inventory = useAppStore(s => s.inventory)
  const craftedItems = useAppStore(s => s.craftedItems)
  const seenOwnedItemTypeCount = useAppStore(s => s.seenOwnedItemTypeCount)
  const seenOwnedItemIds = useAppStore(s => s.seenOwnedItemIds)
  const level = useAppStore(s => s.level)
  const seenUnlockedStageCount = useAppStore(s => s.seenUnlockedStageCount)

  const allItems = [...ITEMS, ...Object.values(craftedItems)]
  const ownedItemTypeCount = allItems.reduce((count, item) => count + ((inventory[item.id] ?? 0) > 0 ? 1 : 0), 0)
  const ownedItemIds = allItems.filter((item) => (inventory[item.id] ?? 0) > 0).map((item) => item.id)
  const seenOwnedItemIdSet = new Set(seenOwnedItemIds)
  const hasNewOwnedItemType = ownedItemIds.some((id) => !seenOwnedItemIdSet.has(id))
  const unlockedStageCount = DUNGEONS.reduce((count, dungeon) => count + (level >= dungeon.unlockLv ? 1 : 0), 0)
  const hasSkipReadyStage = ([1, 2, 3, 4, 5] as const).some((stage) => {
    const region = REGIONS[stage - 1]
    if (!region) return false
    if (level < region.unlockLevel) return false
    const traceItemId = TRACE_ITEM_BY_STAGE[stage]
    return (inventory[traceItemId] ?? 0) >= EXPEDITION_SKIP_TRACE_COST
  })

  const badges: Record<string, boolean> = {
    order: true,
    book: PERSON_IDS.some(id => hasUnreadPreferences(relationships[id])),
    bag: hasNewOwnedItemType || ownedItemTypeCount > seenOwnedItemTypeCount,
    expedition: unlockedStageCount > seenUnlockedStageCount || hasSkipReadyStage,
  }

  return (
    <div className="absolute z-10 pointer-events-none flex items-end justify-between" style={{ left: isCompactViewport ? 10 : 13, right: isCompactViewport ? 10 : 13, top: isCompactViewport ? 100 : 109 }}>
      <div className="flex flex-col items-center gap-2">
        <div role={visitDayError ? 'alert' : 'status'} aria-label={visitDayError ? '게임 일차를 저장하지 못했어요.' : `${countText}일차`}
          className={`flex flex-col items-center justify-center rounded-2xl bg-[rgba(10,12,30,0.50)] border border-white/10 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_16px_32px_rgba(0,0,0,0.45)] text-[#e7cda7] leading-none ${isCompactViewport ? 'w-[58px] h-[58px]' : 'w-[66px] h-[66px]'}`}>
          <span aria-hidden="true" className="font-bold tabular-nums whitespace-nowrap" style={{ fontSize: `${Math.min(20, 76 / Math.max(3, countText.length))}px` }}>{countText}</span>
          <span aria-hidden="true" className="mt-1 text-[11px]">{visitDayError ? '저장 실패' : '일차'}</span>
        </div>
        <SideActionPanel compact={isCompactViewport}>
          {items.map((it) => (
            <SideActionButton key={it.id} label={it.label} icon={it.icon} badge={badges[it.id]}
              compact={isCompactViewport} tutorialTarget={it.id === 'book' ? 'codex' : undefined}
              onClick={() => setScreen(it.id === 'order' ? 'craft' : it.id)}
            />
          ))}
        </SideActionPanel>
      </div>
      {children}
    </div>
  )
}
