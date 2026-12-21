import { motion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import TopBar from './TopBar'
import ParticlesCanvas from './ParticlesCanvas'
import useAppStore from '../lib/store'
import { SPIRIT_RARITY_TOKENS } from '../data/rarity'
import { SPIRITS } from '../data/spirits'
import { DUNGEONS } from '../data/dungeons'
import { SCHEDULE_SHOP_LOCATIONS, SCHEDULE_WEEKDAYS } from '../data/schedule'
import type { SpiritRarity } from '../types/game'
import { playCoinSound } from '../lib/coinSound'

type WagonPhase = 'wagon' | 'travel' | 'returning' | 'arrival' | 'open' | 'sale' | 'summary' | 'customize'
type MarketCustomer = { name: string; request: string; budget: number; preferredRarities: readonly SpiritRarity[] | null }
type MarketSale = { customer: string; spiritId: string | null; price: number; message: string }

const MARKET_CUSTOMERS: readonly MarketCustomer[] = [
  { name: '별빛 여행자', request: '길을 밝혀줄 정령을 찾고 있어요.', budget: 18, preferredRarities: ['common', 'rare'] },
  { name: '수집가', request: '희귀한 정령이 있나요?', budget: 24, preferredRarities: ['epic', 'legendary'] },
  { name: '마법 견습생', request: '처음 함께할 정령을 찾고 있어요.', budget: 18, preferredRarities: null },
]

const DEFAULT_SPIRIT_PRICES: Record<SpiritRarity, number> = {
  common: 12,
  rare: 18,
  epic: 24,
  legendary: 24,
}
const DISPLAY_SLOT_LIMIT = 3
const TRAVEL_DURATION_MS = 7500
const TRAVEL_FADE_OUT_MS = 2000
const TRAVEL_SPEED_STREAKS = [
  { top: 16, width: 70, duration: 0.78, delay: 0 },
  { top: 24, width: 110, duration: 1.05, delay: 0.24 },
  { top: 34, width: 56, duration: 0.72, delay: 0.48 },
  { top: 44, width: 90, duration: 0.92, delay: 0.12 },
  { top: 53, width: 62, duration: 0.8, delay: 0.62 },
  { top: 62, width: 104, duration: 1.1, delay: 0.36 },
] as const
const TRAVEL_FRAME_PATHS = [
  'assets/shop/wagon-travel-01.png',
  'assets/shop/wagon-travel-02.png',
  'assets/shop/wagon-travel-03.png',
  'assets/shop/wagon-travel-04.png',
  'assets/shop/wagon-travel-05.png',
] as const
const WAGON_DISPLAY_POSITIONS = [24, 38, 52] as const

function playShopSound(fileName: string, volume: number) {
  const sound = new Audio(`${import.meta.env.BASE_URL}assets/sound/${fileName}`)
  sound.volume = volume
  void sound.play().catch(() => undefined)
}

export default function WagonScreen() {
  const setScreen = useAppStore(state => state.setScreen)
  const addCoins = useAppStore(state => state.addCoins)
  const inventory = useAppStore(state => state.inventory)
  const consumeItem = useAppStore(state => state.consumeItem)
  const scheduleState = useAppStore(state => state.scheduleState)
  const [phase, setPhase] = useState<WagonPhase>('wagon')
  const [displayedSpiritIds, setDisplayedSpiritIds] = useState<string[]>([])
  const [salePrices, setSalePrices] = useState<Record<string, number>>({})
  const [customerIndex, setCustomerIndex] = useState(0)
  const [saleLog, setSaleLog] = useState<MarketSale[]>([])
  const [travelFrameIndex, setTravelFrameIndex] = useState(0)
  const summarySoundPlayedRef = useRef(false)
  const travelAudioRef = useRef<HTMLAudioElement[]>([])
  const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`
  const isTravelling = phase === 'travel' || phase === 'returning'
  const currentTravelFrame = TRAVEL_FRAME_PATHS[travelFrameIndex]
  const stockedSpirits = SPIRITS.filter(spirit => (inventory[spirit.id] ?? 0) > 0)
  const displayedSpirits = displayedSpiritIds
    .map(id => stockedSpirits.find(spirit => spirit.id === id))
    .filter((spirit): spirit is typeof SPIRITS[number] => Boolean(spirit))
  const activeCustomer = MARKET_CUSTOMERS[customerIndex] ?? null
  const activeSale = saleLog[customerIndex] ?? null
  const activeSaleSpirit = activeSale?.spiritId ? SPIRITS.find(spirit => spirit.id === activeSale.spiritId) ?? null : null
  const activeScheduleDay = scheduleState.trip.activeDay
  const activeScheduleAssignment = activeScheduleDay ? scheduleState.trip.assignments[activeScheduleDay] : null
  const isScheduledTrade = activeScheduleAssignment?.activity === 'trade'
  const activeSchedulePlace = isScheduledTrade
    ? SCHEDULE_SHOP_LOCATIONS.find(place => place.id === activeScheduleAssignment.shopLocationId)
    : null
  const totalSales = saleLog.reduce((total, sale) => total + sale.price, 0)
  const successfulSales = saleLog.filter(sale => sale.spiritId !== null).length

  const stopTravelAudio = () => {
    for (const audio of travelAudioRef.current) {
      audio.pause()
      audio.src = ''
    }
    travelAudioRef.current = []
    window.dispatchEvent(new Event('spiria:resume-bgm-temp'))
  }

  const startTravel = (destination: 'travel' | 'returning' = 'travel') => {
    if (destination === 'travel') {
      setSaleLog([])
      setCustomerIndex(0)
    }
    window.dispatchEvent(new Event('spiria:pause-bgm-temp'))
    const travelAudio = new Audio(asset('assets/sound/moving.mp3'))
    travelAudio.loop = true
    travelAudio.volume = 0.52
    travelAudioRef.current = [travelAudio]
    void travelAudio.play().catch(() => undefined)
    setPhase(destination)
  }

  useEffect(() => {
    if (!isTravelling) {
      stopTravelAudio()
      return
    }

    let fadeInterval: number | undefined
    const fadeTimer = window.setTimeout(() => {
      const audio = travelAudioRef.current[0]
      if (!audio) return
      const initialVolume = audio.volume
      const fadeStartedAt = performance.now()
      fadeInterval = window.setInterval(() => {
        const progress = Math.min(1, (performance.now() - fadeStartedAt) / TRAVEL_FADE_OUT_MS)
        audio.volume = initialVolume * (1 - progress)
        if (progress >= 1 && fadeInterval !== undefined) window.clearInterval(fadeInterval)
      }, 50)
    }, TRAVEL_DURATION_MS - TRAVEL_FADE_OUT_MS)
    const arrivalTimer = window.setTimeout(() => setPhase(phase === 'returning' ? 'wagon' : 'arrival'), TRAVEL_DURATION_MS)
    return () => {
      window.clearTimeout(fadeTimer)
      window.clearTimeout(arrivalTimer)
      if (fadeInterval !== undefined) window.clearInterval(fadeInterval)
    }
  }, [phase, isTravelling])

  useEffect(() => {
    const images = TRAVEL_FRAME_PATHS.map(path => {
      const image = new Image()
      image.src = `${import.meta.env.BASE_URL}${path}`
      return image
    })
    return () => images.forEach(image => { image.src = '' })
  }, [])

  useEffect(() => {
    if (!isTravelling) {
      setTravelFrameIndex(0)
      return
    }
    const timer = window.setInterval(() => {
      setTravelFrameIndex(index => (index + 1) % TRAVEL_FRAME_PATHS.length)
    }, 100)
    return () => window.clearInterval(timer)
  }, [isTravelling])

  useEffect(() => {
    if (phase !== 'summary' || summarySoundPlayedRef.current) return
    summarySoundPlayedRef.current = true
    playShopSound('gamesuccess.mp3', 0.78)
  }, [phase])

  useEffect(() => {
    if (phase === 'sale') {
      const timer = window.setTimeout(() => {
        setCustomerIndex(index => index + 1)
        setPhase('open')
      }, 1500)
      return () => window.clearTimeout(timer)
    }
    if (phase !== 'open') return
    if (customerIndex >= MARKET_CUSTOMERS.length) {
      setPhase('summary')
      return
    }

    const timer = window.setTimeout(() => {
      const customer = MARKET_CUSTOMERS[customerIndex]
      const currentInventory = useAppStore.getState().inventory
      const purchase = displayedSpiritIds
        .map(id => SPIRITS.find(spirit => spirit.id === id))
        .find(spirit => {
          if (!spirit || (currentInventory[spirit.id] ?? 0) <= 0) return false
          if ((salePrices[spirit.id] ?? 0) > customer.budget) return false
          const rarity = spirit.rarity ?? 'common'
          return customer.preferredRarities === null || customer.preferredRarities.includes(rarity)
        })

      if (purchase) {
        const price = salePrices[purchase.id] ?? DEFAULT_SPIRIT_PRICES[purchase.rarity ?? 'common']
        consumeItem(purchase.id, 1)
        addCoins(price)
        playCoinSound()
        setSaleLog(log => [...log, {
          customer: customer.name,
          spiritId: purchase.id,
          price,
          message: `${purchase.name} 판매 · +${price} 코인`,
        }])
      } else {
        setSaleLog(log => [...log, {
          customer: customer.name,
          spiritId: null,
          price: 0,
          message: '맞는 상품이 없어 손님이 지나갔어요.',
        }])
      }

      setPhase('sale')
    }, 2200)

    return () => window.clearTimeout(timer)
  }, [phase, customerIndex, displayedSpiritIds, salePrices, addCoins, consumeItem])

  useEffect(() => () => stopTravelAudio(), [])

  const toggleDisplay = (spiritId: string) => {
    const isDisplayed = displayedSpiritIds.includes(spiritId)
    if (!isDisplayed && displayedSpiritIds.length >= DISPLAY_SLOT_LIMIT) return
    if (!isDisplayed) playShopSound('thud.mp3', 0.72)
    setDisplayedSpiritIds(current => {
      if (current.includes(spiritId)) return current.filter(id => id !== spiritId)
      if (current.length >= DISPLAY_SLOT_LIMIT) return current
      return [...current, spiritId]
    })
    const spirit = SPIRITS.find(item => item.id === spiritId)
    if (spirit) setSalePrices(current => ({ ...current, [spiritId]: current[spiritId] ?? DEFAULT_SPIRIT_PRICES[spirit.rarity ?? 'common'] }))
  }

  const startMarket = () => {
    if (displayedSpirits.length === 0) return
    setSaleLog([])
    setCustomerIndex(0)
    summarySoundPlayedRef.current = false
    setPhase('open')
  }

  const handleBack = () => {
    if (phase === 'wagon') {
      if (isScheduledTrade) {
        setScreen('schedule')
        return
      }
      setScreen('main')
    }
    else if (phase === 'open' || phase === 'sale') setPhase('summary')
    else if (phase === 'arrival' || phase === 'summary') startTravel('returning')
    else if (phase === 'customize') setPhase('wagon')
    else setPhase('wagon')
  }

  if (isScheduledTrade) return <ScheduledTradeScreen />

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#10151b]">
      <motion.img
        key={phase === 'wagon' || phase === 'customize' ? 'wagon-home' : isTravelling ? 'moving-road' : 'starlight-road'}
        src={asset(phase === 'wagon' || phase === 'customize' ? 'assets/background/wagon_bg.png' : isTravelling ? 'assets/background/moving_back.png' : 'assets/background/map1_back.png')}
        alt=""
        data-screen-editor-background
        className="absolute inset-0 h-full w-full object-cover"
        initial={isTravelling ? { scale: 1.12, y: 18 } : false}
        animate={isTravelling ? { scale: 1.04, y: -14 } : { scale: 1, y: 0 }}
        transition={{ duration: isTravelling ? 7.5 : 0.6, ease: isTravelling ? 'linear' : 'easeOut' }}
      />
      <div className={`absolute inset-0 ${isTravelling ? 'bg-black/15' : 'bg-black/35'}`} />
      <div aria-hidden className="pointer-events-none absolute inset-0 z-[3]">
        <ParticlesCanvas density={0.00011} baseAlpha={0.1} swingAlpha={0.42} sizeScale={1.35} />
      </div>
      {isTravelling && <div aria-hidden className="pointer-events-none absolute inset-0 z-[4] overflow-hidden">
        {TRAVEL_SPEED_STREAKS.map((streak, index) => (
          <motion.span
            key={index}
            className="absolute left-full h-[1px] rounded-full bg-[#f4dba9] shadow-[0_0_8px_rgba(244,219,169,0.65)]"
            style={{ top: `${streak.top}%`, width: streak.width }}
            initial={{ x: 0, opacity: 0 }}
            animate={{ x: -780, opacity: [0, 0.48, 0] }}
            transition={{ duration: streak.duration, delay: streak.delay, repeat: Infinity, ease: 'linear' }}
          />
        ))}
      </div>}
      <TopBar title={phase === 'summary' ? '영업 결과' : phase === 'open' || phase === 'sale' ? '영업 중' : phase === 'arrival' ? '별빛 장터' : phase === 'customize' ? '마차 꾸미기' : isTravelling ? '이동 중' : '마차고'} onBack={handleBack} backDisabled={isTravelling} />
      {isScheduledTrade && (
        <div className="absolute left-1/2 top-[70px] z-[12] w-[min(360px,calc(100%-32px))] -translate-x-1/2 rounded-lg border border-[#e1bd7c]/35 bg-[rgba(17,21,28,0.82)] px-3 py-2 text-center text-[11px] text-[#f2dfbd]">
          출장 일정 · {SCHEDULE_WEEKDAYS.find(day => day.id === activeScheduleDay)?.label} · {activeSchedulePlace?.name ?? '장사 장소'}
        </div>
      )}

      <div
        aria-hidden
        className="pointer-events-none absolute bottom-[141px] left-1/2 z-[5] w-[120%] max-w-none -translate-x-1/2"
        style={{ aspectRatio: '1312 / 1199' }}
      >
        <img
          key={isTravelling ? currentTravelFrame : 'wagon-parked'}
          src={asset(isTravelling ? currentTravelFrame : TRAVEL_FRAME_PATHS[0])}
          alt=""
          draggable={false}
          className="absolute inset-0 h-full w-full object-fill"
        />
        {displayedSpirits.slice(0, DISPLAY_SLOT_LIMIT).map((spirit, index) => (
          <div
            key={spirit.id}
            className="absolute z-[1]"
            style={{ left: `${WAGON_DISPLAY_POSITIONS[index]}%`, top: '45%', width: '14%', aspectRatio: '1 / 1', transform: 'translateX(-50%)' }}
          >
            <span
              role="img"
              aria-label={`${spirit.name} ${SPIRIT_RARITY_TOKENS[spirit.rarity ?? 'common'].ko}`}
              className="relative block h-full w-full rounded-full border border-white/80"
              style={{ backgroundColor: SPIRIT_RARITY_TOKENS[spirit.rarity ?? 'common'].mainColor, boxShadow: `0 0 16px ${SPIRIT_RARITY_TOKENS[spirit.rarity ?? 'common'].mainColor}99, inset 0 0 8px rgba(255,255,255,0.7)` }}
            />
          </div>
        ))}
      </div>

      {phase === 'wagon' && (
        <div className="absolute bottom-[70px] left-1/2 z-[10] grid w-[min(344px,calc(100%-24px))] -translate-x-1/2 grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setPhase('customize')}
            className="flex h-[52px] items-center justify-center rounded-md border border-white/20 bg-[rgba(17,21,28,0.8)] px-3 text-[13px] font-semibold text-[#e9d8bd] shadow-[0_8px_24px_rgba(0,0,0,0.3)]"
          >
            마차 꾸미기
          </button>
          <button
            type="button"
            onClick={() => startTravel()}
            className="flex h-[52px] items-center justify-center gap-2 rounded-md border border-[#e1bd7c]/65 bg-[rgba(17,21,28,0.88)] px-3 text-[13px] font-semibold text-[#f2dfbd] shadow-[0_8px_24px_rgba(0,0,0,0.35)]"
          >
            출발하기
            <span aria-hidden className="text-[#e1bd7c]">→</span>
          </button>
        </div>
      )}

      {phase === 'customize' && (
        <div className="absolute bottom-[70px] left-1/2 z-[10] w-[min(344px,calc(100%-24px))] -translate-x-1/2 rounded-lg border border-[#e1bd7c]/35 bg-[rgba(17,21,28,0.88)] px-4 py-4 text-center shadow-[0_8px_24px_rgba(0,0,0,0.35)]">
          <p className="text-[13px] font-semibold text-[#f2dfbd]">마차 인테리어</p>
          <p className="mt-1 text-[10px] text-white/55">꾸미기 기능을 준비 중이에요.</p>
          <button type="button" onClick={() => setPhase('wagon')} className="mt-3 rounded-full border border-white/20 px-4 py-1.5 text-[10px] text-white/75">마차고로 돌아가기</button>
        </div>
      )}

      {isTravelling && (
        <>
        <div className="absolute left-1/2 top-[104px] z-[10] w-[min(400px,calc(100%-24px))] -translate-x-1/2 text-center">
          <p aria-label={phase === 'returning' ? '마차고로 이동 중' : '별빛 장터로 이동 중'} className="mb-4 text-[20px] leading-tight text-[#f3e5c7]">
            {phase === 'returning' ? '마차고로 이동 중' : '별빛 장터로 이동 중'}
            <span aria-hidden="true" className="ml-1 inline-flex">
              {[0, 1, 2].map(index => (
                <motion.span
                  key={index}
                  animate={{ opacity: [0.2, 0.2, 1, 0.2] }}
                  transition={{ duration: 1.2, delay: index * 0.2, repeat: Infinity, ease: 'linear' }}
                >
                  .
                </motion.span>
              ))}
            </span>
          </p>
          <div className="mx-auto mb-4 h-[7px] w-[82%] overflow-hidden rounded-full bg-black/40">
            <motion.div className="h-full rounded-full bg-[#e6c27f]" initial={{ width: '0%' }} animate={{ width: '100%' }} transition={{ duration: 7.5, ease: 'linear' }} />
          </div>
        </div>
        <button type="button" onClick={() => setPhase(phase === 'returning' ? 'wagon' : 'arrival')} className="absolute bottom-[58px] left-1/2 z-[10] -translate-x-1/2 rounded-full border border-white/25 bg-black/35 px-5 py-2 text-[12px] text-white/85">{phase === 'returning' ? '마차고 도착하기' : '도착하기'}</button>
        </>
      )}

      {phase === 'arrival' && (
        <div className="absolute left-1/2 top-1/2 z-[10] flex max-h-[calc(100%-40px)] w-[min(360px,calc(100%-24px))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl border border-[#e1bd7c]/45 bg-[rgba(14,17,24,0.94)] px-4 py-4 shadow-[0_16px_38px_rgba(0,0,0,0.4)] backdrop-blur-md">
          <div className="text-center">
            <div className="text-[15px] font-bold text-[#dfbd81]">별빛 장터</div>
            <p className="mt-2 text-[17px] font-semibold text-[#f2dfbd]">오늘 팔 정령을 진열해 주세요</p>
            <p className="mt-1 text-[13px] text-white/60">진열대 {displayedSpiritIds.length}/{DISPLAY_SLOT_LIMIT}</p>
          </div>

          {stockedSpirits.length > 0 ? (
            <div className="mt-3 min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain pr-1">
              {stockedSpirits.map(spirit => {
                const isDisplayed = displayedSpiritIds.includes(spirit.id)
                const price = salePrices[spirit.id] ?? DEFAULT_SPIRIT_PRICES[spirit.rarity ?? 'common']
                return (
                  <div key={spirit.id} className="rounded-lg border border-white/10 bg-white/[0.04] p-2.5">
                    <div className="flex items-center gap-2.5">
                      <span role="img" aria-label={`${spirit.name} ${SPIRIT_RARITY_TOKENS[spirit.rarity ?? 'common'].ko}`} className="h-10 w-10 shrink-0 rounded-full border border-white/80" style={{ backgroundColor: SPIRIT_RARITY_TOKENS[spirit.rarity ?? 'common'].mainColor, boxShadow: `0 0 12px ${SPIRIT_RARITY_TOKENS[spirit.rarity ?? 'common'].mainColor}99, inset 0 0 6px rgba(255,255,255,0.7)` }} />
                      <div className="min-w-0 flex-1">
                        <div className="text-[14px] font-semibold text-white/90">{spirit.name}</div>
                        <div className="text-[11px] text-white/60">재고 {inventory[spirit.id] ?? 0} · {SPIRIT_RARITY_TOKENS[spirit.rarity ?? 'common'].ko}</div>
                      </div>
                      <button type="button" onClick={() => toggleDisplay(spirit.id)} className={`rounded-md border px-3 py-2 text-[12px] font-bold ${isDisplayed ? 'border-[#e1bd7c]/55 bg-[#80613c]/35 text-[#f2dfbd]' : 'border-white/15 bg-white/[0.04] text-white/70'}`}>
                        {isDisplayed ? '진열 중' : displayedSpiritIds.length >= DISPLAY_SLOT_LIMIT ? '가득 참' : '진열'}
                      </button>
                    </div>
                    {isDisplayed && (
                      <div className="mt-2 grid grid-cols-3 gap-2">
                        {[12, 18, 24].map(option => (
                          <button key={option} type="button" aria-pressed={price === option} onClick={() => setSalePrices(current => ({ ...current, [spirit.id]: option }))} className={`rounded border px-2 py-1.5 text-[11px] font-semibold ${price === option ? 'border-[#e1bd7c]/70 bg-[#80613c]/45 text-[#f2dfbd]' : 'border-white/10 bg-black/15 text-white/65'}`}>
                            {option} 코인
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="mt-4 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-4 text-center text-[14px] leading-relaxed text-white/70">판매할 정령이 없어요. 공방에서 먼저 정령을 제작해 주세요.</p>
          )}

          <button type="button" onClick={startMarket} disabled={displayedSpirits.length === 0} className="mt-4 h-12 shrink-0 rounded-md border border-[#e1bd7c]/60 bg-[#80613c]/50 text-[15px] font-bold text-[#f2dfbd] disabled:opacity-40">
            영업 시작
          </button>
          <button type="button" onClick={() => startTravel('returning')} className="mt-1 shrink-0 py-1.5 text-[12px] font-medium text-white/65">마차로 돌아가기</button>
        </div>
      )}

      {(phase === 'open' || phase === 'sale') && activeCustomer && (
        <>
          <motion.img
            key={activeCustomer.name}
            src={asset('assets/particle/merchant.png')}
            alt={activeCustomer.name}
            draggable={false}
            initial={{ x: 34, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
            className="pointer-events-none absolute bottom-[126px] left-[56%] z-[7] w-[36%] max-w-[190px] object-contain drop-shadow-[0_8px_18px_rgba(0,0,0,0.42)]"
          />
          <motion.div
            key={`${activeCustomer.name}-${phase}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute left-[48%] top-[435px] z-[9] w-[min(48%,250px)] rounded-xl border border-[#e7c68c]/50 bg-[rgba(19,22,32,0.94)] px-3 py-2.5 text-left shadow-[0_8px_22px_rgba(0,0,0,0.36)]"
          >
            <div className="text-[9px] font-semibold text-[#d9b979]">{activeCustomer.name}</div>
            <p aria-live="polite" className="mt-1 text-[11px] leading-relaxed text-[#f3e7d2]">
              {phase === 'sale'
                ? activeSale?.spiritId
                  ? `${activeSaleSpirit?.name ?? '정령'} 정령을 데려갈게요!`
                  : '마음에 드는 정령이 없네요.'
                : activeCustomer.request}
            </p>
            {phase === 'open' && <p className="mt-1 text-[9px] text-white/45">예산 {activeCustomer.budget} 코인</p>}
            {phase === 'sale' && activeSale?.spiritId && (
              <div className="mt-1.5 flex items-center justify-end gap-1 text-[13px] font-bold text-[#f3d996]">
                <img src={asset('assets/particle/money.png')} alt="" className="h-4 w-4 object-contain" />
                +{activeSale.price}
              </div>
            )}
            <span aria-hidden className="absolute -bottom-[6px] right-[68px] h-3 w-3 rotate-45 border-b border-r border-[#e7c68c]/50 bg-[#131620]" />
          </motion.div>
        </>
      )}

      {phase === 'summary' && (
        <div className="absolute left-1/2 top-1/2 z-[10] max-h-[calc(100%-40px)] w-[min(344px,calc(100%-24px))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-xl border border-[#e1bd7c]/50 bg-[rgba(14,17,24,0.94)] px-5 py-5 text-center shadow-[0_16px_38px_rgba(0,0,0,0.45)] backdrop-blur-md">
          <div className="text-[16px] font-bold text-[#dfbd81]">별빛 장터 · 영업 마감</div>
          <div className="mt-4 flex items-center justify-center gap-2.5">
            <img src={asset('assets/particle/money.png')} alt="" className="h-9 w-9 object-contain" />
            <span className="text-[38px] font-bold leading-none text-[#f2dfbd]">+{totalSales}</span>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <button type="button" onClick={() => setPhase('arrival')} className="h-12 rounded-md border border-white/20 text-[16px] font-bold text-white/80">다시 준비</button>
            <button type="button" onClick={() => startTravel('returning')} className="h-12 rounded-md border border-[#e1bd7c]/50 bg-[#80613c]/35 text-[16px] font-bold text-[#f2dfbd]">마차고</button>
          </div>
        </div>
      )}
    </div>
  )
}

