import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { motion, useIsPresent, useReducedMotion } from 'framer-motion'
import { PERSON_IDS, getAppraiserHeartCount } from '../data/appraiserRelationships'
import { isBidderId } from '../data/bidderProfiles'
import { BUYERS, getBidder } from '../data/trade'
import type { PersonId } from '../data/trade'
import { ROWEN } from '../data/rowen'
import { CRAFTING_MATERIALS } from '../data/items'
import { MAIL_MAX_LENGTH, MAIL_POSTAGE, mailSendBlock, personGiftLabel } from '../data/mail'
import useAppStore from '../lib/store'
import CraftedItemIcon from './CraftedItemIcon'
import BidderIdleSprite from './BidderIdleSprite'
import GoldAmount from './GoldAmount'
import './AppraiserIdleSprite.css'
import './Mailbox.css'

export const personName = (person: PersonId) => person === 'rowen' ? ROWEN.name
  : isBidderId(person) ? getBidder(person).name : BUYERS[person].name

export function playMailboxSound(sound: 'paper' | 'send' | 'merchant_open') {
  try {
    const audio = new Audio(`${import.meta.env.BASE_URL}assets/sound/${sound}.mp3`)
    void audio.play().catch((error: unknown) => console.warn('우편 효과음을 재생하지 못했습니다.', error))
  } catch (error) {
    console.warn('우편 효과음을 재생하지 못했습니다.', error)
  }
}

function PersonPortrait({ person }: { person: PersonId }) {
  return <span className="mail-person-portrait" aria-hidden="true">
    {person === 'rowen'
      ? <span className="bidder-idle-sprite bidder-profile-sprite mail-rowen-portrait" style={{ backgroundImage: `url("${import.meta.env.BASE_URL}${ROWEN.portrait}")` }} />
      : isBidderId(person)
        ? <BidderIdleSprite id={person} className="bidder-profile-sprite" />
        : <span className={`mail-appraiser-portrait appraiser-idle-sprite is-${person}`}
          style={{ backgroundImage: `url("${import.meta.env.BASE_URL}${BUYERS[person].idlePortrait}")` }} />}
  </span>
}

const sendErrors = {
  invalid: '받는 사람과 편지 내용을 확인해 주세요.',
  locked: '하트가 한 개 이상인 인물에게만 보낼 수 있어요.',
  waiting: '답장이 올 때까지 새 편지를 보낼 수 없어요.',
  cooldown: '답장이 도착한 뒤 이틀이 지나야 다시 보낼 수 있어요.',
  daily: '편지는 하루에 한 통만 보낼 수 있어요.',
  insufficientCoins: '우편비가 부족해요.',
  invalidGift: '선택한 마법석을 보낼 수 없어요.',
  storage: '편지를 저장하지 못했어요. 다시 시도해 주세요.',
} as const

