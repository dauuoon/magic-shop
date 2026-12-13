import { motion } from 'framer-motion'
import useAppStore from '../lib/store'
import { CRAFTING_MATERIALS, ITEMS } from '../data/items'
import { isCraftedItem } from '../data/itemCrafting'
import CraftedItemIcon from './CraftedItemIcon'
import TopBar from './TopBar'

export default function ItemCraftResultScreen() {
  const craftResult = useAppStore((state) => state.craftResult)
  const craftedItems = useAppStore((state) => state.craftedItems)
  const clearCraftResult = useAppStore((state) => state.clearCraftResult)
  const setScreen = useAppStore((state) => state.setScreen)
  const item = [...ITEMS, ...Object.values(craftedItems)].find((entry) => entry.id === craftResult?.craftedItemId)
  const materialNames = craftResult?.materialIds
    .map((id) => CRAFTING_MATERIALS.find((material) => material.id === id)?.name)
    .filter((name): name is string => Boolean(name))
  const a = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`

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
      <TopBar title="제작 완료" onBack={() => navigate('craft')} />

      <main className="absolute inset-0 z-[6] flex flex-col items-center justify-center px-6 pt-16 text-center">
        {item ? (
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
                  className="h-[144px] w-[144px]"
                />
              ) : (
                <img src={a(item.icon ?? 'assets/item/it/it_star.png')} alt={item.name} className="h-[132px] w-[132px] object-contain" draggable={false} />
              )}
            </motion.div>
            <h1 className="mt-7 text-[28px] font-bold tracking-wide text-[#f5dfb6]">{item.name}</h1>
            <p className="mt-2 text-[16px] text-white/85">1개를 가방에 넣었습니다.</p>
            <p className="mt-2 text-[12px] text-white/55">{materialNames?.join(' · ')}</p>
          </>
        ) : (
          <>
            <h1 className="text-[20px] font-semibold text-[#f1e4cd]">제작 결과를 확인할 수 없습니다.</h1>
            <p className="mt-2 text-[13px] text-white/65">가방에서 보유 아이템을 확인해 주세요.</p>
          </>
        )}

        <div className="mt-9 flex w-full max-w-[340px] flex-col gap-3">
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
        </div>
      </main>
    </div>
  )
}