function ScheduledTradeScreen() {
  const setScreen = useAppStore(state => state.setScreen)
  const scheduleState = useAppStore(state => state.scheduleState)
  const scheduleMarket = useAppStore(state => state.scheduleMarket)
  const coins = useAppStore(state => state.coins)
  const closeScheduleMarket = useAppStore(state => state.closeScheduleMarket)
  const finishScheduleDay = useAppStore(state => state.finishScheduleDay)
  const [notice, setNotice] = useState('')
  const finishLockRef = useRef(false)
  const trip = scheduleState.trip
  const day = trip.activeDay
  const assignment = day ? trip.assignments[day] : null
  const region = assignment ? DUNGEONS.find(item => item.id === assignment.regionId) : null
  const marketMatchesDay = scheduleMarket.tripId === trip.id && scheduleMarket.day === day
  const phase = marketMatchesDay ? scheduleMarket.phase : 'idle'
  const dayOrdinal = day ? SCHEDULE_WEEKDAYS.findIndex(item => item.id === day) + 1 : 1
  const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`

  const closeForDay = () => {
    if (!closeScheduleMarket()) {
      setNotice('영업을 마감하지 못했어요. 잠시 후 다시 시도해 주세요.')
      return
    }
    setNotice('')
  }

  const goToNextDay = () => {
    if (!day || finishLockRef.current) return
    finishLockRef.current = true
    if (!finishScheduleDay(day)) {
      finishLockRef.current = false
      setNotice('하루를 마감하지 못했어요. 영업 정산을 확인해 주세요.')
      return
    }
    setScreen('schedule')
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#10151b] text-white">
      <img
        src={asset('assets/background/wagon_bg.png')}
        alt=""
        aria-hidden="true"
        data-screen-editor-background
        className="absolute inset-0 h-full w-full object-cover"
        draggable={false}
      />
      <div className="absolute inset-0 bg-black/30" />
      <div aria-hidden className="pointer-events-none absolute inset-0 z-[3] opacity-70">
        <ParticlesCanvas density={0.00008} baseAlpha={0.1} swingAlpha={0.42} sizeScale={1.2} />
      </div>
      <TopBar title={phase === 'settlement' ? '영업 정산' : '호박 마차'} onBack={() => setScreen('schedule')} />

      <div className="absolute left-1/2 top-[70px] z-[10] w-[min(360px,calc(100%-24px))] -translate-x-1/2 rounded-lg border border-[#e1bd7c]/40 bg-[rgba(17,21,28,0.88)] px-3 py-2 text-center shadow-lg">
        <div className="text-[13px] font-bold text-[#f2dfbd]">{region?.name ?? '출장 지역'} · 출장 {dayOrdinal}일차</div>
        <div className="mt-1 flex justify-center gap-4 text-[10px] text-white/75">
          <span>오늘 매출 {scheduleMarket.revenue} 코인</span>
          <span>골드 {coins}</span>
        </div>
      </div>

      <div className="absolute bottom-[178px] left-1/2 z-[5] w-[120%] max-w-none -translate-x-1/2" style={{ aspectRatio: '1312 / 1199' }}>
        <img
          src={asset('assets/shop/wagon-travel-01.png')}
          alt="정면 호박 마차"
          className="absolute inset-0 h-full w-full object-fill"
          draggable={false}
        />
        <div className="absolute left-[37%] top-[57%] z-[2] grid h-[12%] w-[12%] place-items-center">
          <span className="rounded border border-dashed border-[#f1d29a]/65 bg-black/25 px-2 py-1 text-[9px] text-[#f1d29a]">빈 진열칸</span>
        </div>
      </div>

      {phase === 'settlement' ? (
        <div className="absolute bottom-4 left-1/2 z-[12] w-[min(360px,calc(100%-24px))] -translate-x-1/2 rounded-xl border border-[#e1bd7c]/50 bg-[rgba(14,17,24,0.96)] px-4 py-4 shadow-[0_16px_38px_rgba(0,0,0,0.45)]">
          <h2 className="text-center text-[16px] font-bold text-[#dfbd81]">영업 마감 · {region?.name ?? '출장 지역'}</h2>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px]">
            <div className="rounded-lg bg-white/[0.06] px-2 py-2"><div className="text-white/55">판매 수량</div><div className="mt-1 font-bold text-white">{scheduleMarket.salesCount}개</div></div>
            <div className="rounded-lg bg-white/[0.06] px-2 py-2"><div className="text-white/55">오늘 매출</div><div className="mt-1 font-bold text-[#f3d996]">{scheduleMarket.revenue}G</div></div>
            <div className="rounded-lg bg-white/[0.06] px-2 py-2"><div className="text-white/55">남은 상품</div><div className="mt-1 font-bold text-white">{scheduleMarket.returnedCount}개</div></div>
          </div>
          <p className="mt-2 text-center text-[9px] text-white/50">판매 골드는 이미 지급되어 정산에서 중복 지급되지 않습니다.</p>
          {notice && <p role="status" className="mt-2 text-center text-[10px] text-rose-200">{notice}</p>}
          <button type="button" onClick={goToNextDay} className="mt-3 h-11 w-full rounded-md border border-[#e1bd7c]/65 bg-[#80613c]/55 text-[14px] font-bold text-[#f2dfbd]">
            {dayOrdinal >= SCHEDULE_WEEKDAYS.length ? '출장 마무리' : '다음 날'}
          </button>
        </div>
      ) : (
        <div className="absolute bottom-4 left-1/2 z-[12] w-[min(360px,calc(100%-24px))] -translate-x-1/2 rounded-xl border border-[#e1bd7c]/45 bg-[rgba(14,17,24,0.94)] px-3 py-3 shadow-[0_16px_38px_rgba(0,0,0,0.42)]">
          <p className="text-center text-[12px] text-[#f2dfbd]">판매할 상품은 아직 준비 중입니다.</p>
          {notice && <p role="status" className="mt-2 text-center text-[10px] text-rose-200">{notice}</p>}
          <div className="mt-3">
            <button type="button" onClick={closeForDay} className="h-11 w-full rounded-md border border-white/25 bg-black/30 px-2 text-[12px] font-bold text-white/80">
              영업 마감
            </button>
          </div>
        </div>
      )}
    </div>
  )
}