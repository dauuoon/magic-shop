import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { STONE_FRAMES } from '../data/itemCrafting'
import type { CraftedItemDef } from '../data/itemCrafting'
import { auctionGaugeMaximum, auctionMinimums, getAppraisal, participantMatches, TRADE_SETTINGS } from '../data/trade'
import type { AuctionParticipant } from '../data/trade'
import { RUNE_EFFECT_NAMES } from '../lib/runeBoard'
import { playStoneDropSound } from '../lib/stoneDropSound'
import useAppStore from '../lib/store'
import CraftedItemIcon from './CraftedItemIcon'
import TopBar from './TopBar'
import './AuctionScreen.css'

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`

function GoldAmount({ amount }: { amount: number }) {
  return <span className="auction-gold" aria-label={`${amount.toLocaleString()}코인`}>
    <img src={asset('assets/particle/money.png')} alt="" draggable={false} />
    <span aria-hidden="true">{amount.toLocaleString()}</span>
  </span>
}

function playAuctionSound(name: 'tap.mp3' | 'thud.mp3') {
  const sound = new Audio(asset(`assets/sound/${name}`))
  sound.volume = 0.65
  void sound.play().catch((error: unknown) => console.warn('경매 효과음을 재생하지 못했습니다.', error))
}

function Stone({ item, className }: { item: CraftedItemDef; className: string }) {
  return <CraftedItemIcon materialIds={item.craftedMaterialIds} modifierMaterialId={item.modifierMaterialId}
    liquidSnapshot={item.liquidSnapshot} frame={item.frame} runeBoard={item.runeBoard} className={className} />
}

function Portrait({ participant }: { participant: AuctionParticipant }) {
  const details = TRADE_SETTINGS.participants.find(candidate => candidate.id === participant.id)
  const image = participant.portrait ?? details?.portrait
  return <span className="auction-portrait">{image
    ? <img src={asset(`assets/character/auction/${image}`)} alt="" draggable={false}
      onError={() => console.error('입찰자 초상을 불러오지 못했습니다.', image)} />
    : participant.name.slice(0, 1)}</span>
}

export default function AuctionScreen() {
  const tradeItemId = useAppStore(s => s.tradeItemId)
  const setTradeItemId = useAppStore(s => s.setTradeItemId)
  const returnFromTrade = useAppStore(s => s.returnFromTrade)
  const inventory = useAppStore(s => s.inventory)
  const craftedItems = useAppStore(s => s.craftedItems)
  const auction = useAppStore(s => s.auction)
  const visitMarket = useAppStore(s => s.visitMarket)
  const startAuction = useAppStore(s => s.startAuction)
  const advanceAuction = useAppStore(s => s.advanceAuction)
  const callAuctionBid = useAppStore(s => s.callAuctionBid)
  const settleAuction = useAppStore(s => s.settleAuction)
  const dismissAuction = useAppStore(s => s.dismissAuction)
  const [marketReady, setMarketReady] = useState(false)
  const [notice, setNotice] = useState('')
  const [minimumId, setMinimumId] = useState<'low' | 'normal' | 'high'>('normal')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [speakerId, setSpeakerId] = useState<string | null>(null)
  const [pointerX, setPointerX] = useState(50)
  const [striking, setStriking] = useState(false)
  const [halted, setHalted] = useState(false)
  const [bidError, setBidError] = useState(false)
  const visited = useRef(false)
  const lastPlacedId = useRef<string | null>(null)
  const strikingRef = useRef(false)
  const strikeTimer = useRef<number | null>(null)
  const rosterRef = useRef<HTMLDivElement>(null)
  const bubbleRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    if (visited.current) return
    visited.current = true
    const result = visitMarket()
    if (result.ok) setMarketReady(true)
    else setNotice('시장 방문을 저장하지 못했습니다. 다시 방문해 주세요.')
  }, [visitMarket])

  const active = auction.active
  const available = Object.entries(craftedItems).filter(([id, item]) =>
    Boolean(item.liquidSnapshot) && (inventory[id] ?? 0) > 0
      && !(active?.status === 'pending' && active.itemId === id))
  const selected = tradeItemId ? available.find(([id]) => id === tradeItemId) : undefined
  const selectedId = selected?.[0] ?? null
  const item = active ? craftedItems[active.itemId] : selected?.[1]
  const participants: readonly AuctionParticipant[] = active?.participants ?? TRADE_SETTINGS.participants
  const bids = active?.bids ?? []
  const lastBid = bids[bids.length - 1]
  const leader = participants.find(participant => participant.id === lastBid?.participantId)
  const speaker = participants.find(participant => participant.id === speakerId)
  const appraisal = active?.appraisal ?? (item ? getAppraisal(item) : 0)
  const opening = active?.opening ?? Math.round(appraisal * TRADE_SETTINGS.openingMultiplier)
  const choices = auctionMinimums(appraisal)
  const minimum = active?.minimum ?? choices.find(choice => choice.id === minimumId)?.amount ?? 0
  const gaugeMaximum = active?.gaugeMaximum ?? auctionGaugeMaximum(appraisal, minimum, [...participants])
  const current = lastBid?.amount ?? 0
  const cleared = Boolean(lastBid) && current >= minimum
  const proposed = current < minimum ? Math.max(lastBid ? current + TRADE_SETTINGS.bidIncrement : opening, minimum) : current + TRADE_SETTINGS.bidIncrement

  useEffect(() => {
    if (active) return
    if (!selectedId) {
      lastPlacedId.current = null
      return
    }
    if (lastPlacedId.current === selectedId) return
    lastPlacedId.current = selectedId
    playStoneDropSound()
  }, [active, selectedId])

  useEffect(() => {
    if (!active || active.status !== 'pending' || active.phase !== 'live' || striking || halted || bidError) return
    const timer = window.setTimeout(() => {
      if (strikingRef.current) return
      const before = useAppStore.getState().auction.active?.bids.length
      const result = advanceAuction()
      if (!result.ok) { setBidError(true); setNotice(`입찰을 저장하지 못했습니다. (${result.reason})`) }
      else if (useAppStore.getState().auction.active?.bids.length !== before) playAuctionSound('tap.mp3')
    }, 850)
    return () => window.clearTimeout(timer)
  }, [active, advanceAuction, striking, halted, bidError])

  useEffect(() => {
    if (!lastBid) return
    setSpeakerId(lastBid.participantId)
    const track = rosterRef.current
    const button = Array.from(track?.querySelectorAll<HTMLButtonElement>('[data-bidder]') ?? [])
      .find(candidate => candidate.dataset.bidder === lastBid.participantId)
    if (track && button) {
      const trackRect = track.getBoundingClientRect()
      const buttonRect = button.getBoundingClientRect()
      if (buttonRect.left < trackRect.left || buttonRect.right > trackRect.right) {
        track.scrollBy({ left: buttonRect.left - trackRect.left - (trackRect.width - buttonRect.width) / 2, behavior: 'smooth' })
      }
    }
  }, [lastBid])

  useEffect(() => () => {
    if (strikeTimer.current !== null) window.clearTimeout(strikeTimer.current)
  }, [])

  const updatePointer = () => {
    const track = rosterRef.current
    const bubble = bubbleRef.current
    const button = Array.from(track?.querySelectorAll<HTMLButtonElement>('[data-bidder]') ?? [])
      .find(candidate => candidate.dataset.bidder === speakerId)
    if (!button || !bubble) return
    const bubbleRect = bubble.getBoundingClientRect()
    const buttonRect = button.getBoundingClientRect()
    setPointerX(Math.max(5, Math.min(95, ((buttonRect.left + buttonRect.width / 2 - bubbleRect.left) / bubbleRect.width) * 100)))
  }
  useEffect(updatePointer, [speakerId, active?.status])

  const start = () => {
    if (!selected) return
    const result = startAuction(selected[0], minimum)
    if (!result.ok) setNotice(`경매를 시작하지 못했습니다. (${result.reason})`)
    else { setNotice(''); setSpeakerId(null) }
  }
  const extraBid = () => {
    const result = callAuctionBid()
    if (!result.ok) setNotice(`추가 호가를 처리하지 못했습니다. (${result.reason})`)
    else {
      setNotice('')
      if (useAppStore.getState().auction.active?.extraBidOutcome === 'accepted') playAuctionSound('tap.mp3')
    }
  }
  const strike = () => {
    if (strikingRef.current) return
    strikingRef.current = true
    setHalted(true)
    setStriking(true)
    strikeTimer.current = window.setTimeout(() => {
      playAuctionSound('thud.mp3')
      const result = settleAuction()
      if (!result.ok) setNotice(`경매 정산을 저장하지 못했습니다. 다시 쳐 주세요. (${result.reason})`)
      strikingRef.current = false
      setStriking(false)
      strikeTimer.current = null
    }, 210)
  }
  const dismiss = () => {
    const result = dismissAuction()
    if (!result.ok) setNotice(`결과를 저장하지 못했습니다. (${result.reason})`)
    else { setNotice(''); setTradeItemId(null); setSpeakerId(null); setHalted(false); setBidError(false) }
  }
  const winner = active?.participants.find(participant => participant.id === active.result.winnerId)
  const canStrike = active?.status === 'pending' && (Boolean(lastBid) || active.phase === 'waiting')
  const speakerDetails = speaker && TRADE_SETTINGS.participants.find(candidate => candidate.id === speaker.id)
  const speech = active?.extraBidOutcome === 'none' ? '팻말을 든 사람이 없어요.'
    : speaker ? (item && participantMatches(item, speaker) ? speaker.line ?? speakerDetails?.line ?? '찾고 있던 마법석이에요.' : '이 마법석을 눈여겨보고 있어요.')
      : '마음에 드는 마법석을 골라 경매를 시작해 주세요.'
  const latestBids = participants.flatMap(participant => {
    const bid = [...bids].reverse().find(entry => entry.participantId === participant.id)
    return bid ? [{ participant, bid }] : []
  }).sort((a, b) => a.bid.amount - b.bid.amount)

  return <main className="auction-screen">
    <section className="auction-scene" aria-label="경매장" style={{ backgroundImage: `url("${asset('assets/background/auction_back.png')}")` }}>
      <TopBar title="마법석 경매" onBack={returnFromTrade} secondaryResource={<>경매권 {auction.tickets}</>} />
      <div className="auction-roster">
        <button type="button" className="auction-arrow" aria-label="이전 입찰자" onClick={() => rosterRef.current?.scrollBy({ left: -180, behavior: 'smooth' })}>‹</button>
        <div className="auction-roster-track" ref={rosterRef} onScroll={updatePointer} aria-label="입찰자 프로필">
          {participants.map(participant => <button key={participant.id} type="button" data-bidder={participant.id}
            className={`auction-bidder ${lastBid?.participantId === participant.id ? 'is-leading' : ''}`}
            onClick={() => setSpeakerId(participant.id)} aria-pressed={speakerId === participant.id}>
            <Portrait participant={participant} /><strong>{participant.name}</strong><small>{participant.preference}</small>
          </button>)}
        </div>
        <button type="button" className="auction-arrow" aria-label="다음 입찰자" onClick={() => rosterRef.current?.scrollBy({ left: 180, behavior: 'smooth' })}>›</button>
      </div>
      <p className={`auction-bubble ${speaker && active?.extraBidOutcome !== 'none' ? 'has-speaker' : ''}`} ref={bubbleRef}
        style={{ '--speaker-x': `${pointerX}%` } as CSSProperties} role="status">{speech}</p>
      {item && <div className="auction-lot"><Stone item={item} className="h-full w-full" /></div>}
      <button type="button" className={`auction-hammer ${striking ? 'is-striking' : ''}`} disabled={!canStrike || striking}
        onClick={strike} data-suppress-tap-sfx="true" aria-label="경매봉 치기">
        <img src={asset('assets/particle/aution_bong.png')} alt="" draggable={false} />
        <i className="auction-anvil" aria-hidden="true" />
      </button>
      {canStrike && !cleared && <p className="auction-hammer-warning">지금 마감하면 유찰</p>}
    </section>

    <section className={`auction-stage ${cleared ? 'is-cleared' : ''}`} aria-label="가격과 거래 조작">
      <div className="auction-price-header"><div><strong>최고 입찰가</strong><small>{leader?.name ?? '입찰 대기 중'}</small></div>
        <div className="auction-price"><b>{lastBid ? <GoldAmount amount={current} /> : '—'}</b>
          {lastBid && <small>{cleared ? '낙찰 가능' : <>기준까지 <GoldAmount amount={minimum - current} /></>}</small>}</div>
      </div>
      {item && <><div className="auction-gauge" aria-label="입찰자별 호가와 낙찰 기준선">
        <div className="auction-track"><span style={{ width: `${Math.min(100, current / gaugeMaximum * 100)}%` }} /></div>
        <div className="auction-threshold" style={{ left: `${minimum / gaugeMaximum * 100}%` }}><b>낙찰 기준 <GoldAmount amount={minimum} /></b></div>
        {latestBids.map(({ participant, bid }, index) => <div key={participant.id}
          className={`auction-marker ${participant.id === lastBid?.participantId ? 'is-leading' : ''}`}
          style={{ left: `${bid.amount / gaugeMaximum * 100}%`, bottom: `${15 + index % 2 * 29}px` }}>
          <Portrait participant={participant} />
        </div>)}
      </div>
      <div className="auction-gauge-labels"><span>시작가 <GoldAmount amount={opening} /></span><span>감정가 <GoldAmount amount={appraisal} /></span></div></>}
      <div className="auction-lotline">
        <div><strong>{item?.name ?? '출품할 마법석을 골라 주세요'}</strong>
          {item && <small>{STONE_FRAMES[item.frame ?? 'classic'].name} 틀 · {item.runeBoard?.effects.map(effect => RUNE_EFFECT_NAMES[effect]).join(' · ') || '각인 없음'}</small>}</div>
        {!active && <button type="button" className="auction-thin" onClick={() => setPickerOpen(true)}>돌 바꾸기</button>}
      </div>
      {!active && <>
        <div className="auction-choices" aria-label="낙찰 기준가 설정">{choices.map(choice =>
          <button key={choice.id} type="button" disabled={!item} aria-pressed={minimumId === choice.id} onClick={() => setMinimumId(choice.id)}>
            {item ? <GoldAmount amount={choice.amount} /> : '—'}<span className="auction-choice-label">{choice.label}</span>
          </button>)}</div>
        <button className="auction-action" type="button" disabled={!selected || !marketReady || auction.tickets < 1} onClick={start}>경매 시작 · 경매권 1장</button>
        {auction.tickets < 1 && <p className="auction-caption">경매권이 부족합니다.</p>}
      </>}
      {active?.status === 'pending' && <>
        {bidError && <button className="auction-action" type="button" onClick={() => { setNotice(''); setBidError(false) }}>입찰 다시 시도</button>}
        {active.phase === 'waiting' && active.extraBidOutcome === null && <button className="auction-action" type="button" onClick={extraBid}><GoldAmount amount={proposed} /> 한 번 더 부르기</button>}
      </>}
      {active?.status === 'settled' && <>
        <p className="auction-result">{active.result.winnerId
          ? <>낙찰 · {winner?.name ?? active.result.winnerId}<br />낙찰가 <GoldAmount amount={active.result.price} /> · 획득 <GoldAmount amount={active.result.price} /></>
          : <>유찰 · 마법석은 가방에 남아요.</>}</p>
        <button type="button" className="auction-action" onClick={dismiss}>확인하고 새 경매 열기</button>
      </>}
      {notice && <p role="alert" className="auction-error">{notice}</p>}
    </section>

    {pickerOpen && <div className="auction-modal-backdrop" onClick={() => setPickerOpen(false)}>
      <section className="auction-modal" role="dialog" aria-modal="true" aria-label="출품할 마법석" onClick={event => event.stopPropagation()}>
        <header><h2>출품할 마법석</h2><button className="auction-thin" type="button" onClick={() => setPickerOpen(false)}>닫기</button></header>
        {available.length === 0 ? <p>출품할 마법석이 없어요.</p> : available.map(([id, candidate]) =>
          <button className="auction-item" key={id} type="button" onClick={() => { setTradeItemId(id); setPickerOpen(false); setNotice('') }}>
            <Stone item={candidate} className="h-12 w-12" /><span><strong>{candidate.name}</strong>
              <small>{STONE_FRAMES[candidate.frame ?? 'classic'].name} 틀 · {candidate.runeBoard?.effects.map(effect => RUNE_EFFECT_NAMES[effect]).join(' · ') || '각인 없음'}</small></span>
            <b><GoldAmount amount={getAppraisal(candidate)} /></b>
          </button>)}
      </section>
    </div>}
  </main>
}
