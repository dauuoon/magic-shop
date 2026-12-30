import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent, ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { AUCTION_FINAL_CALL_CHOICES, AUCTION_GAUGE_MAXIMUM, auctionGaugePosition, getAuctionBidderSpeech, getAuctionParticipants, getOwnedTradeStones, getUpcomingAuctionBid, hasPendingGuaranteedBidders, isDramaticAuctionBid } from '../data/trade'
import type { AuctionBid, AuctionFinalCallChoiceId, AuctionParticipant } from '../data/trade'
import { SCENE_DESIGN_HEIGHT } from '../lib/screenEditor'
import useAppStore from '../lib/store'
import { formatDialogue } from '../lib/dialogueText'
import { dialogueKeywords } from './DialogueKeywords'
import DialogueSound from './DialogueSound'
import { playCoinSound } from '../lib/coinSound'
import { playSlideSound } from '../lib/slideSound'
import { AUCTION_BID_PREVIEW_MS, disposePrimedDramaticBidSound, primeDramaticBidSound, startDramaticBidSound, startHeartbeatSound } from '../lib/auctionBidSound'
import TradeStoneBag, { StonePriceTag, TradeStoneIcon } from './TradeStoneBag'
import StoneAppraisalCard from './StoneAppraisalCard'
import TopBar from './TopBar'
import AnimatedNumber from './AnimatedNumber'
import PreferenceDiscoveryToast from './PreferenceDiscoveryToast'
import type { PreferenceNotice } from './PreferenceDiscoveryToast'
import { isBidderId } from '../data/bidderProfiles'
import BidderIdleSprite from './BidderIdleSprite'
import './StoneLanding.css'
import './AuctionScreen.css'

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`
const SOLD_STAMP = 'assets/particle/successfulbid-stamp-en.png'
const HAMMER_STRIKE_MS = 400
const BID_REVEAL_MS = 1000
type CoinGain = { id: number; from: number; to: number; x: number; y: number; targetX: number; targetY: number }

function GoldAmount({ amount, children }: { amount: number; children?: ReactNode }) {
  return <span className="auction-gold" aria-label={`${amount.toLocaleString()}코인`}>
    <img src={asset('assets/particle/money.png')} alt="" draggable={false} />
    <span aria-hidden="true">{children ?? amount.toLocaleString()}</span>
  </span>
}

const FEMALE_BID_VOICES = ['f-aha.mp3', 'f-huh.mp3', 'f-umm.mp3'] as const
const MALE_BID_VOICES = ['m-hmm.mp3', 'm-hmum.mp3', 'm-yep.mp3'] as const
type BidVoice = typeof FEMALE_BID_VOICES[number] | typeof MALE_BID_VOICES[number]

const FINAL_CALL_SOUNDS = {
  greatSuccess: 'find.mp3', slightSuccess: 'soul_event.mp3', failure: 'gamefail.mp3', none: 'gamefail.mp3',
} as const

function playAuctionSound(name: 'check.mp3' | BidVoice | 'hammering.mp3' | 'merchant_open.mp3' | typeof FINAL_CALL_SOUNDS[keyof typeof FINAL_CALL_SOUNDS], rate = 1) {
  const sound = new Audio(asset(`assets/sound/${name}`))
  sound.volume = 0.65
  if (rate !== 1) {
    sound.preservesPitch = false
    sound.playbackRate = rate
  }
  void sound.play().catch((error: unknown) => console.warn('경매 효과음을 재생하지 못했습니다.', error))
}

const BID_VOICES: Readonly<Record<string, readonly BidVoice[] | undefined>> = {
  heart: FEMALE_BID_VOICES, ward: FEMALE_BID_VOICES, square: FEMALE_BID_VOICES, magic: FEMALE_BID_VOICES,
  glow: MALE_BID_VOICES, epic: MALE_BID_VOICES, kian: MALE_BID_VOICES, silas: MALE_BID_VOICES,
}

export function playNewAuctionBidSounds(previousCount: number) {
  const bids = useAppStore.getState().auction.active?.bids
  if (!bids || bids.length <= previousCount) return
  const bidderId = bids[bids.length - 1].participantId
  // 입찰이 이어질수록 체크음이 높아집니다.
  playAuctionSound('check.mp3', 1 + Math.min(bids.length - 1, 8) * .05)
  const voices = BID_VOICES[bidderId]
  if (voices) playAuctionSound(voices[Math.floor(Math.random() * voices.length)])
  else console.warn('입찰자의 음성을 찾지 못했습니다.', bidderId)
}

function Portrait({ participant }: { participant: AuctionParticipant }) {
  return <span className="auction-portrait">{isBidderId(participant.id)
    ? <BidderIdleSprite id={participant.id} className="bidder-profile-sprite" />
    : participant.portrait ? <img src={asset(`assets/character/auction/${participant.portrait}`)} alt="" draggable={false}
      onError={() => console.error('입찰자 초상을 불러오지 못했습니다.', participant.portrait)} />
    : participant.name.slice(0, 1)}</span>
}

export default function AuctionScreen() {
  const tradeItemId = useAppStore(s => s.tradeItemId)
  const setTradeItemId = useAppStore(s => s.setTradeItemId)
  const returnFromTrade = useAppStore(s => s.returnFromTrade)
  const inventory = useAppStore(s => s.inventory)
  const craftedItems = useAppStore(s => s.craftedItems)
  const appraisals = useAppStore(s => s.stoneAppraisals)
  const setScreen = useAppStore(s => s.setScreen)
  const auction = useAppStore(s => s.auction)
  const visitMarket = useAppStore(s => s.visitMarket)
  const acknowledgeAuctionNotifications = useAppStore(s => s.acknowledgeAuctionNotifications)
  const startAuction = useAppStore(s => s.startAuction)
  const advanceAuction = useAppStore(s => s.advanceAuction)
  const callAuctionBid = useAppStore(s => s.callAuctionBid)
  const settleAuction = useAppStore(s => s.settleAuction)
  const dismissAuction = useAppStore(s => s.dismissAuction)
  const pendingDayResult = useAppStore(s => s.gameDay.pending)
  const [marketReady, setMarketReady] = useState(false)
  const [notice, setNotice] = useState('')
  const [notificationError, setNotificationError] = useState(false)
  const [preferenceNotice, setPreferenceNotice] = useState<PreferenceNotice | null>(null)
  const [sceneHeight, setSceneHeight] = useState(SCENE_DESIGN_HEIGHT)
  const [speakerId, setSpeakerId] = useState<string | null>(null)
  const [pointerX, setPointerX] = useState(50)
  const [striking, setStriking] = useState(false)
  const [halted, setHalted] = useState(false)
  const [bidError, setBidError] = useState(false)
  const [bidFx, setBidFx] = useState<{ count: number; overtake: boolean; breached: boolean } | null>(null)
  const [impact, setImpact] = useState(false)
  const [soldStamp, setSoldStamp] = useState(false)
  const [dramaticBid, setDramaticBid] = useState<{ phase: 'preview' | 'reveal'; bid: AuctionBid; increase: number } | null>(null)
  const [dismissError, setDismissError] = useState(false)
  const [delivery, setDelivery] = useState<{ x: number; y: number } | null>(null)
  const [coinGain, setCoinGain] = useState<CoinGain | null>(null)
  const reducedMotion = useReducedMotion()
  const visited = useRef(false)
  const screenRef = useRef<HTMLElement>(null)
  const targetRef = useRef<HTMLDivElement>(null)
  const lotRef = useRef<HTMLDivElement>(null)
  const priceRef = useRef<HTMLDivElement>(null)
  const coinTargetRef = useRef<HTMLImageElement>(null)
  const deliveringRef = useRef(false)
  const coinGainSequence = useRef(0)
  const strikingRef = useRef(false)
  const strikeTimer = useRef<number | null>(null)
  const dramaticTimer = useRef<number | null>(null)
  const dramaticLock = useRef(false)
  const dramaticSound = useRef<ReturnType<typeof startDramaticBidSound>>(null)
  const rosterRef = useRef<HTMLDivElement>(null)
  const rosterDrag = useRef<{ pointerId: number; x: number; y: number; scrollLeft: number; scale: number; moved: boolean; sounded: boolean } | null>(null)
  const rosterClickSuppressed = useRef(false)
  const bubbleRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    const screen = screenRef.current
    if (!screen) return
    const resize = () => setSceneHeight(screen.clientHeight)
    const observer = new ResizeObserver(resize)
    observer.observe(screen)
    resize()
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (visited.current) return
    visited.current = true
    setNotificationError(!acknowledgeAuctionNotifications().ok)
    const result = visitMarket()
    if (result.ok) setMarketReady(true)
    else setNotice('시장 방문을 저장하지 못했습니다. 다시 방문해 주세요.')
  }, [acknowledgeAuctionNotifications, visitMarket])

  const active = auction.active
  const available = useMemo(() => getOwnedTradeStones(craftedItems, inventory), [craftedItems, inventory])
  const selected = tradeItemId ? available.find(([id]) => id === tradeItemId) : undefined
  const selectedId = selected?.[0] ?? null
  const item = active ? craftedItems[active.itemId] : selected?.[1]
  const participants: readonly AuctionParticipant[] = active?.participants ?? getAuctionParticipants()
  const bids = active?.bids ?? []
  const lastBid = bids[bids.length - 1]
  const leader = participants.find(participant => participant.id === lastBid?.participantId)
  const speaker = participants.find(participant => participant.id === speakerId)
  const appraisalRecord = item && appraisals[item.id]
  const isAppraised = appraisalRecord?.status === 'completed'
  const appraisal = active?.appraisal ?? (appraisalRecord?.status === 'completed' ? appraisalRecord.finalPrice : 0)
  const minimum = active?.minimum ?? appraisal
  const gaugeMaximum = AUCTION_GAUGE_MAXIMUM
  const current = lastBid?.amount ?? 0
  const cleared = Boolean(lastBid) && current >= minimum
  const runBid = useCallback((mode: 'automatic' | 'extra', choice?: AuctionFinalCallChoiceId) => {
    if (strikingRef.current || dramaticLock.current) return
    const state = useAppStore.getState()
    const auction = state.auction.active
    const stone = auction && state.craftedItems[auction.itemId]
    if (!auction || !stone || auction.status !== 'pending'
      || (mode === 'automatic' ? auction.phase !== 'live' : auction.phase !== 'waiting' || auction.extraBidOutcome !== null)) return
    if (mode === 'extra') {
      const before = auction.bids.length
      const previousAmount = auction.bids[before - 1]?.amount ?? auction.opening
      const result = callAuctionBid(choice)
      if (!result.ok) {
        setNotice(`추가 호가를 처리하지 못했습니다. (${result.reason})`)
        return
      }
      setNotice('')
      const updated = useAppStore.getState().auction.active
      const outcome = updated?.extraBidOutcome
      if (outcome && outcome !== 'accepted') playAuctionSound(FINAL_CALL_SOUNDS[outcome])
      const bid = updated && updated.bids.length > before ? updated.bids[updated.bids.length - 1] : null
      if (bid) {
        setSpeakerId(bid.participantId)
        playNewAuctionBidSounds(before)
        setDramaticBid({ phase: 'reveal', bid, increase: bid.amount - previousAmount })
        dramaticTimer.current = window.setTimeout(() => {
          dramaticTimer.current = null
          setDramaticBid(null)
        }, BID_REVEAL_MS)
      }
      return
    }

    const bid = getUpcomingAuctionBid(stone, auction, 'automatic')
    const dramatic = bid && isDramaticAuctionBid(auction, bid, 'automatic')
    const commit = (expected?: AuctionBid) => {
      const before = useAppStore.getState().auction.active?.bids.length ?? 0
      const result = advanceAuction(expected)
      if (!result.ok) {
        dramaticSound.current?.cancel()
        dramaticSound.current = null
        dramaticLock.current = false
        setDramaticBid(null)
        setBidError(true)
        setNotice(`입찰을 저장하지 못했습니다. (${result.reason})`)
        return
      }
      if (!expected) {
        playNewAuctionBidSounds(before)
        return
      }
      dramaticSound.current?.reveal()
      setDramaticBid({ phase: 'reveal', bid: expected, increase: expected.amount - (auction.bids[auction.bids.length - 1]?.amount ?? auction.opening) })
      dramaticTimer.current = window.setTimeout(() => {
        dramaticTimer.current = null
        dramaticSound.current = null
        dramaticLock.current = false
        setDramaticBid(null)
      }, BID_REVEAL_MS)
    }
    if (!dramatic || !bid) { commit(); return }
    dramaticLock.current = true
    setDramaticBid({ phase: 'preview', bid, increase: bid.amount - (auction.bids[auction.bids.length - 1]?.amount ?? auction.opening) })
    dramaticSound.current = startDramaticBidSound()
    dramaticTimer.current = window.setTimeout(() => {
      dramaticTimer.current = null
      commit(bid)
    }, AUCTION_BID_PREVIEW_MS)
  }, [advanceAuction, callAuctionBid])

  useEffect(() => {
    if (!active || active.status !== 'pending' || active.phase !== 'live' || striking || halted || bidError || dramaticBid) return
    const timer = window.setTimeout(() => {
      runBid('automatic')
    }, 850)
    return () => window.clearTimeout(timer)
  }, [active, runBid, striking, halted, bidError, dramaticBid])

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

  const seenBidCount = useRef(bids.length)
  useEffect(() => {
    const previousCount = seenBidCount.current
    seenBidCount.current = bids.length
    if (!lastBid || bids.length <= previousCount) {
      if (!lastBid) setBidFx(null)
      return
    }
    const before = bids[bids.length - 2]
    setBidFx({
      count: bids.length,
      overtake: Boolean(before) && before.participantId !== lastBid.participantId,
      breached: lastBid.amount >= minimum && (!before || before.amount < minimum),
    })
  }, [bids.length])

  const tense = active?.status === 'pending' && active.phase === 'waiting' && active.extraBidOutcome === null && !dramaticBid && !striking
  useEffect(() => {
    if (tense) return startHeartbeatSound()
  }, [tense])

  // 도장이 잠깐만 보이므로 이미지를 미리 받아 둡니다.
  useEffect(() => { new Image().src = asset(SOLD_STAMP) }, [])

  useEffect(() => {
    if (!soldStamp) return
    const timer = window.setTimeout(() => setSoldStamp(false), 1500)
    return () => window.clearTimeout(timer)
  }, [soldStamp])

  useEffect(() => () => {
    if (strikeTimer.current !== null) window.clearTimeout(strikeTimer.current)
    if (dramaticTimer.current !== null) window.clearTimeout(dramaticTimer.current)
    dramaticSound.current?.cancel()
    disposePrimedDramaticBidSound()
  }, [])

  useEffect(() => {
    if (!coinGain) return
    const timer = window.setTimeout(() => setCoinGain(null), 1100)
    return () => window.clearTimeout(timer)
  }, [coinGain])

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

  const startRosterDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (deliveringRef.current || !event.isPrimary || event.button !== 0) return
    const track = event.currentTarget
    rosterClickSuppressed.current = false
    rosterDrag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY,
      scrollLeft: track.scrollLeft, scale: track.clientWidth / track.getBoundingClientRect().width, moved: false, sounded: false }
  }
  const moveRosterDrag = (event: PointerEvent<HTMLDivElement>) => {
    const drag = rosterDrag.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const dx = event.clientX - drag.x
    if (!drag.moved) {
      if (Math.abs(dx) <= 6 || Math.abs(dx) <= Math.abs(event.clientY - drag.y)) return
      drag.moved = true
      rosterClickSuppressed.current = true
      event.currentTarget.classList.add('is-dragging')
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    event.preventDefault()
    const previous = event.currentTarget.scrollLeft
    event.currentTarget.scrollLeft = drag.scrollLeft - dx * drag.scale
    if (!drag.sounded && Math.abs(event.currentTarget.scrollLeft - previous) > .5) {
      drag.sounded = true
      playSlideSound()
    }
  }
  const endRosterDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (event.type === 'lostpointercapture' && event.target !== event.currentTarget) return
    if (rosterDrag.current?.pointerId !== event.pointerId) return
    rosterDrag.current = null
    event.currentTarget.classList.remove('is-dragging')
  }

  const scrollRoster = (step: number) => {
    const track = rosterRef.current
    if (!track) return
    const target = Math.max(0, Math.min(track.scrollWidth - track.clientWidth, track.scrollLeft + step))
    if (Math.abs(target - track.scrollLeft) <= .5) return
    track.scrollBy({ left: step, behavior: 'smooth' })
    playSlideSound()
  }

  const start = () => {
    if (!selected) return
    const result = startAuction(selected[0])
    if (!result.ok) setNotice(result.reason === 'noTicket' ? '경매권이 부족합니다. 경매 시작에는 경매권 1장이 필요해요.' : `경매를 시작하지 못했습니다. (${result.reason})`)
    else { setNotice(''); setSpeakerId(null) }
  }
  const extraBid = (choice: AuctionFinalCallChoiceId) => {
    runBid('extra', choice)
  }
  const showCoinGain = (from: number, to: number) => {
    playCoinSound()
    const screen = screenRef.current
    const source = priceRef.current
    const target = coinTargetRef.current
    if (!screen || !source || !target) {
      console.warn('경매 골드 획득 연출의 위치를 찾지 못했습니다.')
      return
    }
    const bounds = screen.getBoundingClientRect()
    const start = source.getBoundingClientRect()
    const end = target.getBoundingClientRect()
    const scale = screen.clientWidth / bounds.width
    setCoinGain({
      id: ++coinGainSequence.current, from, to,
      x: (start.left + start.width / 2 - bounds.left) * scale,
      y: (start.top + start.height / 2 - bounds.top) * scale,
      targetX: (end.left + end.width / 2 - bounds.left) * scale,
      targetY: (end.top + end.height / 2 - bounds.top) * scale,
    })
  }
  const strike = () => {
    const currentAuction = useAppStore.getState().auction.active
    if (strikingRef.current || dramaticLock.current || !currentAuction || hasPendingGuaranteedBidders(currentAuction)) return
    strikingRef.current = true
    setHalted(true)
    setStriking(true)
    // The impact is at 70% of the first swing; settle after both swings finish.
    strikeTimer.current = window.setTimeout(() => {
      playAuctionSound('hammering.mp3')
      setImpact(true)
      strikeTimer.current = window.setTimeout(() => {
        const before = useAppStore.getState()
        const result = settleAuction()
        if (!result.ok) setNotice(`경매 정산을 저장하지 못했습니다. 다시 쳐 주세요. (${result.reason})`)
        else {
          setNotice('')
          if (useAppStore.getState().auction.active?.result.winnerId) setSoldStamp(true)
          if (result.bidderDiscoveries?.length) {
            const settled = useAppStore.getState().auction.active
            const winnerName = settled?.participants.find(person => person.id === settled.result.winnerId)?.name ?? '낙찰자'
            setPreferenceNotice({ text: `${winnerName}의 취향 발견 · ${result.bidderDiscoveries.join(' · ')}` })
          }
          const coins = useAppStore.getState().coins
          if (before.auction.active?.status === 'pending' && coins > before.coins) showCoinGain(before.coins, coins)
        }
        strikingRef.current = false
        setStriking(false)
        setImpact(false)
        strikeTimer.current = null
      }, HAMMER_STRIKE_MS * 1.3 + 50)
    }, HAMMER_STRIKE_MS * .7)
  }
  const finishDismiss = () => {
    const winnerId = useAppStore.getState().auction.active?.result.winnerId
    const result = dismissAuction()
    deliveringRef.current = false
    setDelivery(null)
    if (!result.ok) { setDismissError(true); setNotice(`결과를 저장하지 못했습니다. (${result.reason})`) }
    else {
      if (winnerId) playAuctionSound('merchant_open.mp3')
      setDismissError(false); setNotice(''); setTradeItemId(null); setSpeakerId(null); setHalted(false); setBidError(false)
    }
  }
  const dismiss = () => {
    if (deliveringRef.current) return
    const settled = useAppStore.getState().auction.active
    if (settled?.status !== 'settled') return
    setDismissError(false)
    if (useAppStore.getState().gameDay.pending?.kind === 'auction') { finishDismiss(); return }
    const winnerId = settled.result.winnerId
    if (!winnerId || reducedMotion) { finishDismiss(); return }
    const screen = screenRef.current
    const lot = lotRef.current
    const track = rosterRef.current
    const bidder = Array.from(track?.querySelectorAll<HTMLButtonElement>('[data-bidder]') ?? [])
      .find(button => button.dataset.bidder === winnerId)
    const portrait = bidder?.querySelector('.auction-portrait')
    if (!screen || !lot || !track || !bidder || !portrait) {
      console.warn('낙찰자에게 마법석을 전달할 위치를 찾지 못했습니다.', winnerId)
      finishDismiss()
      return
    }
    track.scrollLeft = bidder.offsetLeft - (track.clientWidth - bidder.offsetWidth) / 2
    const start = lot.getBoundingClientRect()
    const end = portrait.getBoundingClientRect()
    const scale = screen.clientWidth / screen.getBoundingClientRect().width
    deliveringRef.current = true
    setSpeakerId(winnerId)
    setDelivery({ x: (end.left + end.width / 2 - start.left - start.width / 2) * scale,
      y: (end.top + end.height / 2 - start.top - start.height / 2) * scale })
  }
  useEffect(() => {
    if (active?.status === 'settled' && pendingDayResult?.kind !== 'auction') dismiss()
  }, [active?.status, pendingDayResult?.kind])

  const winner = active?.participants.find(participant => participant.id === active.result.winnerId)
  const canStrike = active?.status === 'pending'
  const waitingForBidders = Boolean(active && hasPendingGuaranteedBidders(active))
  const speechSpeaker = speaker ?? (active?.extraBidOutcome ? leader : undefined)
  const speech = active?.phase === 'waiting' && active.extraBidOutcome === null
    ? '마지막으로 입찰자들에게 말을 건네 보세요.'
    : active?.extraBidOutcome === 'failure'
      ? speechSpeaker ? '마음에 들지만, 이번에는 여기까지 할게요.' : '이번에는 인연이 닿지 않았네요.'
      : active?.extraBidOutcome === 'none'
        ? '이번에는 인연이 닿지 않았네요.'
        : speechSpeaker ? (item && isBidderId(speechSpeaker.id)
            ? getAuctionBidderSpeech(item, speechSpeaker.id, bids.filter(bid => bid.participantId === speechSpeaker.id).length - 1)
            : speechSpeaker.line ?? '이 마법석을 눈여겨보고 있어요.')
            : '경매장에서 마법석을 골라 경매를 시작해 주세요.'
  const latestBids = participants.flatMap(participant => {
    const bid = [...bids].reverse().find(entry => entry.participantId === participant.id)
    if (bid) return [{ participant, bid }]
    return dramaticBid?.phase === 'preview' && dramaticBid.bid.participantId === participant.id
      ? [{ participant, bid: { participantId: participant.id, amount: current } }] : []
  }).sort((a, b) => a.bid.amount - b.bid.amount)

  const overtakingId = bidFx?.overtake ? lastBid?.participantId : undefined

  return <main ref={screenRef} className={`auction-screen ${delivery ? 'is-delivering' : ''}${tense ? ' is-tense' : ''}${impact ? ' is-impact' : ''}`}
    onPointerDownCapture={primeDramaticBidSound}
    onKeyDownCapture={event => { if (event.key === 'Enter' || event.key === ' ') primeDramaticBidSound() }}
    style={{ '--sale-scene-height': `${sceneHeight}px`, '--auction-strike-duration': `${HAMMER_STRIKE_MS}ms`,
      '--auction-preview-duration': `${AUCTION_BID_PREVIEW_MS}ms` } as CSSProperties}>
    <section className="auction-scene" aria-label="경매장" style={{ backgroundImage: `url("${asset('assets/background/auction_back.png')}")` }}>
      {tense && <div className="auction-spotlight" aria-hidden="true" />}
      <TopBar title="마법석 경매" onBack={returnFromTrade} backDisabled={Boolean(delivery) || pendingDayResult?.kind === 'auction'} coinGain={coinGain} coinTargetRef={coinTargetRef}
        secondaryResource={<><img className="auction-ticket-icon" src={asset('assets/particle/ticket.png')} alt="경매권" draggable={false} />{auction.tickets}</>} />
      <div className="auction-roster">
        <button type="button" className="auction-arrow" disabled={Boolean(delivery)} aria-label="이전 입찰자" data-suppress-tap-sfx="true" onClick={() => scrollRoster(-180)}>‹</button>
        <div className="auction-roster-track" ref={rosterRef} onScroll={updatePointer} aria-label="입찰자 프로필"
          onPointerDown={startRosterDrag} onPointerMove={moveRosterDrag} onPointerUp={endRosterDrag}
          onPointerCancel={endRosterDrag} onLostPointerCapture={endRosterDrag}
          onClickCapture={event => {
            if (event.detail !== 0 && rosterClickSuppressed.current) { event.preventDefault(); event.stopPropagation() }
          }}>
          {participants.map(participant => <button key={participant.id} type="button" data-bidder={participant.id}
            disabled={Boolean(delivery)}
            className={`auction-bidder ${lastBid?.participantId === participant.id ? 'is-leading' : ''}${overtakingId === participant.id ? ' is-overtaking' : ''}`}
            onClick={() => setSpeakerId(participant.id)} aria-pressed={speakerId === participant.id}>
            <Portrait participant={participant} /><strong>{participant.name}</strong><small>{participant.preference}</small>
          </button>)}
        </div>
        <button type="button" className="auction-arrow" disabled={Boolean(delivery)} aria-label="다음 입찰자" data-suppress-tap-sfx="true" onClick={() => scrollRoster(180)}>›</button>
      </div>
      <p className={`auction-bubble ${speechSpeaker && active?.extraBidOutcome !== 'none' ? 'has-speaker' : ''}`} ref={bubbleRef}
        style={{ '--speaker-x': `${pointerX}%` } as CSSProperties} role="status">
        <DialogueSound key={speechSpeaker?.id} text={speech} enabled={Boolean(speechSpeaker) && !(active?.phase === 'waiting' && active.extraBidOutcome === null) && active?.extraBidOutcome !== 'none'} />
        <span className="auction-bubble-text" style={{ '--speech-length': speech.length } as CSSProperties}>{dialogueKeywords(formatDialogue(speech).replace(/\n/g, ' '))}</span></p>
      <div ref={targetRef} className="trade-stone-target auction-stone-target" aria-hidden />
      {item && <div key={item.id} ref={lotRef} className={`auction-lot ${delivery ? 'is-delivering' : ''}`}>
        <motion.div className="auction-lot-content" initial={false}
          animate={delivery ? { x: [0, delivery.x * .5, delivery.x], y: [0, delivery.y * .4 - 30, delivery.y],
            scale: [1, .65, .05], opacity: [1, 1, 0] } : { x: 0, y: 0, scale: 1, opacity: 1 }}
          transition={{ duration: reducedMotion ? 0 : .7, ease: 'easeInOut' }}
          onAnimationComplete={() => { if (delivery) finishDismiss() }}>
          <div className="sale-stone-landing"><TradeStoneIcon item={item} animateGlow className="h-full w-full" /></div>
          <StonePriceTag appraisal={appraisalRecord} rarity={item.rarity ?? 'common'} />
        </motion.div>
      </div>}
      <AnimatePresence>{canStrike && <motion.button key="hammer" type="button" className={`auction-hammer ${striking ? 'is-striking' : ''}`} disabled={striking || waitingForBidders || Boolean(dramaticBid)}
        onClick={strike} data-suppress-tap-sfx="true" aria-label="경매봉 치기"
        aria-describedby={!striking ? 'auction-hammer-tooltip' : undefined}
        initial={{ x: '65%', y: '-35%', scale: .6, opacity: 0 }}
        animate={{ x: 0, y: '-50%', scale: 1, opacity: 1 }}
        exit={{ x: '110%', y: '-50%', opacity: 0 }}
        transition={{ duration: reducedMotion ? 0 : .42, ease: [0.2, 0.8, 0.3, 1] }}>
        <img src={asset('assets/particle/aution_bong.png')} alt="" draggable={false} />
        {!striking && <span id="auction-hammer-tooltip" className="auction-hammer-tooltip" role="tooltip">{waitingForBidders || dramaticBid ? '입찰 중' : cleared ? '낙찰' : '유찰'}</span>}
      </motion.button>}</AnimatePresence>
    </section>

    {item && <section className={`auction-stage ${active ? 'has-auction' : ''} ${cleared ? 'is-cleared' : ''}`} aria-label="가격과 거래 조작">
      {active && <><div className="auction-price-header"><strong>최고 입찰자{leader && <> · <span className="auction-leader"><Portrait participant={leader} />{leader.name}</span></>}{overtakingId && <em key={bidFx?.count} className="auction-overtake">역전!</em>}</strong>
        <div className="auction-price" ref={priceRef}><div className="auction-price-row">{bids.length > 1 && <span key={bids.length} className="auction-combo" aria-hidden="true">x{bids.length}</span>}<b className={lastBid ? 'auction-price-highlight' : undefined} style={{ '--combo': Math.max(0, Math.min(bids.length - 1, 8)) } as CSSProperties}>{lastBid ? <><GoldAmount amount={current}>{dramaticBid ? current.toLocaleString() : <AnimatedNumber value={current} reducedMotion={reducedMotion} />}</GoldAmount><span key={bids.length} className="auction-price-spark" aria-hidden /></> : '—'}</b>
          {dramaticBid?.phase === 'reveal' && <span className="auction-increase" role="status"><GoldAmount amount={dramaticBid.increase}>+{dramaticBid.increase.toLocaleString()}</GoldAmount></span>}</div>
          {lastBid && !cleared && <small>기준까지 <GoldAmount amount={minimum - current} /></small>}</div>
      </div>
      <div className="auction-gauge" aria-label="입찰자별 호가와 낙찰 기준선">
        <div className="auction-track"><span style={{ width: `${auctionGaugePosition(current, minimum, gaugeMaximum)}%` }} /></div>
        <div className={`auction-threshold${minimum >= gaugeMaximum ? ' is-at-end' : ''}${bidFx?.breached ? ' is-breached' : ''}`} style={{ left: `${auctionGaugePosition(minimum, minimum, gaugeMaximum)}%` }}><b>낙찰 기준 <GoldAmount amount={minimum} /></b></div>
        <div className="auction-personal-best">내 최고 낙찰가 {auction.highestSalePrice != null ? <GoldAmount amount={auction.highestSalePrice} /> : '—'}</div>
        {latestBids.map(({ participant, bid }, index) => <div key={participant.id}
          className={`auction-marker ${participant.id === lastBid?.participantId ? 'is-leading' : ''} ${participant.id === dramaticBid?.bid.participantId ? `is-${dramaticBid.phase}` : ''}${overtakingId === participant.id && !dramaticBid ? ' is-overtaking' : ''}`}
          style={{ left: `clamp(11px, ${auctionGaugePosition(bid.amount, minimum, gaugeMaximum)}%, calc(100% - 11px))`, bottom: `${14 + index % 2 * 18}px` }}>
          <Portrait participant={participant} />
        </div>)}
      </div></>}
      <StoneAppraisalCard item={item} appraisal={appraisalRecord} compact={Boolean(active)} />
    </section>}

    <div className="auction-bottom">
      <section className="auction-controls" aria-label="경매 출품과 결과">
      {!active && <>
        <div className="auction-personal-best">내 최고 낙찰가 {auction.highestSalePrice != null ? <GoldAmount amount={auction.highestSalePrice} /> : '—'}</div>
        {item && !isAppraised && <button type="button" className="auction-action"
          onClick={() => setScreen('sale')}>이 마법석 감정하기</button>}
        {item && isAppraised && <>
          <button className="auction-action auction-start trade-auction-button" type="button" disabled={!selected || !marketReady || auction.tickets < 1}
            aria-label="경매 시작, 경매권 1장 소모" onClick={start}>
            <span>경매 시작</span><img src={asset('assets/particle/ticket.png')} alt="" draggable={false} /><span>-1</span>
          </button>
        </>}
      </>}
      {active?.status === 'pending' && <>
        {bidError && <button className="auction-action" type="button" onClick={() => { setNotice(''); setBidError(false) }}>입찰 다시 시도</button>}
        {active.phase === 'waiting' && active.extraBidOutcome === null && !dramaticBid && <div className="auction-final-call-options"
          role="group" aria-label="마지막 응찰 권유 대사 선택">
          {AUCTION_FINAL_CALL_CHOICES.map(choice => <button key={choice.id} className={`auction-action auction-final-call-option is-${choice.id}`}
            type="button" onClick={() => extraBid(choice.id)}><b>[{choice.tag}]</b> {choice.text}</button>)}
        </div>}
      </>}
      {active?.status === 'settled' && <>
        <span className="sr-only" role="status">{active.result.winnerId ? `${winner?.name ?? active.result.winnerId}에게 낙찰되었습니다.` : '유찰되었습니다. 마법석이 가방으로 돌아갑니다.'}</span>
        {pendingDayResult?.kind === 'auction' && !dismissError && <button type="button" className="auction-action" onClick={dismiss}>▶ 다음 날</button>}
        {dismissError && <button type="button" className="auction-action" onClick={dismiss}>결과 저장 다시 시도</button>}
      </>}
      {notice && <p role="alert" className="auction-error">{notice}</p>}
      {notificationError && <p role="alert" className="auction-error">
        경매 알림 확인을 저장하지 못했어요.{' '}
        <button type="button" className="underline" onClick={() => setNotificationError(!acknowledgeAuctionNotifications().ok)}>다시 시도</button>
      </p>}
      </section>
      <TradeStoneBag items={available} selectedId={active?.itemId ?? selectedId} appraisals={appraisals} targetRef={targetRef}
        disabled={Boolean(active)} showBackground={false} reservedId={active?.status === 'pending' ? active.itemId : undefined}
        onSelect={id => {
          if (useAppStore.getState().auction.active) return
          setTradeItemId(id); setNotice('')
        }} />
    </div>
    {coinGain && !reducedMotion && <div className="auction-coin-flight" aria-hidden="true">
    {Array.from({ length: 7 }, (_, index) => <motion.img key={`${coinGain.id}-${index}`}
      src={asset('assets/particle/money.png')} alt="" draggable={false}
      initial={{ x: coinGain.x - 11, y: coinGain.y - 11, scale: .6, opacity: 0 }}
      animate={{ x: [coinGain.x - 11, coinGain.x + (index % 3 - 1) * 16, coinGain.targetX - 11],
        y: [coinGain.y - 11, coinGain.y + 24 + index % 2 * 12, coinGain.targetY - 11],
        scale: [.6, 1, .65], opacity: [0, 1, 1, 0] }}
      transition={{ duration: .65, delay: index * .055, ease: 'easeIn' }} />)}
    </div>}
    {bidFx?.breached && <div key={bidFx.count} className="auction-breach-flash" aria-hidden="true" />}
    {soldStamp && <div className="auction-sold-stamp" aria-hidden="true"><img src={asset(SOLD_STAMP)} alt="" draggable={false} /></div>}
    <PreferenceDiscoveryToast notice={preferenceNotice} />
  </main>
}
