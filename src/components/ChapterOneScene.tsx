import { createPortal } from 'react-dom'
import { ROWEN } from '../data/rowen'
import { BUYERS } from '../data/trade'
import { CHAPTER_ONE_LETTER_IMAGE } from '../data/chapterOne'
import { playMailboxSound } from '../lib/mailboxSound'
import { formatDialogue } from '../lib/dialogueText'
import { dialogueKeywords } from './DialogueKeywords'
import DialogueSound from './DialogueSound'
import './BidderIdleSprite.css'
import './AppraiserIdleSprite.css'
import './ChapterOneScene.css'

export type ChapterOneSceneFrame = {
  image: 'postbox.png' | 'letter-close.png' | 'letter-close-bright.png' | 'stamp.png' | 'stamp-bright.png' | 'letter-open.png' | 'map2.png'
  alt: string
  speaker: string
  speakerId?: 'rowen' | 'serena' | 'edwin'
  dialogue: string
  letterOnPaper?: boolean
  paperText?: string
  clue?: boolean
}

export default function ChapterOneScene({ frame, actionLabel, onAdvance, onPrevious, onClose, error, advanceDisabled = false }: {
  frame: ChapterOneSceneFrame
  actionLabel: string
  onAdvance: () => void
  onPrevious?: () => void
  onClose: () => void
  error?: string
  advanceDisabled?: boolean
}) {
  const person = frame.speakerId
  const portrait = person === 'rowen' ? ROWEN.portrait : person ? BUYERS[person].idlePortrait : null
  const image = frame.image === 'letter-close.png' ? CHAPTER_ONE_LETTER_IMAGE : `assets/story/story1/${frame.image}`
  const glowing = frame.image === 'letter-close-bright.png' || frame.image === 'stamp-bright.png'
  const paperText = frame.paperText ?? (frame.letterOnPaper ? frame.dialogue : undefined)

  const advanceButton = <button type="button" data-suppress-tap-sfx="true" disabled={advanceDisabled}
    id={actionLabel === '>' ? 'chapter-one-scene-next' : undefined}
    className={actionLabel === '>' ? 'chapter-one-scene-next' : undefined}
    aria-label={actionLabel === '>' ? '다음 대사' : undefined}
    onClick={() => { playMailboxSound('paper'); onAdvance() }}><span>{actionLabel}</span></button>

  const scene = <div className="chapter-one-scene" role="dialog" aria-modal="true" aria-label="제 1장 이야기"
    aria-owns={actionLabel === '>' ? 'chapter-one-scene-next' : undefined}
    onPointerDown={event => event.stopPropagation()}
    onPointerUp={event => event.stopPropagation()}
    onClick={event => {
      event.stopPropagation()
      if (actionLabel === '>' && !advanceDisabled && event.target instanceof Element && !event.target.closest('button')) {
        playMailboxSound('paper')
        onAdvance()
      }
    }}>
    <DialogueSound text={frame.dialogue} enabled={Boolean(person) && !frame.letterOnPaper && !frame.clue} />
    <button type="button" className="chapter-one-scene-close" aria-label="이야기 닫기" data-suppress-tap-sfx="true"
      onClick={() => { playMailboxSound('paper'); onClose() }}>×</button>
    <div className={`chapter-one-scene-particles${frame.image === 'postbox.png' ? ' is-forest' : ''}${frame.image === 'map2.png' ? ' is-wind' : ''}`} aria-hidden="true">
      {Array.from({ length: 9 }, (_, index) => <span key={index} />)}
    </div>
    <div className={`chapter-one-scene-art${glowing ? ' is-glowing' : ''}${paperText ? ' has-letter' : ''}`} key={frame.image}>
      <img src={`${import.meta.env.BASE_URL}${image}`} alt={frame.alt} draggable={false}
        style={frame.image === 'map2.png' ? { transform: 'translate(-5px, 5px)' } : undefined}
        onError={() => console.error('제1장 이미지를 불러오지 못했습니다.', frame.image)} />
      {paperText && <div className="chapter-one-scene-letter" aria-live="polite">
        <span className="sr-only">편지의 앞부분은 흐려서 읽을 수 없습니다.</span>
        <span className="chapter-one-scene-letter-faded" aria-hidden="true">...</span>
        <p>{formatDialogue(paperText)}</p>
      </div>}
    </div>
    <div className={`chapter-one-scene-caption${frame.clue ? ' is-clue' : ''}`} aria-live="polite">
      <strong className="chapter-one-scene-speaker">
        {portrait && <span className="chapter-one-scene-avatar" aria-hidden="true">
          <span className={person === 'rowen' ? 'bidder-idle-sprite' : `appraiser-idle-sprite is-${person}`}
            style={{ backgroundImage: `url("${import.meta.env.BASE_URL}${portrait}")` }} />
        </span>}
        {frame.speaker}
        {person && <span className="chapter-one-scene-occupation"> · {person === 'rowen' ? ROWEN.occupation : '감정사'}</span>}
      </strong>
      {!frame.letterOnPaper && <p>{dialogueKeywords(formatDialogue(frame.dialogue))}</p>}
      {error && <p className="chapter-one-scene-error" role="alert">{error}</p>}
      {actionLabel !== '>' && <div className="chapter-one-scene-actions">
        <button type="button" data-suppress-tap-sfx="true" disabled={!onPrevious || advanceDisabled}
          onClick={() => { playMailboxSound('paper'); onPrevious?.() }}><span>이전</span></button>
        {advanceButton}
      </div>}
    </div>
    {actionLabel === '>' && advanceButton}
  </div>
  return typeof document === 'undefined' ? scene : createPortal(scene, document.body)
}
