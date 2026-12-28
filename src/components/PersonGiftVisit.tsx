import { useState } from 'react'
import useAppStore from '../lib/store'
import { personGiftLabel } from '../data/mail'
import { ROWEN } from '../data/rowen'
import { BUYERS } from '../data/trade'
import { isBidderId } from '../data/bidderProfiles'
import { formatDialogue } from '../lib/dialogueText'
import BidderIdleSprite from './BidderIdleSprite'
import GoldAmount from './GoldAmount'
import DialogueSound from './DialogueSound'
import { personName } from './Mailbox'
import './AppraiserIdleSprite.css'
import './RowenVisit.css'

export default function PersonGiftVisit({ id, onClose }: { id: string; onClose: () => void }) {
  const gift = useAppStore(state => state.mail.gifts?.find(entry => entry.id === id))
  const claim = useAppStore(state => state.claimPersonGift)
  const dismiss = useAppStore(state => state.dismissPersonGiftVisit)
  const [error, setError] = useState('')
  if (!gift) return null

  const close = () => {
    if (!dismiss(id).ok) {
      setError('방문을 저장하지 못했어요. 다시 시도해 주세요.')
      return
    }
    onClose()
  }
  const receive = () => {
    const result = claim(id)
    setError(result.ok ? '' : result.reason === 'manaFull' ? '마나가 가득 찼어요. 사용한 뒤 우편함에서 받아 주세요.'
      : result.reason === 'storage' ? '선물을 저장하지 못했어요. 다시 시도해 주세요.' : '받을 수 없는 선물이에요.')
  }
  const name = personName(gift.person)
  const portrait = gift.person === 'rowen'
    ? <span className="bidder-idle-sprite h-full w-full" style={{ backgroundImage: `url("${import.meta.env.BASE_URL}${ROWEN.portrait}")` }} />
    : isBidderId(gift.person)
      ? <BidderIdleSprite id={gift.person} className="h-full w-full" />
      : <span className={`appraiser-idle-sprite is-${gift.person} block h-full w-full`}
        style={{ backgroundImage: `url("${import.meta.env.BASE_URL}${BUYERS[gift.person].idlePortrait}")` }} />

  return <div className="rowen-visit-overlay" role="dialog" aria-modal="true" aria-labelledby="person-gift-title">
    <header className="rowen-visit-header">
      <h2 id="person-gift-title">{name}의 방문</h2>
      <p className="rowen-visit-reward">
        {gift.reward.kind === 'gold' ? <GoldAmount amount={gift.reward.amount} /> : personGiftLabel(gift.reward)}
        {gift.claimed && ' 획득'}
      </p>
    </header>
    <section className="rowen-visit-stage">
      <button type="button" className="rowen-visit-close" aria-label="닫기" onClick={close}>×</button>
      <span role="img" aria-label={name} className="rowen-visit-portrait">{portrait}</span>
      <img src={`${import.meta.env.BASE_URL}assets/background/event_back.png`} alt="" className="rowen-visit-background" draggable={false} />
      <strong className="rowen-visit-name">{name}</strong>
      <div className="rowen-visit-dialogue">
        <DialogueSound text={gift.claimed ? '마음에 들었으면 좋겠어요. 다음에 또 만나요!' : '늘 함께해 줘서 고마워요. 작은 선물을 준비했어요.'} />
        <p>{formatDialogue(gift.claimed ? '“마음에 들었으면 좋겠어요. 다음에 또 만나요!”' : '“늘 함께해 줘서 고마워요. 작은 선물을 준비했어요.”')}</p>
        {error && <p role="alert" className="text-xs text-[#8b221d]">{error}</p>}
      </div>
      <div className="rowen-visit-actions">
        <button type="button" onClick={gift.claimed ? close : receive}>{gift.claimed ? '확인' : '선물 받기'}</button>
      </div>
    </section>
  </div>
}
