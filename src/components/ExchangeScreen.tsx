import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import TopBar from './TopBar'
import ParticlesCanvas from './ParticlesCanvas'
import useAppStore, { EXCHANGE_MAX_REFRESH_PER_CYCLE, EXCHANGE_REFRESH_COSTS } from '../lib/store'
import { ITEMS } from '../data/items'
import { playCoinSound } from '../lib/coinSound'

type UiMessage = {
  id: number
  text: string
}

function formatRemaining(ms: number): string {
  const clamped = Math.max(0, ms)
  const totalSec = Math.floor(clamped / 1000)
  const hour = Math.floor(totalSec / 3600)
  const min = Math.floor((totalSec % 3600) / 60)
  const sec = totalSec % 60
  return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

export default function ExchangeScreen() {
  const a = (p: string) => `${import.meta.env.BASE_URL}${p.replace(/^\//, '')}`
  const goldIcon = a('assets/particle/money.png')
  const brownButtonBg = a('assets/particle/btn_bg_brown.png')
  const silverButtonBg = a('assets/particle/btn_bg_sliver.png')
  const exchange = useAppStore((s) => s.exchange)
  const coins = useAppStore((s) => s.coins)
  const auctionTickets = useAppStore((s) => s.auction.tickets)
  const ensureExchangeCycle = useAppStore((s) => s.ensureExchangeCycle)
  const refreshExchangeOffers = useAppStore((s) => s.refreshExchangeOffers)
  const buyExchangeOffer = useAppStore((s) => s.buyExchangeOffer)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [message, setMessage] = useState<UiMessage | null>(null)
  const [cycleError, setCycleError] = useState('')

  useEffect(() => {
    const updateCycle = () => {
      const result = ensureExchangeCycle()
      setCycleError(result.ok ? '' : '교환소 목록을 저장하지 못했어요. 저장을 다시 시도하고 있습니다.')
    }
    updateCycle()
    const interval = window.setInterval(() => {
      setNowMs(Date.now())
      updateCycle()
    }, 1000)
    return () => window.clearInterval(interval)
  }, [ensureExchangeCycle])

  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(null), 1300)
    return () => window.clearTimeout(timer)
  }, [message])

  const byId = useMemo(() => {
    return new Map(ITEMS.map((item) => [item.id, item]))
  }, [])

  const nextRefreshCost = exchange.refreshUsedCount < EXCHANGE_MAX_REFRESH_PER_CYCLE
    ? EXCHANGE_REFRESH_COSTS[exchange.refreshUsedCount]
    : null
  const canRefresh = nextRefreshCost !== null && coins >= nextRefreshCost

  const materialOffers = exchange.offers.filter((offer) => offer.kind === 'material')
  const ticketOffers = exchange.offers.filter((offer) => offer.kind === 'auctionTicket')
  const remainText = formatRemaining(exchange.cycleEndsAt - nowMs)

  const onRefresh = () => {
    const result = refreshExchangeOffers()
    if (result.ok) {
      playCoinSound()
      setMessage({ id: Date.now(), text: result.cost ? `새로고침 완료 (-${result.cost}G)` : '새 교환 목록으로 교체되었습니다.' })
      return
    }
    if (result.reason === 'limitReached') {
      setMessage({ id: Date.now(), text: '이번 주기의 새로고침을 모두 사용했습니다.' })
      return
    }
    if (result.reason === 'insufficientCoins') {
      setMessage({ id: Date.now(), text: '골드가 부족합니다.' })
      return
    }
    if (result.reason === 'storage') {
      setMessage({ id: Date.now(), text: '새로고침을 저장하지 못했어요. 골드는 차감되지 않았어요. 다시 시도해 주세요.' })
      return
    }
    setMessage({ id: Date.now(), text: '새로고침에 실패했습니다.' })
  }

  const onBuy = (offerId: string) => {
    const result = buyExchangeOffer(offerId)
    if (result.ok) {
      playCoinSound()
      setMessage({ id: Date.now(), text: '교환이 완료되었습니다.' })
      return
    }
    if (result.reason === 'alreadyPurchased') {
      setMessage({ id: Date.now(), text: '이미 교환한 상품입니다.' })
      return
    }
    if (result.reason === 'insufficientCoins') {
      setMessage({ id: Date.now(), text: '골드가 부족합니다.' })
      return
    }
    if (result.reason === 'storage') {
      setMessage({ id: Date.now(), text: '구매를 저장하지 못했어요. 골드는 차감되지 않았어요. 다시 시도해 주세요.' })
      return
    }
    if (result.reason === 'notFound') {
      setMessage({ id: Date.now(), text: '교환 목록이 바뀌었어요. 상품을 다시 선택해 주세요.' })
      return
    }
    setMessage({ id: Date.now(), text: '교환에 실패했습니다.' })
  }

  return (
    <div className="relative w-full h-full bg-black overflow-hidden">
      <img
        src={a('assets/background/book.png')}
        alt="교환소 배경"
        data-screen-editor-background
        className="absolute inset-0 w-full h-full object-cover"
      />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_10%,rgba(255,212,143,0.18),rgba(5,8,18,0.86)_62%)]" />

      <div className="absolute inset-0 z-[3] opacity-50 pointer-events-none">
        <ParticlesCanvas density={0.00006} baseAlpha={0.16} swingAlpha={0.55} sizeScale={1.15} />
      </div>

      <TopBar title="교환소" />

      <div className="absolute inset-0 z-10 pt-[98px] px-4 pb-6 overflow-y-auto">
        <div className="mx-auto w-full max-w-[360px]">
          <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 px-1">
            <div className="text-left">
              <p className="text-[14px] text-[#f1cf95]">다음 교체까지 (6시간)</p>
              <p className="mt-1 text-[26px] font-bold tracking-widest text-[#ffe3bc] tabular-nums">{remainText}</p>
            </div>
            {cycleError && <p className="mt-3 text-[12px] text-[#ffc1c1]" role="alert">{cycleError}</p>}

            <div className="w-[142px]">
              <div className="text-right text-[12px] text-[#f1cf95]">
                새로고침 {exchange.refreshUsedCount}/{EXCHANGE_MAX_REFRESH_PER_CYCLE}
              </div>
              <button
                type="button"
                onClick={onRefresh}
                disabled={!canRefresh || nextRefreshCost === null}
                className={`mt-1.5 h-8 w-full rounded-[6px] px-2 text-[12px] font-semibold transition ${
                  canRefresh && nextRefreshCost !== null
                    ? 'bg-[#7f5c2a] text-[#ffe3bc] hover:bg-[#906a30]'
                    : 'bg-[#3a2b17] text-[#b89b74]'
                }`}
              >
                {nextRefreshCost === null ? '새로고침 완료' : (
                  <span className="inline-flex items-center gap-1">
                    <span>새로고침</span>
                    <img src={goldIcon} alt="골드" className="h-3.5 w-3.5 object-contain" />
                    <span>{nextRefreshCost}</span>
                  </span>
                )}
              </button>
            </div>
          </div>

          <section className="mt-[80px]">
            <h3 className="px-1 text-[14px] font-semibold text-[#f6d7ab]">재료 교환</h3>
            <div className="mt-2 space-y-2">
              {materialOffers.map((offer) => {
                const item = byId.get(offer.receiveItemId)
                return (
                  <OfferRow
                    key={offer.id}
                    goldIcon={goldIcon}
                    brownButtonBg={brownButtonBg}
                    silverButtonBg={silverButtonBg}
                    icon={item?.icon ? a(item.icon) : a(`assets/item/it/it_${offer.receiveItemId}.png`)}
                    name={item?.name ?? offer.receiveItemId}
                    amount={offer.receiveAmount}
                    cost={offer.costCoins}
                    purchased={offer.purchased}
                    disabled={offer.purchased || coins < offer.costCoins}
                    onBuy={() => onBuy(offer.id)}
                  />
                )
              })}
            </div>
          </section>

          <section className="mt-6">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-[14px] font-semibold text-[#f6d7ab]">기타 교환</h3>
              <span className="text-[12px] text-[#f1cf95]">보유 경매권 {auctionTickets}장</span>
            </div>
            <div className="mt-2 space-y-2">
              {ticketOffers.map(offer => <OfferRow key={offer.id} goldIcon={goldIcon}
                brownButtonBg={brownButtonBg} silverButtonBg={silverButtonBg}
                icon={a('assets/particle/ticket.png')} iconClassName="h-8 w-8" name="경매권" amount={offer.receiveAmount} unit="장" cost={offer.costCoins}
                purchased={offer.purchased} disabled={offer.purchased || coins < offer.costCoins}
                onBuy={() => onBuy(offer.id)} />)}
            </div>
          </section>
        </div>
      </div>

      {message && (
        <motion.div
          key={message.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          className="absolute left-0 right-0 bottom-6 z-[30] mx-auto w-fit rounded-full border border-[#f8d5a4]/35 bg-[rgba(24,15,6,0.9)] px-4 py-2 text-[12px] text-[#ffe4bc]"
        >
          {message.text}
        </motion.div>
      )}
    </div>
  )
}

