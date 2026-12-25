import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import useAppStore from '../lib/store'
import { STONE_FRAMES } from '../data/itemCrafting'
import { ROWEN, ROWEN_REWARD } from '../data/rowen'
import { SPIRIT_RARITY_TOKENS } from '../data/rarity'
import CraftedItemIcon from './CraftedItemIcon'
import { FramePreferenceIcon } from './StoneAppraisalCard'
import './BidderIdleSprite.css'
import './RowenVisit.css'

const REQUEST_HIGHLIGHT = '‘손바닥 안에서 은은하게 빛나는 돌’'
const DIALOGUE = [
  '“저도 하나 부탁드려도 될까요?',
  '밤에는 봉투에 적힌 주소가 잘 안 보여서요.',
  `${REQUEST_HIGHLIGHT}이면 좋겠어요.”`,
]
const COMPLETED_DIALOGUE = '“고맙습니다! 밤길에 소중히 쓸게요.”'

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

export default function RowenVisit({ open, setOpen, entry, hasArrivedMail, hasUnreadMail, onAutoVisit, onOpenMailbox, onReward }: {
  open: boolean
  setOpen: (open: boolean) => void
  entry: 'menu' | 'event'
  hasArrivedMail: boolean
  hasUnreadMail: boolean
  onAutoVisit: () => void
  onOpenMailbox: () => void
  onReward: (from: number, source: HTMLElement | null) => void
}) {
  const reducedMotion = useReducedMotion()
  const rewardRef = useRef<HTMLParagraphElement>(null)
  const rowen = useAppStore(state => state.rowen)
  const inventory = useAppStore(state => state.inventory)
  const craftedItems = useAppStore(state => state.craftedItems)
  const auction = useAppStore(state => state.auction)
  const tutorialCompleted = useAppStore(state => state.tutorialCompleted)
  const showLevelUpPopup = useAppStore(state => state.showLevelUpPopup)
  const tryVisit = useAppStore(state => state.tryRowenVisit)
  const rowenNoticePending = useAppStore(state => state.rowenNoticePending)
  const acknowledgeVisit = useAppStore(state => state.acknowledgeRowenVisit)
  const completeRequest = useAppStore(state => state.completeRowenRequest)
  const attempted = useRef(false)
  const [completed, setCompleted] = useState(false)
  const [view, setView] = useState<'menu' | 'dialogue' | 'request'>('dialogue')
  const [dialoguePage, setDialoguePage] = useState(0)
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setCompleted(false)
    setView(entry === 'menu' ? 'menu' : 'dialogue')
    setDialoguePage(0)
    setSelectedItemId(null)
    setError('')
  }, [open, entry])

  useEffect(() => {
    if (attempted.current || !tutorialCompleted || showLevelUpPopup) return
    attempted.current = true
    const result = tryVisit()
    if (!result.ok) setError('로웬의 방문을 저장하지 못했어요. 다음에 다시 시도해 주세요.')
  }, [showLevelUpPopup, tryVisit, tutorialCompleted])

  useEffect(() => {
    if (!rowenNoticePending || !tutorialCompleted || showLevelUpPopup) return
    if (!acknowledgeVisit().ok) {
      setError('로웬의 방문을 저장하지 못했어요. 다음에 다시 시도해 주세요.')
      return
    }
    onAutoVisit()
  }, [rowenNoticePending, tutorialCompleted, showLevelUpPopup, acknowledgeVisit, onAutoVisit])

  const request = rowen.request
  const matchingItems = request ? Object.values(craftedItems).filter(item =>
    (inventory[item.id] ?? 0) > 0 && (item.frame ?? 'classic') === request.frame
    && !(auction.active?.status === 'pending' && auction.active.itemId === item.id)) : []

  const deliver = (id: string) => {
    const previousCoins = useAppStore.getState().coins
    const result = completeRequest(id)
    if (!result.ok) {
      setError(result.reason === 'storage' ? '의뢰 완료를 저장하지 못했어요. 다시 시도해 주세요.' : '전달할 수 없는 마법석이에요.')
      return
    }
    onReward(previousCoins, rewardRef.current)
    setError('')
    setCompleted(true)
  }

  return <>
    {error && !open && <div role="alert" className="absolute bottom-4 left-4 right-4 z-[25] rounded-lg bg-[#291b25] p-3 text-sm text-[#ffb5a8]">{error}</div>}
    {open && view !== 'menu' && !request && !completed && <div className="absolute inset-0 z-[70] flex items-center justify-center bg-black/70 px-6" role="dialog" aria-modal="true" aria-labelledby="request-empty-title">
      <div className="w-full max-w-[320px] rounded-2xl border border-[#d6b77a88] bg-[#23182a] p-5 text-center text-[#ffe4b6]">
        <h2 id="request-empty-title" className="text-lg font-semibold">의뢰 우편</h2>
        <p className="mt-3 text-sm">아직 도착한 의뢰가 없어요.</p>
        <button type="button" onClick={() => setOpen(false)} className="mt-4 rounded-lg border border-[#d6b77a88] px-4 py-2 text-sm">확인</button>
      </div>
    </div>}
    <AnimatePresence>
    {open && (view === 'menu' || request || completed) && <motion.div key="rowen-visit" className="rowen-visit-overlay" role="dialog" aria-modal="true" aria-labelledby="rowen-visit-title"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reducedMotion ? 0 : .3 }}>
      <motion.header className="rowen-visit-header"
        initial={{ opacity: 0, scale: reducedMotion ? 1 : .9 }} animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: reducedMotion ? 1 : .9 }} transition={{ duration: reducedMotion ? 0 : .3 }}>
        <h2 id="rowen-visit-title">{view === 'menu' ? '로웬의 우편' : '로웬의 부탁'}</h2>
        {view !== 'menu' && <p ref={rewardRef} className="rowen-visit-reward">
          {!completed && <span>보상</span>}
          <img src={`${import.meta.env.BASE_URL}assets/particle/money.png`} alt="" draggable={false} />
          <span>{ROWEN_REWARD}G{completed && ' 획득'}</span>
        </p>}
      </motion.header>
      <motion.section className="rowen-visit-stage"
        initial={{ opacity: 0, scale: reducedMotion ? 1 : .85 }} animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: reducedMotion ? 1 : .85 }} transition={{ duration: reducedMotion ? 0 : .3 }}>
        {!completed && <button type="button" className="rowen-visit-close" aria-label="닫기" onClick={() => { setOpen(false); setError('') }}>×</button>}
        <span role="img" aria-label="로웬" className="rowen-visit-portrait">
          <span className="bidder-idle-sprite h-full w-full" style={{ backgroundImage: `url("${import.meta.env.BASE_URL}${ROWEN.portrait}")` }} />
        </span>
        <img src={`${import.meta.env.BASE_URL}assets/background/event_back.png`} alt="" className="rowen-visit-background" draggable={false} />
        <strong className="rowen-visit-name">{ROWEN.name}</strong>
        {view === 'menu' && <div className="rowen-visit-menu">
          <button type="button" onClick={() => setView('dialogue')} disabled={!request}>
            {request && <span className="rowen-visit-menu-badge" role="img" aria-label="새 부탁">!</span>}
            로웬의 부탁{!request && <small>진행 중인 부탁 없음</small>}
          </button>
          <button type="button" onClick={onOpenMailbox}>
            {hasUnreadMail && <span className="rowen-visit-menu-badge" role="img" aria-label="새 답장">!</span>}
            우편함 확인{!hasArrivedMail && <small>답장 온 편지 없음</small>}
          </button>
        </div>}
        <div className="rowen-visit-dialogue">
          {view === 'menu' ? <RowenDialogueLine key="menu" text="“안녕하세요! 무엇을 도와드릴까요?”" />
            : completed ? <RowenDialogueLine key="completed" text={COMPLETED_DIALOGUE} />
            : view === 'request' && request ? <div className="rowen-visit-request">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] font-bold">
                <span className="inline-flex items-center gap-1">
                  <span className="h-5 w-5 shrink-0"><FramePreferenceIcon frame={request.frame} /></span>
                  {STONE_FRAMES[request.frame].name} 마법석 1개
                </span>
              </div>
              <div className="rowen-visit-items">
                {matchingItems.length ? matchingItems.map(item => <button key={item.id} type="button" onClick={() => setSelectedItemId(item.id)}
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
              : <RowenDialogueLine key={dialoguePage} text={DIALOGUE[dialoguePage]}
                highlightedPrefix={dialoguePage === 2 ? REQUEST_HIGHLIGHT : ''} />}
          {!completed && view === 'dialogue' && (dialoguePage < 2
            ? <button type="button" className="rowen-visit-next" aria-label="다음 대사" onClick={() => setDialoguePage(page => page + 1)}><span aria-hidden="true">&gt;</span></button>
            : <button type="button" className="rowen-visit-next" aria-label="의뢰 확인" onClick={() => setView('request')}><span aria-hidden="true">&gt;</span></button>)}
        </div>
        <div className="rowen-visit-actions">
          {completed
            ? <button type="button" onClick={() => setOpen(false)}>확인</button>
            : view === 'request' && selectedItemId && <button type="button" onClick={() => deliver(selectedItemId)}>선택한 마법석 전달</button>}
        </div>
      </motion.section>
    </motion.div>}
    </AnimatePresence>
  </>
}
