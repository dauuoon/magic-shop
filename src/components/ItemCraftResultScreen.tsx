import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import useAppStore from '../lib/store'
import { CRAFTING_MATERIALS, ITEMS } from '../data/items'
import { isCraftedItem } from '../data/itemCrafting'
import { SPIRIT_RARITY_TOKENS } from '../data/rarity'
import { formatDiscoveredMagicStoneTarget, getMagicStoneHintMask } from '../data/magicStoneBalance'
import CraftedItemIcon from './CraftedItemIcon'
import TopBar from './TopBar'

export default function ItemCraftResultScreen() {
  const craftResult = useAppStore((state) => state.craftResult)
  const craftedItems = useAppStore((state) => state.craftedItems)
  const magicStoneHints = useAppStore((state) => state.magicStoneHints)
  const clearCraftResult = useAppStore((state) => state.clearCraftResult)
  const setScreen = useAppStore((state) => state.setScreen)
  const [isRevealed, setIsRevealed] = useState(false)
  const item = [...ITEMS, ...Object.values(craftedItems)].find((entry) => entry.id === craftResult?.craftedItemId)
  const materialNames = craftResult?.materialIds
    .map((id) => CRAFTING_MATERIALS.find((material) => material.id === id)?.name)
    .filter((name): name is string => Boolean(name))
  const a = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`

  useEffect(() => {
    const audio = new Audio(`${import.meta.env.BASE_URL}assets/sound/shine_0.mp3`)
    audio.preload = 'auto'
    const timer = window.setTimeout(() => {
      setIsRevealed(true)
      void audio.play().catch((error: unknown) => console.warn('마법석 완성 효과음을 재생하지 못했습니다.', error))
    }, 2000)
    return () => {
      window.clearTimeout(timer)
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    }
  }, [])

  const navigate = (screen: 'craft' | 'bag') => {
    clearCraftResult()
    setScreen(screen)
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-black">
      <img
        src={a('assets/background/make_back.png')}
        alt="아이템 제작 결과 배경"
        data-screen-editor-background
        className="absolute inset-0 h-full w-full object-cover"
        draggable={false}
      />
      <div className="absolute inset-0 bg-black/45" />
      <TopBar title={isRevealed ? '제작 완료' : '제작 중'} onBack={() => navigate('craft')} />

      <main className="absolute inset-0 z-[6] flex flex-col items-center justify-center px-6 pt-16 text-center">
        {!isRevealed && (
          <div role="status" className="flex flex-col items-center gap-4 text-[#f5dfb6]">
            <div aria-hidden className="h-10 w-10 animate-spin rounded-full border-2 border-[#f2d18a]/25 border-t-[#f2d18a]" />
            <p className="text-[16px] font-semibold">마법석을 완성하고 있어요...</p>
          </div>
        )}
        {isRevealed && (item ? (
          <>
            <motion.div
              initial={{ opacity: 0, scale: 0.72, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 220, damping: 18 }}
              className="flex h-[196px] w-[196px] items-center justify-center rounded-full border border-[#f2d18a]/30 bg-[radial-gradient(circle,rgba(242,209,138,0.22),rgba(10,12,30,0.45)_68%)] shadow-[0_0_48px_rgba(242,209,138,0.18)]"
            >
              {isCraftedItem(item) ? (
                <CraftedItemIcon
                  materialIds={item.craftedMaterialIds}
                  modifierMaterialId={item.modifierMaterialId}
                  liquidSnapshot={item.liquidSnapshot}
                  className="h-[144px] w-[144px]"
                />
              ) : (
                <img src={a(item.icon ?? 'assets/item/it/it_star.png')} alt={item.name} className="h-[132px] w-[132px] object-contain" draggable={false} />
              )}
            </motion.div>
            <h1 className="mt-7 text-[28px] font-bold tracking-wide text-[#f5dfb6]">{item.name}</h1>
            {isCraftedItem(item) && item.rarity && item.mixTenths !== undefined && item.targetMixTenths !== undefined && (
              <p className="mt-2 text-[14px]" style={{ color: SPIRIT_RARITY_TOKENS[item.rarity].mainColor }}>
                {SPIRIT_RARITY_TOKENS[item.rarity].ko} · 혼합률 {(item.mixTenths / 10).toFixed(1)}% · 목표 {formatDiscoveredMagicStoneTarget(item.targetMixTenths, magicStoneHints[item.modifierMaterialId]?.targetTenths === item.targetMixTenths ? magicStoneHints[item.modifierMaterialId].mask : getMagicStoneHintMask(item.mixTenths, item.targetMixTenths))}
              </p>
            )}
            <p className="mt-2 text-[12px] text-white/55">{materialNames?.join(' · ')}</p>
          </>
        ) : (
          <>
            <h1 className="text-[20px] font-semibold text-[#f1e4cd]">제작 결과를 확인할 수 없습니다.</h1>
            <p className="mt-2 text-[13px] text-white/65">가방에서 보유 아이템을 확인해 주세요.</p>
          </>
        ))}

        {isRevealed && <div className="mt-9 flex w-full max-w-[340px] flex-col gap-3">
          <button
            type="button"
            onClick={() => navigate('bag')}
            className="h-[54px] rounded-xl border border-[#e4cda1]/45 bg-[rgba(132,99,56,0.78)] text-[15px] font-bold text-[#fff1d2] shadow-[0_8px_24px_rgba(0,0,0,0.28)]"
          >
            가방에서 확인
          </button>
          <button
            type="button"
            onClick={() => navigate('craft')}
            className="h-[50px] rounded-xl border border-white/20 bg-[rgba(10,12,30,0.65)] text-[14px] font-semibold text-white/85"
          >
            공방으로 돌아가기
          </button>
        </div>}
      </main>
    </div>
  )
}
