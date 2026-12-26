import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import useAppStore from '../lib/store'
import { STONE_FRAMES } from '../data/itemCrafting'
import { ROWEN, ROWEN_MATERIAL_REWARD, ROWEN_REWARD } from '../data/rowen'
import type { RowenGift } from '../data/rowen'
import { CRAFTING_MATERIALS } from '../data/items'
import { SPIRIT_RARITY_TOKENS } from '../data/rarity'
import CraftedItemIcon from './CraftedItemIcon'
import { FramePreferenceIcon } from './StoneAppraisalCard'
import AppraiserAffinityHearts from './AppraiserAffinityHearts'
import './BidderIdleSprite.css'
import './RowenVisit.css'

const STONE_DIALOGUES = [
  ['“저도 하나 부탁드려도 될까요?', '밤에는 봉투에 적힌 주소가 잘 안 보여서요.', '‘손바닥 안에서 은은하게 빛나는 돌’이면 좋겠어요.”'],
  ['“먼 마을까지 소포를 전해야 해요.', '어두운 길에서 길잡이가 되어 줄', '‘작고 따뜻한 빛을 내는 돌’을 부탁드려요.”'],
  ['“비가 와도 편지를 지켜야 하거든요.', '가방 속에 오래 간직할 수 있는', '‘든든한 마법석’을 만들어 주시겠어요?”'],
]
const MATERIAL_DIALOGUES = [
  ['“오늘은 작은 도움이 필요해요.', '편지를 묶을 준비물이 모자라서요.', '를 조금 나눠 주시겠어요?”'],
  ['“먼 마을에서 급히 부탁을 받았어요.', '다음 배달길에 꼭 가져가야 하는', '가 필요해요.”'],
  ['“배달을 마치고 선물을 전하려고요.', '길에서 찾으려니 쉽지 않더라고요.', '를 부탁드려도 될까요?”'],
]
const COMPLETED_DIALOGUE = '“고맙습니다! 소중히 전해 드릴게요.”'

function RowenDialogueLine({ text, highlightedPrefix = '' }: { text: string; highlightedPrefix?: string }) {
  const [visibleCount, setVisibleCount] = useState(0)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setVisibleCount(text.length)
      return
    }
    let count = 0
    const timer = window.setInterval(() => {
      count += 1
      setVisibleCount(count)
      if (count >= text.length) window.clearInterval(timer)
    }, 42)
    return () => window.clearInterval(timer)
  }, [text])

  return <p>
    <span className="sr-only" aria-live="polite">{text}</span>
    <span aria-hidden="true">
      {highlightedPrefix && <strong>{text.slice(0, Math.min(visibleCount, highlightedPrefix.length))}</strong>}
      {text.slice(highlightedPrefix.length, visibleCount)}
    </span>
  </p>
}

