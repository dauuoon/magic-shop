import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import useAppStore from '../lib/store'
import { formatDialogue } from '../lib/dialogueText'
import { APPRAISER_RELATIONSHIP_SETTINGS } from '../data/appraiserRelationships'
import { APPRAISER_CONVERSATION_COST } from '../data/appraiserConversations'
import BidderIdleSprite from './BidderIdleSprite'
import DialogueSound from './DialogueSound'
import TypewriterDialogue from './TypewriterDialogue'
import './RowenVisit.css'

const MIRA_LINES = [
  '안녕하세요! 경매장에서 만난 입찰자 미라예요.',
  '인물 도감의 입찰자 탭에서 저와 다른 수집가들의 취향과 호감도를 확인할 수 있어요.',
  `감정할 때 새로운 취향을 찾아 보여주면 호감도가 ${APPRAISER_RELATIONSHIP_SETTINGS.discoveryAffinity} 오르고, ${APPRAISER_CONVERSATION_COST}골드로 대화하면 ${APPRAISER_RELATIONSHIP_SETTINGS.conversationAffinity}씩 쌓여요.`,
  '도감에서 발견한 취향과 하트를 확인하면서 사람들과 조금씩 친해져 보세요.',
]

export default function ChapterFourVisit({ onClose }: { onClose: () => void }) {
  const phase = useAppStore(state => state.chapterFour)
  const chapterThree = useAppStore(state => state.chapterThree)
  const advance = useAppStore(state => state.advanceChapterFour)
  const setScreen = useAppStore(state => state.setScreen)
  const [page, setPage] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => { setPage(0); setError('') }, [phase])
  if (chapterThree !== 'complete' || phase === 'notStarted' || phase === 'complete') return null

  const dialogue = phase === 'mira'
    ? MIRA_LINES[Math.min(page, MIRA_LINES.length - 1)]
    : '인물 도감에서 입찰자 탭을 열고, 각 인물의 하트와 발견한 취향을 살펴보세요.'
  const next = () => {
    if (page < MIRA_LINES.length - 1) {
      setPage(page + 1)
      return
    }
    const result = advance('mira')
    if (!result.ok) setError('제 4장 진행을 저장하지 못했어요. 다시 시도해 주세요.')
    else setError('')
  }
  const openCodex = () => {
    const result = advance('codex')
    if (!result.ok) {
      setError('제 4장 완료 상태를 저장하지 못했어요. 다시 시도해 주세요.')
      return
    }
    setError('')
    onClose()
    setScreen('book')
  }

  return <>
    <div className="rowen-visit-overlay" role="dialog" aria-modal="true" aria-labelledby="chapter-four-title"
      aria-owns={phase === 'mira' ? 'chapter-four-next' : undefined}
      onClick={event => {
        if (phase === 'mira' && event.target instanceof Element && !event.target.closest('button')) next()
      }}>
      <header className="rowen-visit-header"><h2 id="chapter-four-title">제 4장 · 인물 도감과 관계</h2></header>
      <section className="rowen-visit-stage">
        <button type="button" className="rowen-visit-close" aria-label="닫기" onClick={onClose}>×</button>
        <span role="img" aria-label="미라" className="rowen-visit-portrait">
          <BidderIdleSprite id="heart" className="h-full w-full" />
        </span>
        <img src={`${import.meta.env.BASE_URL}assets/background/event_back.png`} alt="" className="rowen-visit-background" draggable={false} />
        <strong className="rowen-visit-name">미라<span className="rowen-visit-occupation"> · 입찰자</span></strong>
        <div className="rowen-visit-dialogue">
          {phase === 'mira' ? <TypewriterDialogue key={`mira-${page}`} text={dialogue} />
            : <><DialogueSound text={dialogue} characterIntervalMs={42} /><p>{formatDialogue(dialogue)}</p></>}
          {error && <p role="alert" className="mt-1 text-xs text-[#8b221d]">{error}</p>}
        </div>
        {phase === 'codex' && <div className="rowen-visit-actions">
          <button type="button" onClick={openCodex}>인물 도감 열기 · 튜토리얼 완료</button>
        </div>}
      </section>
    </div>
    {phase === 'mira' && createPortal(<button type="button" id="chapter-four-next" className="rowen-visit-next rowen-visit-next-arrow"
      aria-label="다음 대사" onClick={event => { event.stopPropagation(); next() }}><span aria-hidden="true">&gt;</span></button>, document.body)}
  </>
}