export default function Mailbox({ onClose, onOpenRowen }: { onClose: () => void; onOpenRowen: () => void }) {
  const reducedMotion = useReducedMotion()
  const isPresent = useIsPresent()
  const mail = useAppStore(state => state.mail)
  const rowenGift = useAppStore(state => state.rowen.gift)
  const relationships = useAppStore(state => state.appraiserRelationships)
  const inventory = useAppStore(state => state.inventory)
  const craftedItems = useAppStore(state => state.craftedItems)
  const auction = useAppStore(state => state.auction)
  const coins = useAppStore(state => state.coins)
  const sendLetter = useAppStore(state => state.sendLetter)
  const readLetter = useAppStore(state => state.readLetter)
  const claimLetterMaterial = useAppStore(state => state.claimLetterMaterial)
  const claimPersonGift = useAppStore(state => state.claimPersonGift)
  const [tab, setTab] = useState<'inbox' | 'write'>('inbox')
  const [person, setPerson] = useState<PersonId | ''>('')
  const [recipientOpen, setRecipientOpen] = useState(false)
  const [materialTipOpen, setMaterialTipOpen] = useState(false)
  const [text, setText] = useState('')
  const [gift, setGift] = useState('')
  const [giftOpen, setGiftOpen] = useState(false)
  const giftButtonRef = useRef<HTMLButtonElement>(null)
  const messageRef = useRef<HTMLTextAreaElement>(null)
  const recipientRef = useRef<HTMLDivElement>(null)
  const recipientButtonRef = useRef<HTMLButtonElement>(null)
  const restoreGiftFocus = useRef(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedGiftId, setSelectedGiftId] = useState<string | null>(null)
  const [materialReward, setMaterialReward] = useState<{ materialId: string; amount: number } | null>(null)
  const [error, setError] = useState('')
  const today = useAppStore(state => state.gameDay.date)
  const block = mailSendBlock(mail, today)
  const recipients = PERSON_IDS.filter(id => getAppraiserHeartCount(relationships[id].affinity) >= 1)
  const gifts = Object.values(craftedItems).filter(item => (inventory[item.id] ?? 0) > 0
    && !(auction.active?.status === 'pending' && auction.active.itemId === item.id))
  const selectedGift = craftedItems[gift]
  useEffect(() => {
    if (!giftOpen && restoreGiftFocus.current) {
      giftButtonRef.current?.focus()
      restoreGiftFocus.current = false
    }
  }, [giftOpen])
  useEffect(() => {
    if (!recipientOpen) return
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !recipientRef.current?.contains(event.target)) setRecipientOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [recipientOpen])
  const closeGiftPicker = () => {
    restoreGiftFocus.current = true
    setGiftOpen(false)
  }
  const dismissMailbox = (next: () => void) => {
    if (!isPresent) return
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    playMailboxSound('paper')
    next()
  }
  const closeMailbox = () => dismissMailbox(onClose)
  const changeTab = (next: 'inbox' | 'write') => {
    if (tab !== next) playMailboxSound('paper')
    setTab(next); setGiftOpen(false); setRecipientOpen(false); setMaterialTipOpen(false)
    setSelectedId(null); setSelectedGiftId(null); setError('')
  }
  const openWriteTab = () => {
    if (window.matchMedia('(pointer: coarse)').matches) {
      flushSync(() => changeTab('write'))
      messageRef.current?.focus()
    } else changeTab('write')
  }
  const selected = mail.letters.find(letter => letter.id === selectedId)
  const selectedPersonGift = mail.gifts?.find(entry => entry.id === selectedGiftId)
  const openLetter = (id: string) => {
    const result = readLetter(id)
    if (!result.ok) { setError(result.reason === 'storage' ? '답장을 저장하지 못했어요. 다시 시도해 주세요.' : '아직 도착하지 않은 답장이에요.'); return }
    setError('')
    setSelectedId(id)
  }

  return <motion.div className="mail-overlay" aria-hidden={!isPresent} style={{ pointerEvents: isPresent ? 'auto' : 'none' }}
    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reducedMotion ? 0 : .25 }}
    onKeyDown={event => {
    if (!isPresent) return
    if (event.key === 'Escape') {
      event.preventDefault()
      if (recipientOpen) { setRecipientOpen(false); recipientButtonRef.current?.focus() }
      else if (giftOpen) closeGiftPicker()
      else if (materialTipOpen) setMaterialTipOpen(false)
      else if (materialReward) setMaterialReward(null)
      else if (selectedGiftId) setSelectedGiftId(null)
      else if (selectedId) setSelectedId(null)
      else closeMailbox()
    }
    if (event.key === 'Tab') {
      const controls = event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), select:not(:disabled), textarea:not(:disabled)')
      const first = controls[0]
      const last = controls[controls.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }
  }}>
    <motion.section className="mail-window" role="dialog" aria-modal="true" aria-labelledby="mail-title"
      initial={{ scale: reducedMotion ? 1 : .85 }} animate={{ scale: 1 }} exit={{ scale: reducedMotion ? 1 : .85 }}
      transition={{ duration: reducedMotion ? 0 : .25, ease: 'easeInOut' }}
      style={{ backgroundImage: `linear-gradient(#fff9e8d9, #fff5ded9), url("${import.meta.env.BASE_URL}assets/background/paper_bg_light_v.png")` }}>
      <header className="mail-header">
        <h2 id="mail-title"><span aria-hidden="true">✦</span> 우편함 <span aria-hidden="true">✦</span></h2>
        <button type="button" autoFocus aria-label="우편함 닫기" onClick={closeMailbox}>×</button>
      </header>
      <div className="mail-tabs">
        <button type="button" aria-pressed={tab === 'inbox'} onClick={() => changeTab('inbox')}>받은 우편</button>
        <button type="button" aria-pressed={tab === 'write'} onClick={openWriteTab}>편지 쓰기</button>
      </div>
      <div className="mail-content">
        {tab === 'inbox' && (selectedPersonGift ? <div className="mail-letter">
          <button type="button" className="mail-back" onClick={() => { setSelectedGiftId(null); setError('') }}>← 목록으로</button>
          <section className="mail-letter-reply" aria-label="받은 선물">
            <p className="mail-letter-label">✦ {selectedPersonGift.delivery === 'visit' ? '방문 선물' : '선물 편지'}</p>
            <h3>To. 당신에게</h3>
            <p className="mail-date">{selectedPersonGift.date} 도착</p>
            <p className="mail-letter-text">늘 함께해 줘서 고마워요. 작은 선물을 준비했어요.</p>
            <p className="font-bold">{selectedPersonGift.reward.kind === 'gold'
              ? <GoldAmount amount={selectedPersonGift.reward.amount} /> : personGiftLabel(selectedPersonGift.reward)}
              {selectedPersonGift.claimed && ' · 수령 완료'}</p>
            <p className="mail-signature">From. <PersonPortrait person={selectedPersonGift.person} /> {personName(selectedPersonGift.person)}</p>
            {!selectedPersonGift.claimed && <button type="button" className="mail-send" onClick={() => {
              const result = claimPersonGift(selectedPersonGift.id)
              setError(result.ok ? '' : result.reason === 'manaFull' ? '마나가 가득 찼어요. 사용한 뒤 받아 주세요.'
                : result.reason === 'storage' ? '선물을 저장하지 못했어요. 다시 시도해 주세요.' : '받을 수 없는 선물이에요.')
            }}>선물 받기</button>}
            {error && <p role="alert" className="mail-error">{error}</p>}
          </section>
        </div> : selected ? <div className="mail-letter">
          <button type="button" className="mail-back" onClick={() => setSelectedId(null)}>← 목록으로</button>
          <section className="mail-letter-reply" aria-label="받은 답장">
            <p className="mail-letter-label">✦ 받은 답장</p>
            <h3>To. 당신에게</h3>
            <p className="mail-date">{selected.arrivalDay} 도착</p>
            <p className="mail-letter-text">{selected.reply}</p>
            {selected.materialRequest && <div className="mail-material-attachment">
              <p className="mail-letter-label">✦ 함께 온 재료</p>
              {selected.materialRequest.accepted ? <>
                <div className="mail-material-attachment-item">
                  <img src={`${import.meta.env.BASE_URL}assets/item/it/it_${selected.materialRequest.materialId}.png`}
                    alt="" draggable={false} />
                  <strong>{CRAFTING_MATERIALS.find(item => item.id === selected.materialRequest?.materialId)?.name}
                    ×{selected.materialRequest.amount}</strong>
                </div>
                {selected.materialRequest.claimed
                  ? <p className="mail-material-claimed">수령 완료</p>
                  : <button type="button" className="mail-send" onClick={() => {
                    const result = claimLetterMaterial(selected.id)
                    if (!result.ok) {
                      setError(result.reason === 'storage' ? '동봉된 재료를 저장하지 못했어요. 다시 시도해 주세요.'
                        : result.reason === 'inventoryFull' ? '재료 보유량이 가득 찼어요.' : '받을 수 없는 재료예요.')
                      return
                    }
                    setError('')
                    setMaterialReward({ materialId: result.materialId, amount: result.amount })
                  }}>함께 동봉 받기</button>}
              </> : <p className="mail-material-refused">요청한 재료를 동봉하지 못했어요.</p>}
            </div>}
            <p className="mail-signature">From. <PersonPortrait person={selected.person} /> {personName(selected.person)}</p>
          </section>
          <section className="mail-letter-sent" aria-label="내가 보낸 편지">
            <p className="mail-letter-label">✦ 내가 보낸 편지</p>
            <p className="mail-date">{selected.sentDay} 보냄</p>
            <p className="mail-letter-text">{selected.text}</p>
            {selected.giftName && <p className="mail-date">보낸 선물 · {selected.giftName}</p>}
          </section>
        </div> : <>
          {rowenGift && <button type="button" className="mail-list-item" onClick={() => dismissMailbox(onOpenRowen)}>
            <strong>로웬의 선물</strong><span>도착한 선물을 확인해 주세요</span>
          </button>}
          {[...(mail.gifts ?? [])].reverse().map(entry => <button key={entry.id} type="button" className="mail-list-item"
            onClick={() => { setSelectedGiftId(entry.id); setError('') }}>
            <strong><PersonPortrait person={entry.person} /> {personName(entry.person)}의 선물{!entry.claimed ? ' · 새 선물' : ''}</strong>
            <span>{entry.date} 도착 · {entry.claimed ? '수령 완료' : '선물 확인'}</span>
          </button>)}
          {[...mail.letters].reverse().map(letter => {
            const arrived = letter.arrivalDay <= today
            return <button key={letter.id} type="button" className="mail-list-item" disabled={!arrived}
              onClick={() => openLetter(letter.id)}>
              <strong><PersonPortrait person={letter.person} /> {personName(letter.person)} {arrived ? '답장' : '답장 기다리는 중'}{arrived && !letter.read ? ' · 새 우편' : ''}</strong>
              <span>{arrived ? `${letter.arrivalDay} 도착` : '1~2일 뒤 도착 예정'}</span>
            </button>
          })}
          {!rowenGift && !mail.letters.length && !mail.gifts?.length && <p className="mail-empty">아직 도착한 우편이 없어요.</p>}
        </>)}
        {tab === 'write' && (giftOpen ? <section className="mail-gift-picker" aria-label="선물할 마법석 선택">
          <div className="mail-gift-picker-header">
            <h3>선물할 마법석</h3>
            <button type="button" autoFocus onClick={closeGiftPicker} aria-label="선물 선택 닫기">×</button>
          </div>
          {gifts.length ? <div className="mail-gift-grid">
            {gifts.map(item => <button key={item.id} type="button" className="mail-gift-item"
              aria-label={`${item.name} 선택`} aria-pressed={gift === item.id}
              onClick={() => { setGift(item.id); closeGiftPicker() }}>
              <CraftedItemIcon materialIds={item.craftedMaterialIds} modifierMaterialId={item.modifierMaterialId}
                liquidSnapshot={item.liquidSnapshot} frame={item.frame} runeBoard={item.runeBoard}
                ornamentPosition={item.ornamentPosition} glowType={item.glowType} glowPoints={item.glowPoints}
                className="mail-gift-item-icon" />
              <span>{item.name}</span>
            </button>)}
          </div> : <p className="mail-empty">선물할 마법석이 없어요.</p>}
          <button type="button" className="mail-gift-none" onClick={() => { setGift(''); closeGiftPicker() }}>선물 없이 보내기</button>
        </section> : <form className="mail-form" onSubmit={event => {
          event.preventDefault()
          if (!person) { setError('받는 사람을 골라 주세요.'); return }
          const result = sendLetter(person, text, gift || null)
          if (!result.ok) { setError(sendErrors[result.reason]); return }
          playMailboxSound('send')
          setText(''); setGift(''); setPerson(''); setError(''); setTab('inbox')
        }}>
          <div className="mail-addressee">
            <span className="mail-addressee-label">To.</span>
            <div className="mail-recipient-select" ref={recipientRef} onBlur={event => {
              if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) setRecipientOpen(false)
            }}>
              <button ref={recipientButtonRef} type="button" className="mail-recipient-trigger"
                aria-label={person ? `받는 사람: ${personName(person)}` : '받는 사람'}
                aria-expanded={recipientOpen} aria-controls={recipientOpen ? 'mail-recipient-list' : undefined}
                onClick={() => setRecipientOpen(open => !open)}>
                {person ? personName(person) : '받는 사람'}<span aria-hidden="true" className="mail-recipient-arrow" />
              </button>
              {recipientOpen && <div id="mail-recipient-list" className="mail-recipient-list" role="group" aria-label="받는 사람 목록">
                <button type="button" className="mail-recipient-option" aria-pressed={!person}
                  onClick={() => { setPerson(''); setRecipientOpen(false); recipientButtonRef.current?.focus() }}>받는 사람</button>
                {recipients.map(id => <button key={id} type="button" className="mail-recipient-option" aria-pressed={person === id}
                  onClick={() => { setPerson(id); setRecipientOpen(false); recipientButtonRef.current?.focus() }}>{personName(id)}</button>)}
              </div>}
            </div>
            <span className="mail-recipient-hint">호감도 하트 한 개 이상</span>
          </div>
          <label className="sr-only" htmlFor="mail-message">편지</label>
          <textarea ref={messageRef} id="mail-message" value={text} onChange={event => setText(event.target.value)} maxLength={MAIL_MAX_LENGTH}
            placeholder="전하고 싶은 이야기를 적어 주세요." rows={7} />
          <span className="mail-help mail-char-count">{text.length} / {MAIL_MAX_LENGTH}</span>
          <div className="mail-tip">
            <button type="button" className="mail-tip-button" aria-label="재료 요청 TIP"
              aria-expanded={materialTipOpen} aria-controls="mail-material-tip"
              aria-describedby={materialTipOpen ? 'mail-material-tip' : undefined}
              onClick={() => setMaterialTipOpen(open => !open)}>TIP</button>
            {materialTipOpen && <p id="mail-material-tip" className="mail-tip-tooltip" role="tooltip">
              친한 사이라면 편지에 재료 이야기를 살짝 꺼내 봐도 좋겠죠?
            </p>}
          </div>
          <div className="mail-compose-footer">
            <div className="mail-gift-slot">
              <button ref={giftButtonRef} type="button" className="mail-gift-button"
                aria-label={selectedGift ? `선물 변경: ${selectedGift.name}` : '마법석 선물 선택'}
                onClick={() => setGiftOpen(true)}>
                {selectedGift ? <CraftedItemIcon materialIds={selectedGift.craftedMaterialIds} modifierMaterialId={selectedGift.modifierMaterialId}
                  liquidSnapshot={selectedGift.liquidSnapshot} frame={selectedGift.frame} runeBoard={selectedGift.runeBoard}
                  ornamentPosition={selectedGift.ornamentPosition} glowType={selectedGift.glowType} glowPoints={selectedGift.glowPoints}
                  className="mail-gift-selected" /> : <span aria-hidden="true">+</span>}
              </button>
              <span>{selectedGift?.name ?? '선물'}</span>
            </div>
          </div>
          {block && <p className="mail-help">{sendErrors[block]}</p>}
          <button type="submit" className="mail-send" disabled={Boolean(block) || !person || !text.trim() || coins < MAIL_POSTAGE}>
            편지 보내기 · <GoldAmount amount={MAIL_POSTAGE} />
          </button>
          {coins < MAIL_POSTAGE && <p className="mail-help">우편비가 부족해요.</p>}
        </form>)}
        {error && <p className="mail-error" role="alert">{error}</p>}
      </div>
      {materialReward && <div className="mail-material-reward-overlay">
        <section className="mail-material-reward" role="dialog" aria-labelledby="mail-material-reward-title">
          <p id="mail-material-reward-title">재료 획득</p>
          <img src={`${import.meta.env.BASE_URL}assets/item/it/it_${materialReward.materialId}.png`} alt="" draggable={false} />
          <strong>{CRAFTING_MATERIALS.find(item => item.id === materialReward.materialId)?.name} ×{materialReward.amount}</strong>
          <button type="button" autoFocus onClick={() => setMaterialReward(null)}>확인</button>
        </section>
      </div>}
    </motion.section>
  </motion.div>
}
