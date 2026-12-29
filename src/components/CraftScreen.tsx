import { useRef, useState } from 'react'
import { motion } from 'framer-motion'
import useAppStore from '../lib/store'
import { CRAFTING_MATERIALS } from '../data/items'
import { createCraftedItem, getCraftNamePreview, INITIAL_CRAFT_RATIOS } from '../data/itemCrafting'
import type { CraftRatios, StoneFrame } from '../data/itemCrafting'
import CraftRatioSlider from './CraftRatioSlider'
import SoftGlow from './SoftGlow'
import ParticlesCanvas from './ParticlesCanvas'
import TopBar from './TopBar'
import CraftStirScreen from './CraftStirScreen'
import RuneBoardScreen from './RuneBoardScreen'
import ChapterOneQuest from './ChapterOneQuest'
import { createConnectionRunePuzzle, evaluateCraftBoard, getCoveredOrnaments, getSecondPriorityMaterialId, updateRuneConnections } from '../lib/runeBoard'
import { rollMagicStoneTarget } from '../data/magicStoneBalance'
import { createCrystalSeed } from '../data/crystal'
import type { RuneBoard, RuneLeaderShape, RunePuzzle } from '../lib/runeBoard'
import type { OrnamentPosition } from '../data/stoneOrnaments'
import { getGlowPowderPointLimit } from '../data/glowPowder'
import type { GlowPaint } from '../data/glowPowder'

type CraftSlots = [string | null, string | null, string | null]

