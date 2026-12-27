import type { ReactNode } from 'react'
import { ROWEN } from '../data/rowen'
import { BUYERS } from '../data/trade'
import { CHAPTER_ONE_LETTER_IMAGE } from '../data/chapterOne'
import { playMailboxSound } from '../lib/mailboxSound'
import { formatDialogue } from '../lib/dialogueText'
import './BidderIdleSprite.css'
import './AppraiserIdleSprite.css'
import './ChapterOneScene.css'

export type ChapterOneSceneFrame = {
  image: 'postbox.png' | 'letter-close.png' | 'letter-close-bright.png' | 'stamp.png' | 'stamp-bright.png' | 'letter-open.png' | 'map2.png'
  alt: string
  speaker: string
  speakerId?: 'rowen' | 'serena' | 'edwin'
  dialogue: string
}

export default function ChapterOneScene({ frame, actionLabel, onAdvance, onClose, error, stone }: {
  frame: ChapterOneSceneFrame
  actionLabel: string
  onAdvance: () => void
  onClose: () => void
  error?: string
  stone?: ReactNode
}) {
  const person = frame.speakerId
  const portrait = person === 'rowen' ? ROWEN.portrait : person ? BUYERS[person].idlePortrait : null
  const image = frame.image === 'letter-close.png' ? CHAPTER_ONE_LETTER_IMAGE : `assets/story/story1/${frame.image}`
  const glowing = frame.image === 'letter-close-bright.png' || frame.image === 'stamp-bright.png'

  return <div className="chapter-one-scene" role="dialog" aria-modal="true" aria-label="제1장 이야기">
    <button type="button" className="chapter-one-scene-close" aria-label="이야기 닫기" data-suppress-tap-sfx="true"
      onClick={() => { playMailboxSound('paper'); onClose() }}>×</button>
    <div className={`chapter-one-scene-art${glowing ? ' is-glowing' : ''}`} key={frame.image}>
      <img src={`${import.meta.env.BASE_URL}${image}`} alt={frame.alt} draggable={false}
        onError={() => console.error('제1장 이미지를 불러오지 못했습니다.', frame.image)} />
      {stone && <span className="chapter-one-scene-starlight" aria-label="제작한 마법석">{stone}</span>}
    </div>
    <div className="chapter-one-scene-caption" aria-live="polite">
      <strong className="chapter-one-scene-speaker">
        {portrait && <span className="chapter-one-scene-avatar" aria-hidden="true">
          <span className={person === 'rowen' ? 'bidder-idle-sprite' : `appraiser-idle-sprite is-${person}`}
            style={{ backgroundImage: `url("${import.meta.env.BASE_URL}${portrait}")` }} />
        </span>}
        {frame.speaker}
      </strong>
      <p>{formatDialogue(frame.dialogue)}</p>
      {error && <p className="chapter-one-scene-error" role="alert">{error}</p>}
      <button type="button" data-suppress-tap-sfx="true"
        onClick={() => { playMailboxSound('paper'); onAdvance() }}><span>{actionLabel}</span></button>
    </div>
  </div>
}
