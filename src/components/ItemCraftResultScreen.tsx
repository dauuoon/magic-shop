import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import useAppStore from '../lib/store'
import { CRAFTING_MATERIALS, ITEMS } from '../data/items'
import { isCraftedItem } from '../data/itemCrafting'
import { SPIRIT_RARITY_TOKENS } from '../data/rarity'
import CraftedItemIcon from './CraftedItemIcon'
import TopBar from './TopBar'
import { formatRuneEffects } from '../lib/runeBoard'

export default function ItemCraftResultScreen() {
  const craftResult = useAppStore((state) => state.craftResult)
  const craftedItems = useAppStore((state) => state.craftedItems)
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
        src={a('assets/background/make2_back.png')}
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
            {item && isCraftedItem(item) && item.liquidSnapshot ? (
              <div aria-hidden className="relative h-[230px] w-[190px] overflow-hidden">
                <motion.div
                  initial={{ scaleY: 0, opacity: 0 }}
                  animate={{ scaleY: [0, 1, 1, 0], opacity: [0, 1, 1, 0] }}
                  transition={{ duration: 1.65, times: [0, 0.2, 0.7, 1] }}
                  className="absolute left-1/2 top-0 ml-[-16px] h-[125px] w-8 origin-top rounded-full"
                  style={{ backgroundImage: `url("${item.liquidSnapshot}")`, backgroundSize: '190px 190px', backgroundPosition: 'center', boxShadow: '0 0 16px rgba(255,235,196,0.5)' }}
                />
                <motion.div
                  initial={{ opacity: 0.35, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 1.4 }}
                  className="absolute bottom-0 left-1/2 ml-[-80px] h-[160px] w-[160px]"
                >
                  <div className="stone-color stone-base" />
                  <div className="stone-color">
                    <motion.img
                      src={item.liquidSnapshot}
                      alt=""
                      initial={{ clipPath: 'polygon(0 100%, 100% 100%, 100% 100%, 0 100%)' }}
                      animate={{ clipPath: 'polygon(0 0%, 100% 0%, 100% 100%, 0 100%)' }}
                      transition={{ duration: 1.3, delay: 0.2, ease: 'easeOut' }}
                      className="stone-liquid h-full w-full object-fill"
                    />
                  </div>
                  <img src={a('assets/particle/stone_frame_pearl_white.png')} alt="" className="absolute inset-0 h-full w-full" draggable={false} />
                </motion.div>
              </div>
            ) : (
              <div aria-hidden className="h-10 w-10 animate-spin rounded-full border-2 border-[#f2d18a]/25 border-t-[#f2d18a]" />
            )}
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
                  runeBoard={item.runeBoard}
                  animateReveal
                  className="h-[144px] w-[144px]"
                />
              ) : (
                <img src={a(item.icon ?? 'assets/item/it/it_star.png')} alt={item.name} className="h-[132px] w-[132px] object-contain" draggable={false} />
              )}
            </motion.div>
            <h1 className="mt-7 text-[28px] font-bold tracking-wide text-[#f5dfb6]"
              style={isCraftedItem(item) ? { color: SPIRIT_RARITY_TOKENS[item.rarity ?? 'common'].mainColor } : undefined}>{item.name}</h1>
            {isCraftedItem(item) && item.rarity && item.mixTenths !== undefined && item.targetMixTenths !== undefined && (
              <p className="mt-2 text-[14px]" style={{ color: SPIRIT_RARITY_TOKENS[item.rarity].mainColor }}>
                {SPIRIT_RARITY_TOKENS[item.rarity].ko} · 혼합률 {(item.mixTenths / 10).toFixed(1)}% · 목표 {(item.targetMixTenths / 10).toFixed(1)}%
              </p>
            )}
            <p className="mt-2 text-[12px] text-white/55">{materialNames?.join(' · ')}</p>
            {isCraftedItem(item) && item.runeBoard && <p className="mt-2 text-[13px] text-[#f4d395]">세공 효과 · {formatRuneEffects(item.runeBoard)}</p>}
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