export default function RowenVisit({ open, setOpen, entry, hasArrivedMail, hasUnreadMail, onAutoVisit, onOpenMailbox, onReward, blocked = false }: {
  open: boolean
  setOpen: (open: boolean) => void
  entry: 'menu' | 'event'
  hasArrivedMail: boolean
  hasUnreadMail: boolean
  onAutoVisit: () => void
  onOpenMailbox: () => void
  onReward: (from: number, source: HTMLElement | null) => void
  blocked?: boolean
}) {
  const reducedMotion = useReducedMotion()
  const rewardRef = useRef<HTMLParagraphElement>(null)
  const rowen = useAppStore(state => state.rowen)
  const affinity = useAppStore(state => state.appraiserRelationships.rowen.affinity)
  const inventory = useAppStore(state => state.inventory)
  const craftedItems = useAppStore(state => state.craftedItems)
  const auction = useAppStore(state => state.auction)
  const tutorialCompleted = useAppStore(state => state.tutorialCompleted)
  const showLevelUpPopup = useAppStore(state => state.showLevelUpPopup)
  const pendingLevelUp = useAppStore(state => state.pendingLevelUp)
  const dayTransition = useAppStore(state => state.dayTransition)
  const ticketRewardPending = useAppStore(state => state.ticketRewardQueue.length > 0)
  const screen = useAppStore(state => state.screen)
  const tryVisit = useAppStore(state => state.tryRowenVisit)
  const rowenNoticePending = useAppStore(state => state.rowenNoticePending)
  const acknowledgeVisit = useAppStore(state => state.acknowledgeRowenVisit)
  const markMet = useAppStore(state => state.markRowenMet)
  const completeRequest = useAppStore(state => state.completeRowenRequest)
  const claimGift = useAppStore(state => state.claimRowenGift)
  const attempted = useRef(false)
  const [completed, setCompleted] = useState(false)
  const [completedReward, setCompletedReward] = useState(ROWEN_REWARD)
  const [view, setView] = useState<'menu' | 'dialogue' | 'request' | 'gift'>('dialogue')
  const [receivedGift, setReceivedGift] = useState<RowenGift | null>(null)
  const [dialoguePage, setDialoguePage] = useState(0)
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const canShowVisit = tutorialCompleted && screen === 'main' && !showLevelUpPopup
    && !pendingLevelUp && dayTransition === null && !ticketRewardPending && !blocked
  const request = rowen.request
  const previousRequest = useRef(request)
  const requestIntroViewed = useRef(Boolean(request && !rowenNoticePending))

  useEffect(() => {
    if (previousRequest.current === request) return
    previousRequest.current = request
    if (request) {
      setDialoguePage(0)
      requestIntroViewed.current = false
    }
  }, [request])

  useEffect(() => {
    if (!open) return
    setCompleted(false)
    setCompletedReward(ROWEN_REWARD)
    setView(entry === 'menu' ? 'menu' : rowen.gift ? 'gift' : requestIntroViewed.current ? 'request' : 'dialogue')
    setReceivedGift(null)
    setSelectedItemId(null)
    setError('')
  }, [open, entry])

  useEffect(() => {
    if (open && !markMet().ok) setError('로웬과의 만남을 저장하지 못했어요. 다음에 다시 시도해 주세요.')
  }, [open, markMet])

  useEffect(() => {
    if (attempted.current || !canShowVisit) return
    attempted.current = true
    const result = tryVisit()
    if (!result.ok) setError('로웬의 방문을 저장하지 못했어요. 다음에 다시 시도해 주세요.')
  }, [canShowVisit, tryVisit])

  useEffect(() => {
    if (!rowenNoticePending || !canShowVisit) return
    if (!acknowledgeVisit().ok) {
      setError('로웬의 방문을 저장하지 못했어요. 다음에 다시 시도해 주세요.')
      return
    }
    onAutoVisit()
  }, [rowenNoticePending, canShowVisit, acknowledgeVisit, onAutoVisit])

  const materialRequest = request && 'materialId' in request ? request : null
  const stoneRequest = request && 'frame' in request ? request : null
  const matchingItems = stoneRequest ? Object.values(craftedItems).filter(item =>
    (inventory[item.id] ?? 0) > 0 && (item.frame ?? 'classic') === stoneRequest.frame
    && !(auction.active?.status === 'pending' && auction.active.itemId === item.id)) : []
  const materialName = materialRequest ? CRAFTING_MATERIALS.find(item => item.id === materialRequest.materialId)?.name ?? materialRequest.materialId : ''
  const materialCount = materialRequest ? inventory[materialRequest.materialId] ?? 0 : 0
  const variant = request ? Math.max(0, (rowen.visits[request.regionId] ?? 1) - 1) % STONE_DIALOGUES.length : 0
  const highlight = materialRequest ? `‘${materialName} ${materialRequest.amount}개’` : ''
  const dialogue = materialRequest
    ? [MATERIAL_DIALOGUES[variant][0], MATERIAL_DIALOGUES[variant][1], `${highlight}${MATERIAL_DIALOGUES[variant][2]}`]
    : STONE_DIALOGUES[variant]
  const reward = materialRequest ? ROWEN_MATERIAL_REWARD : ROWEN_REWARD
  const gift = receivedGift ?? rowen.gift
  const giftName = gift?.kind === 'auctionTicket' ? '경매권 1장'
    : gift ? `${CRAFTING_MATERIALS.find(item => item.id === gift.materialId)?.name ?? gift.materialId} ${gift.amount}개` : ''
  const advanceDialogue = () => {
    if (dialoguePage < 2) {
      setDialoguePage(page => Math.min(2, page + 1))
      return
    }
    requestIntroViewed.current = true
    setView('request')
  }

  const receiveGift = () => {
    if (!rowen.gift) return
    const pendingGift = rowen.gift
    const result = claimGift()
    if (!result.ok) {
      setError(result.reason === 'storage' ? '선물을 저장하지 못했어요. 다시 시도해 주세요.' : '받을 선물이 없어요.')
      return
    }
    setReceivedGift(pendingGift)
    setError('')
  }

  const deliver = (id: string) => {
    const previousCoins = useAppStore.getState().coins
    const result = completeRequest(id)
    if (!result.ok) {
      setError(result.reason === 'storage' ? '의뢰 완료를 저장하지 못했어요. 다시 시도해 주세요.' : '전달할 수 없는 물건이에요.')
      return
    }
    onReward(previousCoins, rewardRef.current)
    setError('')
    setCompletedReward(reward)
    setCompleted(true)
  }

  return <>
    {error && !open && <div role="alert" className="absolute bottom-4 left-4 right-4 z-[25] rounded-lg bg-[#291b25] p-3 text-sm text-[#ffb5a8]">{error}</div>}
    {open && view !== 'menu' && !request && !completed && !gift && <div className="absolute inset-0 z-[70] flex items-center justify-center bg-black/70 px-6" role="dialog" aria-modal="true" aria-labelledby="request-empty-title">
      <div className="w-full max-w-[320px] rounded-2xl border border-[#d6b77a88] bg-[#23182a] p-5 text-center text-[#ffe4b6]">
        <h2 id="request-empty-title" className="text-lg font-semibold">의뢰 우편</h2>
        <p className="mt-3 text-sm">아직 도착한 의뢰가 없어요.</p>
        <button type="button" onClick={() => setOpen(false)} className="mt-4 rounded-lg border border-[#d6b77a88] px-4 py-2 text-sm">확인</button>
      </div>
    </div>}
    <AnimatePresence>
    {open && (view === 'menu' || request || completed || gift) && <motion.div key="rowen-visit" className="rowen-visit-overlay" role="dialog" aria-modal="true" aria-labelledby="rowen-visit-title"
      onClick={view === 'dialogue' ? advanceDialogue : undefined}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reducedMotion ? 0 : .3 }}>
      <motion.header className="rowen-visit-header"
        initial={{ opacity: 0, scale: reducedMotion ? 1 : .9 }} animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: reducedMotion ? 1 : .9 }} transition={{ duration: reducedMotion ? 0 : .3 }}>
        <h2 id="rowen-visit-title">{view === 'menu' ? '로웬의 우편' : view === 'gift' ? '로웬의 선물' : '로웬의 부탁'}</h2>
        {view === 'gift' && gift && <p className="rowen-visit-reward">
          <img src={`${import.meta.env.BASE_URL}${gift.kind === 'auctionTicket' ? 'assets/particle/ticket.png' : `assets/item/it/it_${gift.materialId}.png`}`} alt="" draggable={false} />
          <span>{giftName}{receivedGift && ' 획득'}</span>
        </p>}
        {view !== 'menu' && view !== 'gift' && <p ref={rewardRef} className="rowen-visit-reward">
          {!completed && <span>보상</span>}
          <img src={`${import.meta.env.BASE_URL}assets/particle/money.png`} alt="골드" draggable={false} />
          <span>{completed ? completedReward : reward}{completed && ' 획득'}</span>
          {completed && <AppraiserAffinityHearts affinity={affinity} showPercent={false} className="rowen-visit-affinity" />}
        </p>}
      </motion.header>
      <motion.section className="rowen-visit-stage"
        initial={{ opacity: 0, scale: reducedMotion ? 1 : .85 }} animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: reducedMotion ? 1 : .85 }} transition={{ duration: reducedMotion ? 0 : .3 }}>
        {!completed && <button type="button" className="rowen-visit-close" aria-label="닫기" onClick={event => { event.stopPropagation(); setOpen(false); setError('') }}>×</button>}
        <span role="img" aria-label="로웬" className="rowen-visit-portrait">
          <span className="bidder-idle-sprite h-full w-full" style={{ backgroundImage: `url("${import.meta.env.BASE_URL}${ROWEN.portrait}")` }} />
        </span>
        <img src={`${import.meta.env.BASE_URL}assets/background/event_back.png`} alt="" className="rowen-visit-background" draggable={false} />
        <strong className="rowen-visit-name">{ROWEN.name}</strong>
        {view === 'menu' && <div className="rowen-visit-menu">
          <button type="button" onClick={() => setView(requestIntroViewed.current ? 'request' : 'dialogue')} disabled={!request}>
            {request && <span className="rowen-visit-menu-badge" role="img" aria-label="새 부탁">!</span>}
            로웬의 부탁{!request && <small>진행 중인 부탁 없음</small>}
          </button>
          {rowen.gift && <button type="button" onClick={() => setView('gift')}>
            <span className="rowen-visit-menu-badge" role="img" aria-label="새 선물">!</span>
            로웬의 선물
          </button>}
          <button type="button" onClick={onOpenMailbox}>
            {hasUnreadMail && <span className="rowen-visit-menu-badge" role="img" aria-label="새 답장">!</span>}
            우편함 확인{!hasArrivedMail && <small>답장 온 편지 없음</small>}
          </button>
        </div>}
        <div className="rowen-visit-dialogue">
          {view === 'menu' ? <RowenDialogueLine key="menu" text="“안녕하세요! 무엇을 도와드릴까요?”" />
            : view === 'gift' ? <><RowenDialogueLine key={receivedGift ? 'received-gift' : 'gift'}
              text={receivedGift ? '“마음에 들었으면 좋겠어요. 다음에 또 만나요!”' : `“늘 도와주셔서 고마워요. ${giftName}, 선물로 준비했어요.”`} />
              {error && <p role="alert" className="mt-1 text-xs text-[#8b221d]">{error}</p>}</>
            : completed ? <RowenDialogueLine key="completed" text={COMPLETED_DIALOGUE} />
            : view === 'request' && request ? <div className="rowen-visit-request">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] font-bold">
                {stoneRequest ? <span className="inline-flex items-center gap-1">
                  <span className="h-5 w-5 shrink-0"><FramePreferenceIcon frame={stoneRequest.frame} /></span>
                  {STONE_FRAMES[stoneRequest.frame].name} 마법석 1개
                </span> : materialRequest && <span className="inline-flex items-center gap-1">
                  <img className="h-5 w-5 shrink-0 object-contain" src={`${import.meta.env.BASE_URL}assets/item/it/it_${materialRequest.materialId}.png`} alt="" />
                  {materialName} {materialRequest.amount}개
                </span>}
              </div>
              <div className="rowen-visit-items">
                {materialRequest ? <p className="text-sm">보유 {materialCount}개{materialCount < materialRequest.amount && ' · 재료가 부족해요.'}</p>
                  : matchingItems.length ? matchingItems.map(item => <button key={item.id} type="button" onClick={() => setSelectedItemId(item.id)}
                  aria-pressed={selectedItemId === item.id}
                  className={`flex w-full items-center gap-2 rounded-lg border px-2 py-1 text-left text-sm ${selectedItemId === item.id ? 'border-[#744522] bg-[#f7deb0]' : 'border-[#956b4a] bg-[#f2d3a8]'}`}>
                  <CraftedItemIcon materialIds={item.craftedMaterialIds} modifierMaterialId={item.modifierMaterialId} liquidSnapshot={item.liquidSnapshot}
                    frame={item.frame} runeBoard={item.runeBoard} ornamentPosition={item.ornamentPosition} glowType={item.glowType}
                    glowPoints={item.glowPoints} className="h-8 w-8 shrink-0" />
                  <span>{item.name}<span className="block text-xs text-[#79543d]">{SPIRIT_RARITY_TOKENS[item.rarity ?? 'common'].ko}</span></span>
                </button>) : <p className="text-sm">가방에 맞는 마법석이 없어요. 제작한 뒤 다시 찾아주세요.</p>}
              </div>
              {error && <p role="alert" className="mt-1 text-xs text-[#8b221d]">{error}</p>}
            </div>
              : <RowenDialogueLine key={dialoguePage} text={dialogue[dialoguePage]}
                highlightedPrefix={dialoguePage === 2 ? (materialRequest ? highlight : dialogue[2].slice(0, dialogue[2].indexOf('’') + 1)) : ''} />}
          {!completed && view === 'dialogue' && (dialoguePage < 2
              ? <button type="button" className="rowen-visit-next" aria-label="다음 대사" onClick={event => { event.stopPropagation(); advanceDialogue() }}><span aria-hidden="true">&gt;</span></button>
              : <button type="button" className="rowen-visit-next" aria-label="의뢰 확인" onClick={event => { event.stopPropagation(); advanceDialogue() }}><span aria-hidden="true">&gt;</span></button>)}
        </div>
        <div className="rowen-visit-actions">
          {view === 'gift' ? <button type="button" onClick={receivedGift ? () => setOpen(false) : receiveGift}>{receivedGift ? '확인' : '선물 받기'}</button>
            : completed
            ? <button type="button" onClick={() => setOpen(false)}>확인</button>
            : view === 'request' && materialRequest ? <button type="button" disabled={materialCount < materialRequest.amount}
              onClick={() => deliver(materialRequest.materialId)}>재료 {materialRequest.amount}개 전달</button>
              : view === 'request' && selectedItemId && <button type="button" onClick={() => deliver(selectedItemId)}>선택한 마법석 전달</button>}
        </div>
      </motion.section>
    </motion.div>}
    </AnimatePresence>
  </>
}