export default function CraftScreen() {
  const setScreen = useAppStore((state) => state.setScreen)
  const openCraftResult = useAppStore((state) => state.openCraftResult)
  const craftItemFromMaterials = useAppStore((state) => state.craftItemFromMaterials)
  const inventory = useAppStore((state) => state.inventory)
  const draft = useAppStore(state => state.craftDraft)
  const saveCraftDraft = useAppStore(state => state.saveCraftDraft)
  const removeCraftBlockedCell = useAppStore(state => state.removeCraftBlockedCell)
  const [selectedSlots, setSelectedSlots] = useState<CraftSlots>(draft?.materialIds ?? [null, null, null])
  const [ratios, setRatios] = useState<CraftRatios>(draft?.ratios ?? [...INITIAL_CRAFT_RATIOS])
  const [isCraftPending, setIsCraftPending] = useState(false)
  const [stage, setStage] = useState<'materials' | 'board' | 'stir'>(draft?.crystalReveal ? 'stir' : draft ? 'board' : 'materials')
  const [runeBoard, setRuneBoard] = useState<RuneBoard | null>(() => draft?.crystalReveal
    ? evaluateCraftBoard(draft.placements, draft.modifierId, draft.leaderShape, draft.puzzle,
      getSecondPriorityMaterialId(draft.materialIds, draft.ratios, draft.modifierId), draft.selectedOrnament)
    : null)
  const [runePuzzle, setRunePuzzle] = useState<RunePuzzle | null>(draft?.puzzle ?? null)
  const [modifierId, setModifierId] = useState<string | null>(draft?.modifierId ?? null)
  const [leaderShape, setLeaderShape] = useState<RuneLeaderShape | null>(draft?.leaderShape ?? null)
  const [targetTenths, setTargetTenths] = useState<number | null>(draft?.targetTenths ?? null)
  const [craftError, setCraftError] = useState('')
  const craftLockRef = useRef(false)
  const a = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`
  const selectedMaterialIds = selectedSlots.filter((id): id is string => Boolean(id))
  const secondaryId = modifierId ? getSecondPriorityMaterialId(selectedMaterialIds, ratios, modifierId) : undefined
  const craftNamePreview = getCraftNamePreview(selectedMaterialIds, ratios)
  const confirmedName = selectedSlots[0] && selectedSlots[1] && selectedSlots[2] && modifierId
    ? createCraftedItem([selectedSlots[0], selectedSlots[1], selectedSlots[2]], ratios, Math.random, modifierId)?.name
    : undefined
  const canCraft = selectedMaterialIds.length === 3 && !isCraftPending
  const clearDraft = () => {
    const result = saveCraftDraft(null)
    if (!result.ok) {
      setCraftError('진행 중인 세공판을 저장하지 못했습니다. 다시 시도해 주세요.')
      return false
    }
    setCraftError('')
    setRuneBoard(null)
    setTargetTenths(null)
    return true
  }

  const toggleMaterial = (materialId: string) => {
    if (!selectedSlots.includes(materialId) && !selectedSlots.includes(null)) return
    if (!clearDraft()) return
    const selected = selectedSlots.filter((id): id is string => id !== null)
    const existingIndex = selected.indexOf(materialId)
    if (existingIndex >= 0) selected.splice(existingIndex, 1)
    else selected.push(materialId)
    const nextSlots: CraftSlots = [selected[0] ?? null, selected[1] ?? null, selected[2] ?? null]
    setRunePuzzle(null)
    setLeaderShape(null)
    setRatios([...INITIAL_CRAFT_RATIOS])
    setSelectedSlots(nextSlots)
    setModifierId(nextSlots[0] && nextSlots[1] && nextSlots[2]
      ? createCraftedItem([nextSlots[0], nextSlots[1], nextSlots[2]], INITIAL_CRAFT_RATIOS)?.modifierMaterialId ?? null
      : null)
  }

  const changeRatios = (next: CraftRatios) => {
    const [first, second, third] = selectedSlots
    if (!first || !second || !third) return
    const leaders = (values: CraftRatios) => selectedSlots.filter((_, index) => values[index] === Math.max(...values)).join('|')
    const fixedModifier = leaders(ratios) === leaders(next) ? modifierId ?? undefined : undefined
    const item = createCraftedItem([first, second, third], next, Math.random, fixedModifier)
    if (!item) {
      console.error('재료 배합을 확인하지 못했습니다.')
      return
    }
    if (next.some((value, index) => value !== ratios[index]) && !clearDraft()) return
    setRatios(next)
    setModifierId(item.modifierMaterialId)
    if (next.some((value, index) => value !== ratios[index])) {
      setLeaderShape(null)
      setRunePuzzle(null)
    }
  }

  const finishCraft = (liquidSnapshot: string, mixTenths: number, frame: StoneFrame, ornamentPosition: OrnamentPosition | undefined, glowPaint: GlowPaint | null) => {
    if (craftLockRef.current || !canCraft) return { ok: false, reason: 'invalidSelection' }
    const [first, second, third] = selectedSlots
    if (!first || !second || !third || !modifierId || !runeBoard || targetTenths === null) return { ok: false, reason: 'invalidSelection' }
    craftLockRef.current = true
    setIsCraftPending(true)
    const materialIds: [string, string, string] = [first, second, third]
    const crystalRevealed = Boolean(useAppStore.getState().craftDraft?.crystalReveal)
    const result = craftItemFromMaterials(materialIds, ratios, liquidSnapshot, modifierId, mixTenths, runeBoard, targetTenths, frame, ornamentPosition, glowPaint)
    if (!result.ok) {
      craftLockRef.current = false
      setIsCraftPending(false)
      return result
    }

    openCraftResult({
      spiritId: null,
      craftedItemId: result.itemId,
      requestText: '',
      success: true,
      candidateSpiritIds: [],
      materialIds,
      resultMode: 'itemCraft',
      crystalRevealed,
      randomModifier: ratios.filter((ratio) => ratio === Math.max(...ratios)).length > 1,
    })
    setSelectedSlots([null, null, null])
    setRunePuzzle(null)
    return result
  }

  if (stage === 'board') {
    const [first, second, third] = selectedSlots
    if (first && second && third && modifierId && leaderShape && runePuzzle) return <>
      <RuneBoardScreen
      materialIds={[first, second, third]} ratios={ratios} modifierId={modifierId} secondaryId={secondaryId} leaderShape={leaderShape}
      openCells={runePuzzle.openCells} marks={runePuzzle.marks} frameMark={runePuzzle.frameMark} size={runePuzzle.size} ornament={runePuzzle.ornament} ornamentExtra={runePuzzle.ornamentExtra} powder={runePuzzle.powder} connections={runePuzzle.connections}
      selectedOrnament={draft?.selectedOrnament}
      initialBoard={draft ? evaluateCraftBoard(draft.placements, modifierId, leaderShape, runePuzzle, secondaryId, draft.selectedOrnament) : runeBoard}
      onOrnamentChoiceChange={selectedOrnament => {
        const current = useAppStore.getState().craftDraft
        if (!current) { console.error('진행 중인 세공판을 찾지 못했습니다.'); return false }
        return saveCraftDraft({ ...current, selectedOrnament, crystalReveal: undefined }).ok
      }}
      onRemoveBlockedCell={point => {
        const result = removeCraftBlockedCell(point)
        if (result.ok) setRunePuzzle(useAppStore.getState().craftDraft!.puzzle)
        return result
      }}
      onPlacementsChange={placements => {
        const current = useAppStore.getState().craftDraft
        if (!current) { console.error('진행 중인 세공판을 찾지 못했습니다.'); return false }
        const nextSecondaryId = getSecondPriorityMaterialId(current.materialIds, current.ratios, current.modifierId)
        const puzzle = current.puzzle.connections ? { ...current.puzzle, connections: updateRuneConnections(
          current.puzzle.connections, current.placements, placements, current.modifierId, current.leaderShape, nextSecondaryId,
        ) } : current.puzzle
        const board = evaluateCraftBoard(placements, current.modifierId, current.leaderShape, puzzle, nextSecondaryId)
        const paintLimit = puzzle.connections ? getGlowPowderPointLimit(board.powderAmount ?? 0) : board.powderAmount ?? 0
        const glowPaint = ('powder' in puzzle || puzzle.connections) && (current.glowPaint?.points.length ?? 0) > paintLimit
          ? null : current.glowPaint
        const selectedOrnament = getCoveredOrnaments(placements, current.modifierId, current.leaderShape, puzzle, nextSecondaryId)
          .some(mark => mark.kind === current.selectedOrnament) ? current.selectedOrnament : undefined
        const result = saveCraftDraft({ ...current, puzzle, placements, glowPaint, selectedOrnament, crystalReveal: undefined })
        if (result.ok) setRunePuzzle(puzzle)
        return result.ok
      }}
      onBack={() => setStage('materials')}
      onContinue={board => {
        const current = useAppStore.getState().craftDraft
        if (!current) { setCraftError('진행 중인 세공판을 찾지 못했습니다.'); return }
        if (current.crystalSeed === undefined && !saveCraftDraft({ ...current, crystalSeed: createCrystalSeed() }).ok) {
          setCraftError('결정 모양을 저장하지 못했습니다. 다시 시도해 주세요.')
          return
        }
        setCraftError('')
        setRuneBoard(board)
        setStage('stir')
      }} />
      {craftError && <p role="alert" className="fixed bottom-4 left-4 right-4 z-[100] rounded-lg bg-[#291b25] p-3 text-center text-sm text-[#ffb5a8]">{craftError}</p>}
    </>
  }

  if (stage === 'stir') {
    const [first, second, third] = selectedSlots
    if (first && second && third && modifierId && targetTenths !== null && draft) {
      return (
        <CraftStirScreen
          materialIds={[first, second, third]}
          ratios={ratios}
          targetTenths={targetTenths}
          frame="classic"
          crystalSeed={draft.crystalSeed}
          runeBoard={runeBoard ?? undefined}
          initialCrystalReveal={draft.crystalReveal}
          onCrystalReveal={crystalReveal => {
            const current = useAppStore.getState().craftDraft
            if (!current) { console.error('진행 중인 세공판을 찾지 못했습니다.'); return { ok: false, reason: 'invalidSelection' } }
            return saveCraftDraft({ ...current, crystalReveal })
          }}
          initialGlowPaint={draft?.glowPaint ?? null}
          onGlowPaintChange={glowPaint => {
            const current = useAppStore.getState().craftDraft
            if (!current) { console.error('진행 중인 세공판을 찾지 못했습니다.'); return false }
            return saveCraftDraft({ ...current, glowPaint }).ok
          }}
          onBack={() => setStage('board')}
          onFinish={finishCraft}
        />
      )
    }
  }

  return (
    <div className="relative w-full h-full bg-black">
      <motion.div
        className="absolute inset-0"
        animate={{ backgroundColor: ['#4E5EEA', '#79D8C6', '#E5C466', '#B8BEC9', '#866BFF', '#6EBEFF', '#8ED46B', '#A894FF', '#6A46E8', '#F6E7A8'] }}
        transition={{ duration: 40, repeat: Infinity, repeatType: 'mirror', ease: 'linear' }}
      />
      <img
        src={a('assets/background/make_back.png')}
        alt="Craft background"
        data-screen-editor-background
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="absolute inset-0 z-[4] pointer-events-none">
        <div className="absolute left-0 top-0 ml-[-70px] mt-[70px] opacity-60"><SoftGlow /></div>
        <div className="absolute right-3 bottom-20 opacity-45 scale-90"><SoftGlow /></div>
      </div>
      <div className="absolute inset-0 bg-black/25" />
      <TopBar onBack={() => setScreen('main')} />
      <ChapterOneQuest />
      {craftError && <p role="alert" className="absolute bottom-1 left-4 right-4 z-20 text-center text-xs text-red-200">{craftError}</p>}
      <div className="absolute inset-0 z-[3] opacity-60 pointer-events-none">
        <ParticlesCanvas density={0.00007} baseAlpha={0.2} swingAlpha={0.7} sizeScale={1.35} />
      </div>

      <div className="absolute inset-0 z-[6] p-4 pt-16">
        {craftNamePreview && (
          <div aria-live="polite" className="pointer-events-none absolute left-1/2 top-[28%] w-[90%] -translate-x-1/2 text-center text-[13px] text-[#fff1d2] drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]">
            {confirmedName ?? (craftNamePreview.candidateNames.length === 1
              ? craftNamePreview.candidateNames[0]
              : `${craftNamePreview.candidateNames.join(' / ')} 중 하나`)}
          </div>
        )}
        <motion.button
          type="button"
          whileTap={{ scale: 0.94, y: 1 }}
          onClick={() => setScreen('expedition')}
          className="absolute right-[-18px] top-[34px] z-[7] h-[156px] w-[156px] rotate-[7deg]"
          aria-label="탐험 페이지 이동"
        >
          <span aria-hidden className="pointer-events-none absolute -inset-3 rounded-full bg-[radial-gradient(closest-side,rgba(255,223,88,0.72),rgba(255,223,88,0)_72%)] blur-[16px]" />
          <motion.img
            src={a('assets/particle/ex_go.png')}
            alt="탐험 이동"
            className="relative h-full w-full origin-top object-contain drop-shadow-[0_0_20px_rgba(8,10,22,0.6)]"
            animate={{ rotate: [0, 2, 0, -2, 0] }}
            transition={{ duration: 5.2, repeat: Infinity, ease: 'easeInOut' }}
            draggable={false}
          />
        </motion.button>

        <div className="absolute left-1/2 top-[43%] w-[92%] max-w-[440px] -translate-x-1/2 translate-y-[19px]" data-tutorial-target="ingredient-grid">
          <button
            type="button"
            onClick={() => { if (!clearDraft()) return; setSelectedSlots([null, null, null]); setRatios([...INITIAL_CRAFT_RATIOS]); setModifierId(null); setLeaderShape(null); setRunePuzzle(null) }}
            disabled={selectedMaterialIds.length === 0 || isCraftPending}
            className="absolute right-0 -top-[40px] h-8 w-8 overflow-hidden rounded-full border-[2px] border-[#caa56e]/70 shadow-[0_8px_20px_rgba(0,0,0,0.35)] active:scale-95 disabled:opacity-45"
            aria-label="선택 재료 초기화"
          >
            <img src={a('assets/particle/btn_bg_brown.png')} alt="초기화 버튼 배경" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
            <span className="relative z-[1] inline-block -translate-y-[2px] text-[14px] font-extrabold leading-none text-[#d4bb8e]">↺</span>
          </button>

          <div className="grid grid-cols-4 gap-x-2.5 gap-y-[18px]">
            {CRAFTING_MATERIALS.map((material, index) => {
              const count = inventory[material.id] ?? 0
              const selected = selectedMaterialIds.includes(material.id)
              const activeOrder = selectedSlots.findIndex((slotId) => slotId === material.id)
              const isShortage = selected && count < 1
              const itemState = count <= 0 ? 'dis' : selected ? 'on' : 'off'
              return (
                <motion.button
                  key={material.id}
                  type="button"
                  whileTap={{ scale: 0.9, y: 3, filter: 'brightness(0.82)' }}
                  onClick={() => toggleMaterial(material.id)}
                  aria-label={`${material.name} 보유 ${count}${selected ? `, ${activeOrder + 1}번 슬롯` : ''}`}
                  aria-pressed={selected}
                  {...(index === 0 ? { 'data-tutorial-target': 'ingredient-row1' } : {})}
                  className="relative aspect-square w-full overflow-visible p-0 transition-transform"
                >
                  {selected && (
                    <span aria-hidden className="pointer-events-none absolute -inset-2 z-0 animate-pulse rounded-full bg-[radial-gradient(closest-side,rgba(183,175,225,0.5),rgba(183,175,225,0)_72%)] blur-[10px]" />
                  )}
                  <img
                    src={a(`assets/item/in_${material.id}_${itemState}.png`)}
                    alt={material.name}
                    className={`relative z-10 h-full w-full object-cover ${isShortage ? 'brightness-[0.85]' : ''}`}
                    draggable={false}
                  />
                  {isShortage && (
                    <span className="absolute left-1/2 top-1/2 z-30 inline-flex h-[20px] min-w-[48px] -translate-x-1/2 -translate-y-1/2 items-center justify-center whitespace-nowrap rounded-full border border-red-300/60 bg-[rgba(120,20,30,0.92)] px-3 text-center text-[12px] font-extrabold leading-[18px] text-[#ffd6d9] shadow-[0_6px_18px_rgba(0,0,0,0.35)]">
                      부족 1
                    </span>
                  )}
                  <span className="pointer-events-none absolute bottom-[6px] left-1/2 z-20 -translate-x-1/2 select-none text-[14px] font-semibold text-[#ebc8ab] drop-shadow-[0_2px_5px_rgba(0,0,0,0.7)]">
                    {material.name}
                  </span>
                  <span className="pointer-events-none absolute -bottom-[10px] left-1/2 z-20 min-w-[30px] -translate-x-1/2 select-none rounded-full border border-[#b7afe1]/25 bg-[rgba(10,12,30,0.82)] px-2 text-center text-[10px] font-semibold leading-[14px] text-[#ebc8ab]">
                    {count}
                  </span>
                  {selected && (
                    <span className="absolute -top-[2px] right-[1px] z-30 flex h-[23px] w-[23px] items-center justify-center rounded-full bg-[#A894FF] text-[14px] font-black text-black">
                      {activeOrder + 1}
                    </span>
                  )}
                </motion.button>
              )
            })}
          </div>
        </div>

        <div className="absolute left-1/2 top-[74%] flex w-[92%] max-w-[440px] -translate-x-1/2 translate-y-[110px] items-stretch gap-5">
          <div className="flex h-[88px] min-w-0 flex-1 flex-col justify-center rounded-2xl border border-white/10 bg-[rgba(10,12,30,0.50)] px-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),_0_16px_32px_rgba(0,0,0,0.45)] backdrop-blur-md">
            {selectedMaterialIds.length > 0 ? (
              <CraftRatioSlider key={selectedMaterialIds.join('|')} materialIds={selectedMaterialIds} ratios={ratios} onChange={changeRatios} />
            ) : (
            <div className="flex items-center justify-center gap-2">
              <div className="flex items-center gap-2" data-tutorial-target="craft-slots">
                {selectedSlots.map((_, index) => (
                  <div key={index} className="relative flex h-[64px] w-12 flex-col items-center">
                        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-black/30 text-white/70">
                          <span className="-translate-y-[3px] text-[18px]">+</span>
                        </div>
                        <span className="pointer-events-none mt-[-3px] min-w-[30px] rounded-full border border-white/20 bg-[rgba(10,12,30,0.72)] px-2 text-center text-[10px] font-semibold leading-[14px] text-white/70">0/1</span>
                  </div>
                ))}
              </div>
              <div className="text-[18px] text-white/60">→</div>
              <div className="flex h-14 w-14 items-center justify-center text-[18px] text-white/60">?</div>
            </div>
            )}
          </div>

          <motion.button
            type="button"
            whileTap={canCraft ? { scale: 0.97 } : undefined}
            disabled={!canCraft}
            className={`relative flex h-[88px] w-[91px] shrink-0 items-center justify-center overflow-hidden rounded-2xl border-[2px] text-center text-white ${canCraft ? 'cursor-pointer border-[#a894ff] shadow-[0_0_10px_rgba(168,148,255,0.35)]' : 'cursor-not-allowed border-slate-300/40'}`}
            onClick={() => {
              const [first, second, third] = selectedSlots
              if (!first || !second || !third || !modifierId) return
              const item = createCraftedItem([first, second, third], ratios, Math.random, modifierId)
              if (!item) {
                console.error('재료 배합을 확인하지 못했습니다.')
                return
              }
              const shape = leaderShape ?? (Math.random() < 0.5 ? 'corner' : 'line')
              const puzzle = runePuzzle ?? createConnectionRunePuzzle(shape)
              const target = targetTenths ?? rollMagicStoneTarget([first, second, third])
              const result = saveCraftDraft({
                materialIds: [first, second, third], ratios, modifierId, leaderShape: shape, puzzle,
                placements: useAppStore.getState().craftDraft?.placements ?? [], targetTenths: target,
                crystalSeed: useAppStore.getState().craftDraft?.crystalSeed ?? createCrystalSeed(),
                glowPaint: useAppStore.getState().craftDraft?.glowPaint ?? null,
              })
              if (!result.ok) {
                setCraftError('세공판을 저장하지 못했습니다. 다시 시도해 주세요.')
                return
              }
              setCraftError('')
              setLeaderShape(shape)
              setTargetTenths(target)
              setRuneBoard(null)
              setRunePuzzle(puzzle)
              setStage('board')
            }}
          >
            <img
              src={a(canCraft ? 'assets/particle/btn_bg_purple.png' : 'assets/particle/btn_bg_sliver.png')}
              alt="아이템 제작 버튼 배경"
              className={`absolute inset-0 h-full w-full object-cover ${canCraft ? '' : 'opacity-78'}`}
              draggable={false}
            />
            {canCraft && <span aria-hidden className="absolute inset-0 animate-pulse bg-[linear-gradient(120deg,transparent_20%,rgba(255,255,255,0.22)_48%,transparent_72%)]" />}
            <span className={`relative z-[1] whitespace-pre-line text-[16px] font-extrabold leading-[1.05] ${canCraft ? 'text-white' : 'text-[#d5dae6]'}`}>
              {isCraftPending ? '제작\n중' : '아이템\n제작'}
            </span>
          </motion.button>
        </div>
      </div>

    </div>
  )
}
