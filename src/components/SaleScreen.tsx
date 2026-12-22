import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { animate, AnimatePresence, motion } from 'framer-motion'
import { STONE_FRAMES } from '../data/itemCrafting'
import type { CraftedItemDef, StoneFrame } from '../data/itemCrafting'
import { SPIRIT_RARITY_TOKENS } from '../data/rarity'
import { BUYERS, getAppraisal, getBuyerBaseOffer, getBuyerProposal, TRADE_SETTINGS } from '../data/trade'
import type { BuyerFeature, BuyerId } from '../data/trade'
import { playCoinSound } from '../lib/coinSound'
import { playGoldSound } from '../lib/goldSound'
import { playStoneDropSound } from '../lib/stoneDropSound'
import { RUNE_EFFECT_NAMES } from '../lib/runeBoard'
import useAppStore, { getTodayLocalKey } from '../lib/store'
import CraftedItemIcon from './CraftedItemIcon'
import { RUNE_SYMBOL_PATHS, RUNE_SYMBOL_SCALE } from './runeSymbols'
import TopBar from './TopBar'
import './SaleScreen.css'

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`
type Expression = 'idle' | 'focus' | 'interest' | 'thinking' | 'accepted' | 'rejected'
type Reaction = { expression: Expression; speech: string; tone: 'neutral' | 'positive' | 'negative' }
type StoneDrag = { id: string; pointerId: number; startX: number; startY: number; moved: boolean; size: number; iconX: number; iconY: number }
type DragVisual = { id: string; x: number; y: number; size: number; overTarget: boolean }
type FlightVisual = { id: string; x: number; y: number; size: number; targetX: number; targetY: number; targetSize: number }
const expressionNames: Record<Expression, string> = {
  idle: '기본', focus: '감정 집중', interest: '흥미', thinking: '고민', accepted: '수락', rejected: '정중한 거절',
}
const preferences: Record<BuyerId, string> = {
  serena: '광채 각인을 좋아해요.',
  edwin: '육각형 틀을 좋아해요.',
}

function appraisalReaction(buyer: BuyerId, feature: BuyerFeature | null, matched: boolean, item?: CraftedItemDef): Reaction {
  if (!feature) return { expression: 'focus', speech: buyer === 'serena'
    ? '은은하게 빛나는 돌을 찾고 있어요.' : '육각형 틀과 정교한 세공을 눈여겨봅니다.', tone: 'neutral' }
  if (!matched) return {
    expression: 'focus',
    speech: feature === 'frame'
      ? buyer === 'serena' ? '저는 틀보다 각인을 더 눈여겨봐요.'
        : `${STONE_FRAMES[item?.frame ?? 'classic'].name} 틀은 제가 찾던 모양이 아니에요.`
      : buyer === 'edwin' ? '각인보다 틀과 세공을 더 눈여겨봅니다.'
        : '이 각인은 제가 찾던 문양이 아니에요.',
    tone: 'negative',
  }
  return {
    expression: 'interest',
    speech: feature === 'engraving' ? '이 문양이면 찾던 돌에 가깝네요.' : '이 틀이면 찾던 돌에 가깝네요.',
    tone: 'positive',
  }
}

function CoinAmount({ amount, prefix = '' }: { amount: number; prefix?: string }) {
  return <span className="sale-coin" aria-label={`${prefix}${amount.toLocaleString()}코인`}>
    <img src={asset('assets/particle/money.png')} alt="" draggable={false} />
    <span aria-hidden="true">{prefix}{amount.toLocaleString()}</span>
  </span>
}

function StoneIcon({ item, className }: { item: CraftedItemDef; className: string }) {
  return <CraftedItemIcon materialIds={item.craftedMaterialIds} modifierMaterialId={item.modifierMaterialId}
    liquidSnapshot={item.liquidSnapshot} frame={item.frame} runeBoard={item.runeBoard} className={className} />
}

function FramePreferenceIcon({ frame }: { frame: StoneFrame }) {
  const paths: Record<StoneFrame, string> = {
    classic: 'M7 3H17L22 12L17 21H7L2 12Z',
    rounded: 'M6 3H18Q21 3 21 6V18Q21 21 18 21H6Q3 21 3 18V6Q3 3 6 3Z',
    circle: 'M12 2L22 12L12 22L2 12Z',
  }
  return <svg className="sale-frame-icon" viewBox="0 0 24 24" aria-hidden="true">
    <path d={paths[frame]} />
  </svg>
}

export default function SaleScreen() {
  const inventory = useAppStore(state => state.inventory)
  const craftedItems = useAppStore(state => state.craftedItems)
  const auction = useAppStore(state => state.auction)
  const buyerId = useAppStore(state => state.buyerId)
  const saleRejections = useAppStore(state => state.saleRejections)
  const selectedId = useAppStore(state => state.tradeItemId)
  const setSelectedId = useAppStore(state => state.setTradeItemId)
  const returnFromTrade = useAppStore(state => state.returnFromTrade)
  const visitMarket = useAppStore(state => state.visitMarket)
  const [ready, setReady] = useState(false)
  const [marketError, setMarketError] = useState('')
  const [reaction, setReaction] = useState<Reaction>({ expression: 'idle', speech: preferences[buyerId], tone: 'neutral' })
  const [toast, setToast] = useState<{ price: number } | null>(null)
  const [coinGain, setCoinGain] = useState<{ id: number; from: number; to: number } | null>(null)
  const [page, setPage] = useState(0)
  const [todayKey, setTodayKey] = useState(getTodayLocalKey)
  const [dragVisual, setDragVisual] = useState<DragVisual | null>(null)
  const [flightVisual, setFlightVisual] = useState<FlightVisual | null>(null)
  const visited = useRef(false)
  const dropTargetRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<StoneDrag | null>(null)
  const flying = useRef(false)
  const lastPlacedId = useRef<string | null>(null)

  useEffect(() => {
    if (visited.current) return
    visited.current = true
    const result = visitMarket()
    if (result.ok) setReady(true)
    else setMarketError('장터 방문을 저장하지 못했어요. 다시 방문해 주세요.')
  }, [visitMarket])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3000)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    let timer: number
    const refreshDay = () => {
      setTodayKey(getTodayLocalKey())
      window.clearTimeout(timer)
      const next = new Date()
      next.setHours(24, 0, 0, 0)
      timer = window.setTimeout(refreshDay, Math.max(100, next.getTime() - Date.now() + 100))
    }
    refreshDay()
    window.addEventListener('focus', refreshDay)
    document.addEventListener('visibilitychange', refreshDay)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', refreshDay)
      document.removeEventListener('visibilitychange', refreshDay)
    }
  }, [])

  const isRejectedToday = (id: string) => saleRejections.dayKey === todayKey && saleRejections.itemIds.includes(id)
  const stones = useMemo(() => Object.entries(craftedItems).filter(([id, item]) =>
    Boolean(item.liquidSnapshot) && (inventory[id] ?? 0) > 0
    && !(auction.active?.status === 'pending' && auction.active.itemId === id)), [craftedItems, inventory, auction.active])
  const selected = stones.find(([id]) => id === selectedId)
  const selectedAvailable = Boolean(selected)
  const pageCount = Math.max(1, Math.ceil(stones.length / 3))
  const currentPage = Math.min(page, pageCount - 1)
  const visibleStones = stones.slice(currentPage * 3, currentPage * 3 + 3)

  useEffect(() => {
    if (!selectedId || !selectedAvailable) {
      lastPlacedId.current = null
      return
    }
    if (lastPlacedId.current === selectedId) return
    lastPlacedId.current = selectedId
    playStoneDropSound()
  }, [selectedId, selectedAvailable])

  useEffect(() => {
    if (page >= pageCount) setPage(pageCount - 1)
  }, [page, pageCount])

  useEffect(() => {
    if (!selectedId) return
    const index = stones.findIndex(([id]) => id === selectedId)
    if (index >= 0) setPage(Math.floor(index / 3))
  }, [selectedId, stones])

  const isOverTarget = (x: number, y: number) => {
    const rect = dropTargetRef.current?.getBoundingClientRect()
    return Boolean(rect && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom)
  }
  const startStoneDrag = (event: PointerEvent<HTMLButtonElement>, id: string) => {
    if (!event.isPrimary || event.button !== 0 || flying.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const icon = event.currentTarget.querySelector('.sale-bag-icon')?.getBoundingClientRect()
    dragRef.current = {
      id, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
      moved: false, size: icon?.width ?? 64, iconX: icon ? icon.left + icon.width / 2 : event.clientX,
      iconY: icon ? icon.top + icon.height / 2 : event.clientY,
    }
  }
  const placeStone = (id: string, x: number, y: number, size: number) => {
    if (flying.current || id === selectedId) return
    const target = dropTargetRef.current?.getBoundingClientRect()
    const counter = dropTargetRef.current?.parentElement
    if (!target || !counter) {
      setSelectedId(id)
      return
    }
    const scale = counter.getBoundingClientRect().width / counter.offsetWidth
    flying.current = true
    setFlightVisual({
      id, x, y, size, targetX: target.left + target.width / 2,
      targetY: target.top + target.height * (0.088 / 0.19),
      targetSize: Math.min(counter.offsetWidth * 0.25, 110) * scale,
    })
  }
  const moveStoneDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) <= 6) return
    drag.moved = true
    setDragVisual({ id: drag.id, x: event.clientX, y: event.clientY, size: drag.size, overTarget: isOverTarget(event.clientX, event.clientY) })
  }
  const endStoneDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    if (event.type === 'pointerup') {
      if (!drag.moved) placeStone(drag.id, drag.iconX, drag.iconY, drag.size)
      else if (isOverTarget(event.clientX, event.clientY)) setSelectedId(drag.id)
    }
    dragRef.current = null
    setDragVisual(null)
  }

  return <div className="sale-screen">
    <img className="sale-background" src={asset('assets/background/sell_back.png')} alt="" draggable={false} data-screen-editor-background />
    <TopBar title="마법석 감정" onBack={returnFromTrade} coinGain={coinGain} />
    <main className="sale-layout">
      <section className="sale-meeting" aria-label="감정사">
        <div className={`sale-appraiser is-${buyerId} is-${reaction.expression}`} role="img"
          aria-label={`${BUYERS[buyerId].name} 표정: ${expressionNames[reaction.expression]}`}>
          <span className="sale-appraiser-portrait"
            style={{ backgroundImage: `url("${asset(reaction.expression === 'idle'
              ? BUYERS[buyerId].idlePortrait : BUYERS[buyerId].portrait)}")` }} />
        </div>
        <div className={`sale-speech is-${reaction.tone}`} role="status">
          <svg className="sale-speech-tail" viewBox="0 0 24 12" aria-hidden="true">
            <path d="M1 11 L12 1 L23 11" />
          </svg>
          <div className="sale-speech-body">
            <strong className="sale-appraiser-name">{BUYERS[buyerId].name}</strong>
            <span className="sale-speech-accessible">{reaction.speech}</span>
            <span key={reaction.speech} aria-hidden="true">
              {Array.from(reaction.speech, (character, index) => {
                const isFrame = reaction.speech === preferences.edwin && index === 0
                const isEffect = reaction.speech === preferences.serena && index === 0
                const delay = { animationDelay: `${index * 28}ms` }
                return <span key={index} className={isFrame || isEffect ? 'sale-speech-preference-start' : undefined}>
                  {(isFrame || isEffect) && <span className="sale-speech-icon sale-speech-character" style={delay}>
                    {isFrame ? <FramePreferenceIcon frame={BUYERS.edwin.preferredFrame} />
                      : <svg className="sale-rune-icon" data-effect={BUYERS.serena.preferredEffect} viewBox="-30 -32 60 64" aria-hidden="true">
                        <path d={RUNE_SYMBOL_PATHS[BUYERS.serena.preferredEffect]}
                          transform={`scale(${RUNE_SYMBOL_SCALE[BUYERS.serena.preferredEffect]})`} fillRule="evenodd" />
                      </svg>}
                  </span>}
                  <span className="sale-speech-character" style={delay}>{character}</span>
                </span>
              })}
            </span>
          </div>
        </div>
      </section>

      <section className="sale-counter" aria-label="감정대">
        {marketError && <p className="sale-error" role="alert">{marketError}</p>}
        <div ref={dropTargetRef} className={`sale-drop-zone ${dragVisual?.overTarget ? 'is-target' : ''}`} aria-hidden />
        {selected ? <>
          <SaleOffer key={selected[0]} id={selected[0]} item={selected[1]} buyer={buyerId} ready={ready}
          locked={isRejectedToday(selected[0])}
          onReaction={setReaction}
          onSold={(price, previousCoins) => {
            playCoinSound()
            const currentCoins = useAppStore.getState().coins
            setCoinGain(previous => ({ id: (previous?.id ?? 0) + 1, from: previousCoins, to: currentCoins }))
            setToast({ price })
            setReaction({ expression: 'accepted', speech: '고마워요! 좋은 마법석이네요.', tone: 'positive' })
            setSelectedId(null)
          }}
          onRetry={() => { setSelectedId(null); setReaction({ expression: 'idle', speech: preferences[buyerId], tone: 'neutral' }) }} />
          </>
          : <div className="sale-counter-empty">
            <span>{stones.length ? '✦ 마법석을 올려주세요 ✦' : '판매할 마법석이 없어요'}</span>
          </div>}
      </section>

      <section className="sale-bag" aria-label="내 마법석 가방">
        {stones.length > 1 && <button type="button" className="sale-page-arrow is-previous" aria-label="이전 마법석" disabled={currentPage === 0}
          onClick={() => setPage(currentPage - 1)} />}
        <div className={`sale-bag-items ${visibleStones.length === 1 ? 'is-single' : ''}`}>
          {visibleStones.map(([id, item]) => {
            const locked = isRejectedToday(id)
            return <button key={id} type="button" aria-pressed={selectedId === id}
              disabled={locked} aria-label={locked ? `${item.name}, 판매 제한 중` : undefined}
              data-suppress-tap-sfx="true" draggable={false}
              className={`sale-bag-item ${dragVisual?.id === id ? 'is-dragging' : ''}`}
              onPointerDown={event => startStoneDrag(event, id)} onPointerMove={moveStoneDrag}
              onPointerUp={endStoneDrag} onPointerCancel={endStoneDrag} onLostPointerCapture={endStoneDrag}
              onClick={event => {
                if (event.detail !== 0) return
                const icon = event.currentTarget.querySelector('.sale-bag-icon')?.getBoundingClientRect()
                if (icon) placeStone(id, icon.left + icon.width / 2, icon.top + icon.height / 2, icon.width)
                else setSelectedId(id)
              }}>
              <span className="sale-bag-icon">
                <StoneIcon item={item} className="h-[64px] w-[64px]" />
              </span>
              <span className="sale-bag-name">{item.name}</span>
              {locked && <span className="sale-bag-locked">판매 제한 중</span>}
            </button>
          })}
        </div>
        {stones.length > 1 && <button type="button" className="sale-page-arrow" aria-label="다음 마법석" disabled={currentPage >= pageCount - 1}
          onClick={() => setPage(currentPage + 1)} />}
        {stones.length > 1 && <span className="sale-page-number" aria-live="polite">{currentPage + 1} / {pageCount}</span>}
      </section>
    </main>
    {dragVisual && craftedItems[dragVisual.id] && createPortal(
      <div className="sale-drag-stone" aria-hidden style={{ left: dragVisual.x, top: dragVisual.y, width: dragVisual.size }}>
        <StoneIcon item={craftedItems[dragVisual.id]} className="h-full w-full" />
      </div>, document.body,
    )}
    {flightVisual && craftedItems[flightVisual.id] && createPortal(
      <motion.div className="sale-drag-stone" aria-hidden
        initial={{ left: flightVisual.x, top: flightVisual.y, width: flightVisual.size }}
        animate={{ left: flightVisual.targetX, top: flightVisual.targetY, width: flightVisual.targetSize }}
        transition={{ duration: 0.38, ease: 'easeInOut' }}
        onAnimationComplete={() => { flying.current = false; setFlightVisual(null); setSelectedId(flightVisual.id) }}>
        <StoneIcon item={craftedItems[flightVisual.id]} className="h-full w-full" />
      </motion.div>, document.body,
    )}
    <AnimatePresence>
      {toast && <motion.div key="sale-toast" role="status" className="sale-toast"
        initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}>
        판매 완료 <CoinAmount amount={toast.price} prefix="+" />
      </motion.div>}
    </AnimatePresence>
  </div>
}

