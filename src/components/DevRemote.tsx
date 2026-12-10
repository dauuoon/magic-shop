import { useState } from 'react'
import useAppStore from '../lib/store'
import { EXP_TO_NEXT } from '../data/levels'
import { CRAFTING_MATERIALS, ETC_ITEMS } from '../data/items'
import { SPIRITS } from '../data/spirits'
import { SCENE_VIEWPORT_PRESETS } from '../lib/screenEditor'
import type { SceneViewportPresetId } from '../lib/screenEditor'

type Screen = 'loading' | 'main' | 'expedition' | 'book' | 'craft' | 'craftResult' | 'bag' | 'profile' | 'license' | 'map1' | 'map2' | 'map3' | 'map4' | 'map5' | 'spiritDetail' | 'exchange'

type Props = {
  screen: Screen
  onSelect: (s: Screen) => void
  onOpenEditor: () => void
  viewportPresetId: SceneViewportPresetId
  onViewportPresetChange: (presetId: SceneViewportPresetId) => void
}

export default function DevRemote({ screen, onSelect, onOpenEditor, viewportPresetId, onViewportPresetChange }: Props) {
  const [isOpen, setIsOpen] = useState(false)
  const level = useAppStore(s => s.level)
  const setLevel = useAppStore(s => s.setLevel)
  const expInLevel = useAppStore(s => s.expInLevel)
  const setExpInLevel = useAppStore(s => s.setExpInLevel)
  const coins = useAppStore(s => s.coins)
  const addCoins = useAppStore(s => s.addCoins)
  const spendCoins = useAppStore(s => s.spendCoins)
  const mana = useAppStore(s => s.mana)
  const addMana = useAppStore(s => s.addMana)
  const spendMana = useAppStore(s => s.spendMana)
  const setItemCount = useAppStore(s => s.setItemCount)
  const markSpiritDiscovered = useAppStore(s => s.markSpiritDiscovered)
  const expToNext = EXP_TO_NEXT[level] ?? 0

  const applyMaxPreset = () => {
    const targetLevel = 90
    const targetCoins = 8000
    const targetMana = 5

    setLevel(targetLevel)
    setExpInLevel(0)

    const coinDiff = targetCoins - coins
    if (coinDiff > 0) addCoins(coinDiff)
    if (coinDiff < 0) spendCoins(-coinDiff)

    const manaDiff = targetMana - mana
    if (manaDiff > 0) addMana(manaDiff)
    if (manaDiff < 0) void spendMana(-manaDiff)

    for (const material of CRAFTING_MATERIALS) {
      setItemCount(material.id, 99)
    }

    for (const item of ETC_ITEMS) {
      if (item.id.startsWith('fragment_spirit_')) {
        setItemCount(item.id, 99)
      }
      if (item.id.endsWith('_trace')) {
        setItemCount(item.id, 19)
      }
    }

    for (const spirit of SPIRITS) {
      markSpiritDiscovered(spirit.id)
    }
  }

  return (
    <>
    <div className="fixed top-1/2 right-0 -translate-y-1/2 z-[60] select-none">
      <div className={`${isOpen ? 'translate-x-0' : 'translate-x-[calc(100%-16px)]'} transition-transform duration-200 rounded-l-xl bg-black/50 border border-white/10 backdrop-blur-md shadow-[0_6px_30px_rgba(0,0,0,0.35)] p-2 pr-3 flex flex-col gap-2 relative`}>
        <button type="button" aria-label={isOpen ? '리모콘 닫기' : '리모콘 열기'} aria-expanded={isOpen} onClick={() => setIsOpen(open => !open)} className="absolute -left-[16px] top-1/2 -translate-y-1/2 grid h-12 w-4 place-items-center rounded-l border border-r-0 border-white/15 bg-white/10 text-[10px] text-white/70">
          {isOpen ? '›' : '‹'}
        </button>
        <div className="text-[10px] text-white/60 tracking-widest text-center">DEV</div>
        <label className="flex flex-col gap-1 text-[9px] text-white/55">
          <span>화면 해상도</span>
          <select aria-label="리모콘 화면 해상도" value={viewportPresetId} onChange={event => onViewportPresetChange(event.target.value as SceneViewportPresetId)} className="w-full rounded border border-white/15 bg-[#111820] px-1.5 py-1.5 text-[10px] text-white/85">
            {SCENE_VIEWPORT_PRESETS.map(preset => <option key={preset.id} value={preset.id}>{preset.label}</option>)}
          </select>
        </label>
        <div className="mt-1 rounded-md border border-white/15 bg-white/5 px-2 py-2">
          <div className="text-[10px] text-white/70 text-center">USER LV</div>
          <div className="mt-1 text-[12px] font-bold text-white text-center">{level}</div>
          <div className="mt-1 text-[10px] text-white/60 text-center">다음 레벨 필요 EXP {expToNext}</div>
          <div className="mt-1 text-[10px] text-white/50 text-center">현재 레벨 EXP {expInLevel}</div>
          <div className="mt-2 grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => setLevel(level - 1)}
              className="px-2 py-1 rounded text-[11px] border bg-white/10 text-white/85 hover:bg-white/15 border-white/20"
            >
              -1
            </button>
            <button
              type="button"
              onClick={() => setLevel(level + 1)}
              className="px-2 py-1 rounded text-[11px] border bg-white/10 text-white/85 hover:bg-white/15 border-white/20"
            >
              +1
            </button>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => setExpInLevel(Math.max(0, expInLevel - 10))}
              className="px-2 py-1 rounded text-[11px] border bg-white/10 text-white/85 hover:bg-white/15 border-white/20"
            >
              EXP -10
            </button>
            <button
              type="button"
              onClick={() => setExpInLevel(expInLevel + 10)}
              className="px-2 py-1 rounded text-[11px] border bg-white/10 text-white/85 hover:bg-white/15 border-white/20"
            >
              EXP +10
            </button>
          </div>
          <button
            type="button"
            onClick={applyMaxPreset}
            className="mt-2 w-full px-2 py-1 rounded text-[11px] border bg-[#A894FF]/20 text-[#EDE2FF] hover:bg-[#A894FF]/30 border-[#A894FF]/45"
          >
            Max
          </button>
        </div>
        <button
          type="button"
          onClick={() => onSelect('loading')}
          className={`px-3 py-1 rounded text-[11px] border transition ${
            screen === 'loading'
              ? 'bg-white/20 text-white border-white/30'
              : 'bg-white/10 text-white/80 hover:bg-white/15 border-white/20'
          }`}
        >
          Loading
        </button>
        <button
          type="button"
          onClick={() => onSelect('main')}
          className={`px-3 py-1 rounded text-[11px] border transition ${
            screen === 'main'
              ? 'bg-white/20 text-white border-white/30'
              : 'bg-white/10 text-white/80 hover:bg-white/15 border-white/20'
          }`}
        >
          Main
        </button>
        <button
          type="button"
          onClick={() => onSelect('book')}
          className={`px-3 py-1 rounded text-[11px] border transition ${
            screen === 'book'
              ? 'bg-white/20 text-white border-white/30'
              : 'bg-white/10 text-white/80 hover:bg-white/15 border-white/20'
          }`}
        >
          Book
        </button>
        <button
          type="button"
          onClick={() => onSelect('expedition')}
          className={`px-3 py-1 rounded text-[11px] border transition ${
            screen === 'expedition'
              ? 'bg-white/20 text-white border-white/30'
              : 'bg-white/10 text-white/80 hover:bg-white/15 border-white/20'
          }`}
        >
          Expedition
        </button>
        <button
          type="button"
          onClick={() => onSelect('craft')}
          className={`px-3 py-1 rounded text-[11px] border transition ${
            screen === 'craft'
              ? 'bg-white/20 text-white border-white/30'
              : 'bg-white/10 text-white/80 hover:bg-white/15 border-white/20'
          }`}
        >
          Craft
        </button>

        <button
          type="button"
          onClick={() => onSelect('bag')}
          className={`px-3 py-1 rounded text-[11px] border transition ${
            screen === 'bag'
              ? 'bg-white/20 text-white border-white/30'
              : 'bg-white/10 text-white/80 hover:bg-white/15 border-white/20'
          }`}
        >
          Bag
        </button>
        <button
          type="button"
          onClick={() => onSelect('exchange')}
          className={`px-3 py-1 rounded text-[11px] border transition ${
            screen === 'exchange'
              ? 'bg-white/20 text-white border-white/30'
              : 'bg-white/10 text-white/80 hover:bg-white/15 border-white/20'
          }`}
        >
          Exchange
        </button>
        <button
          type="button"
          onClick={() => onSelect('map1')}
          className={`px-3 py-1 rounded text-[11px] border transition ${
            screen === 'map1'
              ? 'bg-white/20 text-white border-white/30'
              : 'bg-white/10 text-white/80 hover:bg-white/15 border-white/20'
          }`}
        >
          Map1
        </button>
        <button
          type="button"
          onClick={() => onSelect('map2')}
          className={`px-3 py-1 rounded text-[11px] border transition ${
            screen === 'map2'
              ? 'bg-white/20 text-white border-white/30'
              : 'bg-white/10 text-white/80 hover:bg-white/15 border-white/20'
          }`}
        >
          Map2
        </button>
        <button
          type="button"
          onClick={() => onSelect('map3')}
          className={`px-3 py-1 rounded text-[11px] border transition ${
            screen === 'map3'
              ? 'bg-white/20 text-white border-white/30'
              : 'bg-white/10 text-white/80 hover:bg-white/15 border-white/20'
          }`}
        >
          Map3
        </button>
        <button
          type="button"
          onClick={() => onSelect('map4')}
          className={`px-3 py-1 rounded text-[11px] border transition ${
            screen === 'map4'
              ? 'bg-white/20 text-white border-white/30'
              : 'bg-white/10 text-white/80 hover:bg-white/15 border-white/20'
          }`}
        >
          Map4
        </button>
        <button
          type="button"
          onClick={() => onSelect('map5')}
          className={`px-3 py-1 rounded text-[11px] border transition ${
            screen === 'map5'
              ? 'bg-white/20 text-white border-white/30'
              : 'bg-white/10 text-white/80 hover:bg-white/15 border-white/20'
          }`}
        >
          Map5
        </button>
        <button
          type="button"
          onClick={() => onSelect('profile')}
          className={`px-3 py-1 rounded text-[11px] border transition ${
            screen === 'profile'
              ? 'bg-white/20 text-white border-white/30'
              : 'bg-white/10 text-white/80 hover:bg-white/15 border-white/20'
          }`}
        >
          Profile
        </button>
      </div>
    </div>
    {import.meta.env.DEV && <button type="button" onClick={onOpenEditor} className="fixed right-3 bottom-14 z-[75] rounded border border-[#d19a61]/70 bg-[#151e1c]/95 px-3 py-2 text-xs font-semibold text-[#f3c991] shadow-lg backdrop-blur" aria-label="개발자 화면 편집기 열기">화면 편집</button>}
    </>
  )
}
