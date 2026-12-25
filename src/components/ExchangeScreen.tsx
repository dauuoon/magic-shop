import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { motion, useReducedMotion } from 'framer-motion'
import TopBar from './TopBar'
import { CRAFTING_MATERIALS } from '../data/items'
import { getBarterItemValue } from '../data/barter'
import { getOwnedTradeStones } from '../data/trade'
import useAppStore from '../lib/store'
import { playStoneDropSound } from '../lib/stoneDropSound'
import { TradeStoneIcon } from './TradeStoneBag'
import './ExchangeScreen.css'

type Flight = { id: string; key: number; x: number; y: number; targetX: number; targetY: number }
type Drag = { id: string; x: number; y: number; startX: number; startY: number }

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`

function playExchangeSound(name: 'drop' | 'percent') {
  const sound = new Audio(asset(`assets/sound/${name}.mp3`))
  void sound.play().catch((error: unknown) => console.warn('교환소 효과음을 재생하지 못했습니다.', error))
}

function ScalePart({ viewBox, className }: { viewBox: string; className: string }) {
  return <svg className={className} viewBox={viewBox} preserveAspectRatio="none" aria-hidden="true">
    <image href={asset('assets/particle/scale.png')} width="1774" height="887" />
  </svg>
}

export default function ExchangeScreen() {
  const barter = useAppStore(s => s.barter)
  const inventory = useAppStore(s => s.inventory)
  const craftedItems = useAppStore(s => s.craftedItems)
  const appraisals = useAppStore(s => s.stoneAppraisals)
  const auction = useAppStore(s => s.auction)
  const ensure = useAppStore(s => s.ensureBarter)
  const refresh = useAppStore(s => s.refreshBarter)
  const complete = useAppStore(s => s.completeBarter)
  const [selected, setSelected] = useState<Record<string, number>>({})
  const [notice, setNotice] = useState('')
  const [flight, setFlight] = useState<Flight | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [movement, setMovement] = useState(0)
  const plateRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<Drag | null>(null)
  const reducedMotion = useReducedMotion()

  useEffect(() => {
    const update = () => {
      if (!ensure().ok) setNotice('교환 제안을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.')
    }
    update()
    const timer = window.setInterval(update, 1000)
    return () => window.clearInterval(timer)
  }, [ensure])

  useEffect(() => { setSelected({}) }, [barter?.day, barter?.offer.id])

  const materials = CRAFTING_MATERIALS.filter(item => (inventory[item.id] ?? 0) > 0)
  const stones = getOwnedTradeStones(craftedItems, inventory).filter(([id]) =>
    getBarterItemValue(id, craftedItems, appraisals, auction) !== null)
  const itemName = (id: string) => CRAFTING_MATERIALS.find(item => item.id === id)?.name ?? craftedItems[id]?.name ?? id
  const valueOf = (id: string) => getBarterItemValue(id, craftedItems, appraisals, auction) ?? 0
  const total = Object.entries(selected).reduce((sum, [id, count]) => sum + valueOf(id) * count, 0)
  const offer = barter?.offer
  const enough = Boolean(offer && total >= offer.requiredValue)
  const offerName = offer?.kind === 'auctionTicket' ? '경매권' : offer?.kind === 'refreshTicket' ? '무료 새로고침권'
    : offer?.itemId ? `${itemName(offer.itemId)} 묶음` : ''

  const icon = (id: string, className = '') => craftedItems[id]
    ? <TradeStoneIcon item={craftedItems[id]} className={className} />
    : <img className={className} src={asset(`assets/item/it/it_${id}.png`)} alt="" draggable={false} />

  const change = (id: string, delta: number) => {
    if (delta > 0 && (selected[id] ?? 0) < (inventory[id] ?? 0)) {
      if (craftedItems[id]) playStoneDropSound()
      else playExchangeSound('drop')
    }
    setSelected(current => {
      const count = Math.min(inventory[id] ?? 0, Math.max(0, (current[id] ?? 0) + delta))
      const next = { ...current }
      if (count) next[id] = count
      else delete next[id]
      return next
    })
    setMovement(count => count + 1)
  }

  const place = (id: string, x: number, y: number) => {
    if ((selected[id] ?? 0) >= (inventory[id] ?? 0) || barter?.completed) return
    const target = plateRef.current?.getBoundingClientRect()
    if (target && !reducedMotion) setFlight({ id, key: Date.now(), x, y, targetX: target.left + target.width / 2, targetY: target.top + target.height / 2 })
    change(id, 1)
  }

  const startDrag = (event: PointerEvent<HTMLButtonElement>, id: string) => {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = { id, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY }
  }
  const moveDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const current = dragRef.current
    if (!current) return
    const next = { ...current, x: event.clientX, y: event.clientY }
    dragRef.current = next
    if (Math.hypot(next.x - next.startX, next.y - next.startY) > 8) setDrag(next)
  }
  const endDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const current = dragRef.current
    dragRef.current = null
    setDrag(null)
    if (!current) return
    const moved = Math.hypot(event.clientX - current.startX, event.clientY - current.startY) > 8
    const target = plateRef.current?.getBoundingClientRect()
    if (!moved || (target && event.clientX >= target.left && event.clientX <= target.right
      && event.clientY >= target.top && event.clientY <= target.bottom)) place(current.id, event.clientX, event.clientY)
  }

  const onComplete = () => {
    if (!offer || !enough) return
    if (total > offer.requiredValue && !window.confirm(`초과한 가치 ${total - offer.requiredValue}는 반환되지 않아요. 교환할까요?`)) return
    const result = complete(offer.id, selected, barter?.day)
    if (result.ok) {
      playExchangeSound('percent')
      setSelected({})
      setNotice('')
    } else {
      setNotice(result.reason === 'storage' ? '저장하지 못했어요. 물건은 차감되지 않았어요.'
        : result.reason === 'completed' ? '이미 교환한 제안이에요.' : '제안이나 가방이 변경되었어요. 다시 확인해 주세요.')
    }
  }
  const onRefresh = () => {
    if (!offer || !window.confirm('무료 새로고침권 1장을 사용해 제안을 바꿀까요? 올려둔 물건은 가방에 남아요.')) return
    const result = refresh(offer.id)
    if (result.ok) {
      setSelected({})
      setNotice('새로운 교환 제안이 도착했어요.')
    } else setNotice(result.reason === 'storage' ? '저장하지 못했어요. 새로고침권은 차감되지 않았어요.'
      : result.reason === 'noTicket' ? '무료 새로고침권이 없어요.' : '제안이 바뀌었어요. 다시 확인해 주세요.')
  }

  return <div className="exchange-screen">
    <img className="exchange-background" src={asset('assets/background/book.png')} alt="" data-screen-editor-background />
    <TopBar title="교환소" />
    <main className="exchange-content">
      <header className="exchange-heading">
        <div><strong>오늘의 물물 교환</strong></div>
        <button type="button" onClick={onRefresh} disabled={!barter || barter.refreshTickets < 1}>새로고침권 {barter?.refreshTickets ?? 0}장</button>
      </header>
      {offer && <>
        <section className="exchange-scale" aria-label="물물교환 저울">
          <div className="exchange-scale-light" />
          <svg className="exchange-scale-post" viewBox="55 28 500 545" preserveAspectRatio="none" aria-hidden="true">
            <defs><clipPath id="exchange-scale-post-clip"><path d="M0 0 H500 V450 H560 V600 H0 Z" /></clipPath></defs>
            <image href={asset('assets/particle/scale.png')} width="1774" height="887" clipPath="url(#exchange-scale-post-clip)" />
          </svg>
          <motion.div key={movement} className="exchange-beam-wrap"
            initial={false}
            animate={{ rotate: reducedMotion ? (enough ? 0 : 7) : [enough ? 0 : 7, enough ? -3 : 10, enough ? 1 : 6, enough ? 0 : 7] }}
            transition={{ duration: .55 }}>
            <ScalePart className="exchange-beam" viewBox="530 224 1192 103" />
            <div className={`exchange-pan exchange-pan-left ${enough ? 'is-ready' : ''}`} ref={plateRef}>
              <ScalePart className="exchange-rod exchange-rod-left" viewBox="1562 457 35 378" />
              <ScalePart className="exchange-rod exchange-rod-right" viewBox="1562 457 35 378" />
              <div className="exchange-pan-items">
                {Object.entries(selected).slice(0, 5).map(([id, count]) => <span key={id}>{icon(id)}{count > 1 && <small>{count}</small>}</span>)}
              </div>
              <ScalePart className="exchange-dish" viewBox="98 685 600 140" />
            </div>
            <div className="exchange-pan exchange-pan-right">
              <ScalePart className="exchange-rod exchange-rod-left" viewBox="1562 457 35 378" />
              <ScalePart className="exchange-rod exchange-rod-right" viewBox="1562 457 35 378" />
              <div className="exchange-offer-icon">
                <span>
                  {offer.kind === 'material' && offer.itemId
                    ? icon(offer.itemId)
                    : <><img src={asset('assets/particle/ticket.png')} alt="" />{offer.kind === 'refreshTicket' && <b>↻</b>}</>}
                  {offer.amount > 1 && <small>{offer.amount}</small>}
                </span>
              </div>
              <ScalePart className="exchange-dish" viewBox="818 685 602 140" />
            </div>
          </motion.div>
        </section>
        <div className="exchange-value"><span>교환 가치 / 필요 가치</span><strong>{total} / {offer.requiredValue}</strong></div>
        <div className="exchange-offer"><span>오늘의 제안</span><strong>{offerName} {offer.amount}{offer.kind === 'material' ? '개' : '장'}</strong></div>
        <div className="exchange-selected" aria-label="저울에 올린 물건">
          {Object.entries(selected).length === 0 ? <p>가방에서 물건을 탭하거나 왼쪽 접시로 끌어 올려 주세요.</p>
            : Object.entries(selected).map(([id, count]) => <div key={id}><span>{itemName(id)} <small>가치 {valueOf(id)}</small></span><button type="button" onClick={() => change(id, -1)} aria-label={`${itemName(id)} 빼기`}>−</button><b>{count}</b><button type="button" data-suppress-tap-sfx="true" onClick={() => change(id, 1)} disabled={count >= (inventory[id] ?? 0)} aria-label={`${itemName(id)} 더하기`}>+</button></div>)}
        </div>
        <button className="exchange-confirm" type="button" data-suppress-tap-sfx="true" onClick={onComplete} disabled={!enough || barter.completed}>
          {barter.completed ? '교환 완료' : enough ? '교환하기' : `${offer.requiredValue - total}만큼 부족`}
        </button>
        {enough && total > offer.requiredValue && !barter.completed && <p className="exchange-warning">초과 가치는 반환되지 않아요.</p>}
      </>}
      {notice && <p className="exchange-notice" role="status">{notice}</p>}
      <section className="exchange-bag" aria-label="내 가방">
        <h2>내 가방</h2>
        <div className="exchange-bag-grid">
          {[...materials.map(item => item.id), ...stones.map(([id]) => id)].map(id => <button key={id} type="button"
            disabled={barter?.completed || (selected[id] ?? 0) >= (inventory[id] ?? 0)} data-suppress-tap-sfx="true"
            aria-label={`${itemName(id)} 올리기, 가치 ${valueOf(id)}, 보유 ${inventory[id]}개`}
            onPointerDown={event => startDrag(event, id)} onPointerMove={moveDrag} onPointerUp={endDrag}
            onPointerCancel={() => { dragRef.current = null; setDrag(null) }}
            onClick={event => { if (event.detail === 0) { const rect = event.currentTarget.getBoundingClientRect(); place(id, rect.left + rect.width / 2, rect.top + rect.height / 2) } }}>
            {icon(id)}<span>{itemName(id)}</span><small>{inventory[id]}개 · {valueOf(id)}</small>
          </button>)}
          {!materials.length && !stones.length && <p>교환할 수 있는 물건이 없어요.</p>}
        </div>
      </section>
    </main>
    {(drag || flight) && createPortal(drag
      ? <div className="exchange-flying" style={{ left: drag.x, top: drag.y }}>{icon(drag.id)}</div>
      : flight && <motion.div key={flight.key} className="exchange-flying" initial={{ left: flight.x, top: flight.y, scale: 1 }}
        animate={{ left: flight.targetX, top: flight.targetY, scale: .65 }} transition={{ duration: .35 }}
        onAnimationComplete={() => setFlight(null)}>{icon(flight.id)}</motion.div>, document.body)}
  </div>
}