function SaleOffer({ id, item, buyer, ready, locked, onReaction, onSold, onRetry }: {
  id: string
  item: CraftedItemDef
  buyer: BuyerId
  ready: boolean
  locked: boolean
  onReaction: (reaction: Reaction) => void
  onSold: (price: number, previousCoins: number) => void
  onRetry: () => void
}) {
  const sellMagicStone = useAppStore(state => state.sellMagicStone)
  const submitSaleProposal = useAppStore(state => state.submitSaleProposal)
  const [feature, setFeature] = useState<BuyerFeature | null>(null)
  const [phase, setPhase] = useState<'negotiating' | 'thinking' | 'accepted' | 'rejected'>(locked ? 'rejected' : 'negotiating')
  const [haggleIncrement, setHaggleIncrement] = useState(0)
  const [displayedOffer, setDisplayedOffer] = useState(() => getBuyerBaseOffer(item, buyer))
  const [error, setError] = useState('')
  const committed = useRef(false)
  const proposed = useRef(false)
  const featureChosen = useRef(false)
  const wasLocked = useRef(locked)
  const incrementRef = useRef(haggleIncrement)
  const displayedOfferRef = useRef(displayedOffer)
  const timer = useRef<number | null>(null)
  const appraisal = getAppraisal(item)
  const proposal = getBuyerProposal(item, feature, haggleIncrement, buyer)
  const offer = phase === 'accepted' ? proposal.proposedOffer : proposal.currentOffer
  const displayedProposal = phase === 'accepted' ? proposal.proposedOffer : displayedOffer + haggleIncrement
  const rarity = item.rarity ?? 'common'
  const priceChanging = displayedOffer !== offer
  const frameName = STONE_FRAMES[item.frame ?? 'classic'].name
  const engravingNames = item.runeBoard?.effects.map(effect => RUNE_EFFECT_NAMES[effect]).join(' · ')
  const sliderProgress = (haggleIncrement - TRADE_SETTINGS.haggleMinIncrement)
    / (TRADE_SETTINGS.haggleMaxIncrement - TRADE_SETTINGS.haggleMinIncrement)

  useEffect(() => {
    onReaction(locked
      ? { expression: 'rejected', speech: '내일이나 새 감정사에게 다시 판매할 수 있어요.', tone: 'negative' }
      : appraisalReaction(buyer, null, false))
    return () => { if (timer.current !== null) window.clearTimeout(timer.current) }
  // The rejection is recorded before the thinking animation, so do not reset the reaction when it changes.
  }, [buyer, onReaction])

  useEffect(() => {
    if (wasLocked.current && !locked) {
      if (timer.current !== null) window.clearTimeout(timer.current)
      timer.current = null
      proposed.current = false
      featureChosen.current = false
      setFeature(null)
      setHaggleIncrement(0)
      setPhase('negotiating')
      setError('')
      onReaction(appraisalReaction(buyer, null, false))
    }
    wasLocked.current = locked
  }, [locked, buyer, onReaction])

  useEffect(() => {
    if (displayedOfferRef.current === offer) return
    if (offer < displayedOfferRef.current) playGoldSound('gold-down.mp3')
    const animation = animate(displayedOfferRef.current, offer, {
      duration: 0.55,
      ease: 'easeOut',
      onUpdate: value => {
        displayedOfferRef.current = Math.floor(value)
        setDisplayedOffer(displayedOfferRef.current)
      },
      onComplete: () => { displayedOfferRef.current = offer; setDisplayedOffer(offer) },
    })
    return () => animation.stop()
  }, [offer])

  const highlight = (value: BuyerFeature) => {
    if (featureChosen.current || phase !== 'negotiating') return
    featureChosen.current = true
    const matched = getBuyerProposal(item, value, haggleIncrement, buyer).matched
    setFeature(value)
    onReaction(appraisalReaction(buyer, value, matched, item))
    if (matched) {
      const sound = new Audio(asset('assets/sound/shine_0.mp3'))
      sound.volume = 0.8
      void sound.play().catch((error: unknown) => console.warn('감정 효과음을 재생하지 못했습니다.', error))
    }
  }

  const sell = () => {
    if (committed.current || priceChanging) return
    committed.current = true
    const previousCoins = useAppStore.getState().coins
    const result = sellMagicStone(id, offer)
    if (!result.ok) {
      committed.current = false
      playGoldSound('gold-down.mp3')
      setError(result.reason === 'storage' ? '판매를 저장하지 못했어요. 다시 시도해 주세요.'
        : result.reason === 'locked' ? '내일이나 새 감정사에게 다시 판매할 수 있어요.' : '마법석을 판매하지 못했어요. 다시 확인해 주세요.')
      return
    }
    onSold(result.price, previousCoins)
  }

  const haggle = () => {
    if (proposed.current || priceChanging || !ready || locked) return
    const result = submitSaleProposal(id, feature, haggleIncrement)
    if (!result.ok) {
      setError(result.reason === 'storage' ? '제안 결과를 저장하지 못했어요. 다시 시도해 주세요.'
        : result.reason === 'locked' ? '내일이나 새 감정사에게 다시 판매할 수 있어요.' : '제안을 처리하지 못했어요. 다시 확인해 주세요.')
      return
    }
    proposed.current = true
    setError('')
    setPhase('thinking')
    onReaction({ expression: 'thinking', speech: '잠시 생각해 볼게요.', tone: 'neutral' })
    timer.current = window.setTimeout(() => {
      if (!result.accepted) playGoldSound('gold-down.mp3')
      setPhase(result.accepted ? 'accepted' : 'rejected')
      onReaction(result.accepted
        ? { expression: 'accepted', speech: '좋아요! 그 가격에 살게요.', tone: 'positive' }
        : { expression: 'rejected', speech: '죄송해요, 그 가격은 어렵겠어요.\n마법석은 돌려드릴게요.', tone: 'negative' })
    }, 900)
  }

  return <>
  <div className="sale-placed-stone">
    <div className="sale-stone-landing"><StoneIcon item={item} className="h-full w-full" /></div>
    {phase === 'negotiating' && <>
      <button type="button" className={`sale-hotspot-frame ${feature === 'frame' && proposal.matched ? 'is-matched' : ''}`}
        aria-label={`${frameName} 틀 보여주기`} aria-pressed={feature === 'frame'} disabled={feature !== null}
        data-suppress-tap-sfx="true" onClick={() => highlight('frame')}>
        <span className="sale-frame-touch is-top" /><span className="sale-frame-touch is-right" />
        <span className="sale-frame-touch is-bottom" /><span className="sale-frame-touch is-left" />
        {feature === null && <span className="sale-feature-pulse" aria-hidden="true" />}
      </button>
      {engravingNames && <button type="button" className={`sale-hotspot-engraving ${feature === 'engraving' && proposal.matched ? 'is-matched' : ''}`}
        aria-label={`${engravingNames} 각인 보여주기`} aria-pressed={feature === 'engraving'} disabled={feature !== null}
        data-suppress-tap-sfx="true" onClick={() => highlight('engraving')}>
        {feature === null && <span className="sale-feature-pulse" aria-hidden="true" />}
      </button>}
      {feature === null && <img className="sale-feature-magnifier" src={asset('assets/particle/magnific-point.png')}
        alt="" aria-hidden="true" draggable={false} />}
    </>}
  </div>
  <div className="sale-offer">
    <div className="sale-stone-info">
      <div className="sale-stone-copy">
        <strong style={{ color: SPIRIT_RARITY_TOKENS[rarity].mainColor }}>{item.name}</strong>
        <div className="sale-stone-meta">
          <span className="sale-stone-rarity" style={{ color: SPIRIT_RARITY_TOKENS[rarity].mainColor }}>{SPIRIT_RARITY_TOKENS[rarity].ko}</span>
          <span className="sale-base-price" aria-label={`기본 감정가 ${appraisal.toLocaleString()}코인`}>감정가 <CoinAmount amount={appraisal} /></span>
        </div>
      </div>
      <div className="sale-offer-price">
        {phase === 'rejected' ? <span>거래 종료</span> : <>
          <span>제안가</span><CoinAmount amount={displayedProposal} />
          {proposal.matched && <span className="sale-offer-bonus">{feature === 'frame' ? `${frameName} 틀` : `${RUNE_EFFECT_NAMES[BUYERS.serena.preferredEffect]} 각인`} 우대 <CoinAmount amount={TRADE_SETTINGS.featureBonus} prefix="+" /></span>}
        </>}
      </div>
    </div>
    {error && <p className="sale-error" role="alert">{error}</p>}
  </div>
  <div className="sale-trade-controls">
    {phase === 'negotiating' && <div className="sale-haggle-control">
        <div className="sale-haggle-labels">
          <span>기본가 <CoinAmount amount={displayedOffer} /></span>
          <span>제안가 <CoinAmount amount={displayedProposal} /></span>
        </div>
        <div className="sale-haggle-range">
        <span className="sale-haggle-base-marker" aria-hidden="true" />
        <input type="range" min={TRADE_SETTINGS.haggleMinIncrement} max={TRADE_SETTINGS.haggleMaxIncrement}
          step={TRADE_SETTINGS.haggleIncrement} value={haggleIncrement} disabled={!ready || priceChanging}
          aria-label="제안 금액" aria-valuetext={`${displayedProposal.toLocaleString()}코인`}
          data-suppress-tap-sfx="true"
          style={{ '--sale-progress': `calc(${sliderProgress * 100}% + ${11 * (1 - 2 * sliderProgress)}px)` } as CSSProperties}
          onChange={event => {
            const value = event.currentTarget.valueAsNumber
            if (value === incrementRef.current) return
            incrementRef.current = value
            setHaggleIncrement(value)
            playGoldSound('gold-slide.mp3')
          }} />
        </div>
        <div className="sale-actions">
          <button type="button" disabled={!ready || priceChanging} onClick={haggle}>제안</button>
          <button type="button" className="sale-sell-action" disabled={!ready || priceChanging}
            data-suppress-tap-sfx="true" onClick={sell}><CoinAmount amount={displayedOffer} />에 판매</button>
        </div>
      </div>}
    {phase !== 'negotiating' && <div className="sale-actions">
      {phase === 'accepted' && <button type="button" className="sale-sell-action" disabled={!ready || priceChanging}
        data-suppress-tap-sfx="true" onClick={sell}><CoinAmount amount={displayedOffer} />에 판매</button>}
      {phase === 'rejected' && <button type="button" onClick={onRetry}>다시 고르기</button>}
    </div>}
    {phase === 'negotiating' && <p className="sale-proposal-warning">제안 수락 확률 50% · 거절 시 내일이나 새 감정사에게 재판매</p>}
    {phase === 'thinking' && <p className="sale-thinking" role="status">감정사가 고민하고 있어요…</p>}
    {phase === 'rejected' && <p className="sale-proposal-warning">내일이나 감정사 교체 후 재판매할 수 있어요</p>}
  </div>
  </>
}