function OfferRow({
  goldIcon,
  brownButtonBg,
  silverButtonBg,
  icon,
  iconClassName = 'h-12 w-12',
  name,
  amount,
  unit = '개',
  cost,
  purchased,
  disabled,
  onBuy,
}: {
  goldIcon: string
  brownButtonBg: string
  silverButtonBg: string
  icon: string
  iconClassName?: string
  name: string
  amount: number
  unit?: '개' | '장'
  cost: number
  purchased: boolean
  disabled: boolean
  onBuy: () => void
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[rgba(9,12,26,0.62)] px-3 py-2">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center">
        <img src={icon} alt={name} className={`${iconClassName} object-contain`} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-bold text-[#f4d6ad]">{name} X{amount}</p>
      </div>
      <button
        type="button"
        onClick={onBuy}
        aria-label={purchased ? `${name} 교환 완료` : `${name} ${amount}${unit} ${cost}골드에 교환`}
        disabled={disabled}
        data-suppress-tap-sfx="true"
        className={`h-9 w-[106px] rounded-lg bg-cover bg-center bg-no-repeat px-2 text-[12px] font-semibold transition ${
          purchased
            ? 'text-[#d2d5da]'
            : disabled
              ? 'text-[#9f967f]'
              : 'text-[#f4d98a]'
        }`}
        style={{
          backgroundImage: `url(${purchased ? silverButtonBg : brownButtonBg})`,
          opacity: 1,
        }}
      >
        {purchased ? '완료' : (
          <span className="inline-flex items-center justify-center gap-1">
            <span>교환</span>
            <img src={goldIcon} alt="골드" className="h-3.5 w-3.5 object-contain" />
            <span>{cost}</span>
          </span>
        )}
      </button>
    </div>
  )
}
