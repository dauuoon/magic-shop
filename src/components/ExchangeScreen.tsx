import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { motion, useReducedMotion } from 'framer-motion'
import TopBar from './TopBar'
import { CRAFTING_MATERIALS } from '../data/items'
import { getBarterChoiceProposals, getBarterItemValue, getBarterProposal, getBarterSelectionValue } from '../data/barter'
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
  const complete = useAppStore(s => s.completeBarter)
  const chapterPhase = useAppStore(s => s.chapterOne.phase)
  const [selected, setSelected] = useState<Record<string, number>>({})
  const [choiceId, setChoiceId] = useState<string | null>(null)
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

  useEffect(() => { setSelected({}); setChoiceId(null) }, [barter?.day])

  const materials = CRAFTING_MATERIALS.filter(item => (inventory[item.id] ?? 0) > 0)
  const stones = getOwnedTradeStones(craftedItems, inventory).filter(([id]) =>
    getBarterItemValue(id, craftedItems, appraisals, auction) !== null)
  const itemName = (id: string) => CRAFTING_MATERIALS.find(item => item.id === id)?.name ?? craftedItems[id]?.name ?? id
  const valueOf = (id: string) => getBarterItemValue(id, craftedItems, appraisals, auction) ?? 0
  const selectedCount = Object.keys(selected).length
  const total = getBarterSelectionValue(selected, inventory, craftedItems, appraisals, auction)
  useEffect(() => { setChoiceId(null) }, [chapterPhase, total])
  const choices = chapterPhase === 'craft' && total !== null ? getBarterChoiceProposals(total, selected) : []
  const randomOffer = barter && total !== null ? getBarterProposal(barter.offer, total, selected) : null
  const offer = (choiceId ? choices.find(proposal => proposal.id === choiceId) : null) ?? randomOffer
  const enough = Boolean(offer)
  const offerName = offer?.kind === 'auctionTicket' ? '경매권'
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
    setNotice('')
    setChoiceId(null)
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
    if (!offer || !barter || !enough) return
    const result = complete(offer.id, selected, barter?.day)
    if (result.ok) {
      playExchangeSound('percent')
      setSelected({})
      setChoiceId(null)
      setNotice('')
    } else {
      setNotice(result.reason === 'storage' ? '저장하지 못했어요. 물건은 차감되지 않았어요.'
        : result.reason === 'completed' ? '이미 교환한 제안이에요.' : '제안이나 가방이 변경되었어요. 다시 확인해 주세요.')
    }
  }
  const resetSelection = () => {
    setSelected({})
    setChoiceId(null)
    setNotice('')
    setFlight(null)
    setDrag(null)
    dragRef.current = null
    setMovement(count => count + 1)
  }

  return <div className="exchange-screen">
    <img className="exchange-background" src={asset('assets/background/book.png')} alt="" data-screen-editor-background />
    <TopBar title="교환소" />
    <main className="exchange-content">
      <header className="exchange-heading">
        <div><strong>오늘의 물물 교환</strong></div>
      </header>
      {barter && <>
        <section className="exchange-scale" aria-label="물물교환 저울">
          <div className="exchange-scale-light" />
          <svg className="exchange-scale-post" viewBox="55 28 500 545" preserveAspectRatio="none" aria-hidden="true">
            <defs><clipPath id="exchange-scale-post-clip"><path d="M0 0 H500 V450 H560 V600 H0 Z" /></clipPath></defs>
            <image href={asset('assets/particle/scale.png')} width="1774" height="887" clipPath="url(#exchange-scale-post-clip)" />
          </svg>
          <motion.div key={movement} className="exchange-beam-wrap"
            initial={false}
            animate={{ rotate: selectedCount === 0 ? 0 : reducedMotion ? (enough ? 0 : 7) : [enough ? 0 : 7, enough ? -3 : 10, enough ? 1 : 6, enough ? 0 : 7] }}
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
                {offer && <span>
                  {offer.kind === 'material' && offer.itemId
                    ? icon(offer.itemId)
                    : <img src={asset('assets/particle/ticket.png')} alt="" />}
                  {offer.amount > 1 && <small>{offer.amount}</small>}
                </span>}
              </div>
              <ScalePart className="exchange-dish" viewBox="818 685 602 140" />
            </div>
          </motion.div>
        </section>
        <div className="exchange-value"><span>올린 가치 / 제안 가치</span><strong>{total ?? 0} / {offer?.value ?? '—'}</strong></div>
        <div className="exchange-offer"><span>교환 제안</span><strong>{barter.completed ? '오늘의 교환 완료' : offer ? `${offerName} ${offer.amount}${offer.kind === 'material' ? '개' : '장'}` : selectedCount ? '맞는 제안 없음' : '가방에서 교환할 물건을 올려 주세요'}</strong></div>
        {chapterPhase === 'craft' && !barter.completed && <section aria-label="제1장 재료 선택" className="mt-2 rounded-lg border border-[#bd986555] p-2 text-xs">
          <p className="mb-2 text-[#c7b397]">제1장 재료 선택 · 올린 물건의 가치에 맞는 제안만 선택할 수 있어요.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={!choiceId || !choices.some(proposal => proposal.id === choiceId)}
              className="rounded border border-[#b68b5a77] px-2 py-1 aria-pressed:bg-[#9b7240]"
              onClick={() => { setChoiceId(null); setNotice('') }}>기존 제안</button>
            {(['star', 'wind'] as const).map(id => {
              const proposal = choices.find(entry => entry.itemId === id)
              return <button key={id} type="button" disabled={!proposal} aria-pressed={Boolean(proposal && choiceId === proposal.id)}
                className="rounded border border-[#b68b5a77] px-2 py-1 aria-pressed:bg-[#9b7240] disabled:opacity-40"
                onClick={() => { if (proposal) { setChoiceId(proposal.id); setNotice('') } }}>
                {itemName(id)} {proposal ? `${proposal.amount}개 · 가치 ${proposal.value}` : '제안 없음'}
              </button>
            })}
          </div>
        </section>}
        {(selectedCount > 0 || barter.completed) && <div className="exchange-selected" aria-label="저울에 올린 물건">
          {selectedCount === 0 ? <p>오늘의 교환을 마쳤어요.</p>
            : Object.entries(selected).map(([id, count]) => <div key={id}><span>{itemName(id)} <small>가치 {valueOf(id)}</small></span><button type="button" onClick={() => change(id, -1)} aria-label={`${itemName(id)} 빼기`}>−</button><b>{count}</b><button type="button" data-suppress-tap-sfx="true" onClick={() => change(id, 1)} disabled={count >= (inventory[id] ?? 0)} aria-label={`${itemName(id)} 더하기`}>+</button></div>)}
        </div>}
        <button className="exchange-confirm" type="button" data-suppress-tap-sfx="true" onClick={onComplete} disabled={!enough || barter.completed}>
          {barter.completed ? '교환 완료' : enough ? '교환하기' : '제안 대기 중'}
        </button>
        {!barter.completed && offer && total !== null && <p className="exchange-warning">교환하면 가치 {total - offer.value}만큼 손해예요.</p>}
        {!barter.completed && selectedCount > 0 && !offer && <p className="exchange-warning">맞는 제안이 없어요. 물건을 더 올리거나 바꿔 주세요.</p>}
      </>}
      {notice && <p className="exchange-notice" role="status">{notice}</p>}
      <section className="exchange-bag" aria-label="내 가방">
        <div className="exchange-bag-heading">
          <h2>내 가방</h2>
          <button type="button" onClick={resetSelection} disabled={!selectedCount || barter?.completed} aria-label="올린 물건 초기화"
            className="absolute right-0 h-8 w-8 overflow-hidden rounded-full border-[2px] border-[#caa56e]/70 shadow-[0_8px_20px_rgba(0,0,0,0.35)] active:scale-95 disabled:opacity-45">
            <img src={asset('assets/particle/btn_bg_brown.png')} alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
            <span className="relative z-[1] inline-block -translate-y-[2px] text-[14px] font-extrabold leading-none text-[#d4bb8e]">↺</span>
          </button>
        </div>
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
