import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import useAppStore from '../lib/store'
import { BUYERS, getOwnedTradeStones } from '../data/trade'
import { formatDialogue } from '../lib/dialogueText'
import DialogueSound from './DialogueSound'
import TypewriterDialogue from './TypewriterDialogue'
import './AppraiserIdleSprite.css'
import './RowenVisit.css'

const EDWIN_LINES = [
  '마법석의 가치를 알아보는 눈은 갖추셨군요. 이제 한 단계 더 나아가 볼까요?',
  '경매장에서는 감정이 끝난 마법석을 출품해 다른 수집가들의 입찰을 받을 수 있습니다.',
  '직접 만든 마법석을 감정한 뒤, 경매장에 출품해 보세요.',
]

export default function ChapterThreeVisit({ onClose }: { onClose: () => void }) {
  const phase = useAppStore(state => state.chapterThree)
  const chapterTwo = useAppStore(state => state.chapterTwo)
  const chapterTwoPhase = useAppStore(state => state.chapterTwo)
  const chapterTwoCraftedItemId = useAppStore(state => state.chapterTwoCraftedItemId)
  const chapterThreeCraftedItemId = useAppStore(state => state.chapterThreeCraftedItemId)
  const craftedItems = useAppStore(state => state.craftedItems)
  const inventory = useAppStore(state => state.inventory)
  const appraisals = useAppStore(state => state.stoneAppraisals)
  const advance = useAppStore(state => state.advanceChapterThree)
  const openTrade = useAppStore(state => state.openTrade)
  const setScreen = useAppStore(state => state.setScreen)
  const [page, setPage] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => { setPage(0); setError('') }, [phase])
  if (chapterTwo !== 'complete' || phase === 'notStarted' || phase === 'complete') return null

  const dialogue = phase === 'edwin'
    ? EDWIN_LINES[Math.min(page, EDWIN_LINES.length - 1)]
    : phase === 'craft'
      ? '공방에서 새로운 마법석을 만들어 보세요. 완성한 마법석은 감정대에서 감정할 수 있어요.'
      : phase === 'appraisal'
        ? '만든 마법석을 감정해 가치를 확인하세요. 감정이 끝나면 경매장에 출품할 수 있어요.'
        : '이제 직접 만든 마법석을 경매장에 출품해 다른 수집가들의 입찰을 받아 보세요.'
  const storyItemId = chapterThreeCraftedItemId
  const ownedStones = getOwnedTradeStones(craftedItems, inventory)
  const tradeItemId = storyItemId && inventory[storyItemId] ? storyItemId
    : chapterTwoPhase === 'appraisal' && chapterTwoCraftedItemId && inventory[chapterTwoCraftedItemId]
      ? chapterTwoCraftedItemId : ownedStones[0]?.[0]
  const isAppraised = Boolean(tradeItemId && appraisals[tradeItemId]?.status === 'completed')

  const showError = () => setError('이야기 진행을 저장하지 못했어요. 다시 시도해 주세요.')
  const advancePhase = (current: 'edwin' | 'appraisal' | 'auction') => {
    const result = advance(current)
    if (!result.ok) { showError(); return false }
    setError('')
    return true
  }
  const next = () => {
    if (phase !== 'edwin') return
    if (page < EDWIN_LINES.length - 1) { setPage(page + 1); return }
    advancePhase('edwin')
  }
  const enterAuction = () => {
    if (!tradeItemId || !isAppraised) {
      setError('경매에 출품할 감정 완료 마법석이 없어요.')
      return
    }
    if (!advancePhase('auction')) return
    onClose()
    openTrade('auction', 'main', tradeItemId)
  }

  return <>
    <div className="rowen-visit-overlay" role="dialog" aria-modal="true" aria-labelledby="chapter-three-title"
      aria-owns={phase === 'edwin' ? 'chapter-three-next' : undefined}
      onClick={event => {
        if (phase === 'edwin' && event.target instanceof Element && !event.target.closest('button')) next()
      }}>
      <header className="rowen-visit-header"><h2 id="chapter-three-title">제3장 · 경매장의 문</h2></header>
      <section className="rowen-visit-stage">
        <button type="button" className="rowen-visit-close" aria-label="닫기" onClick={onClose}>×</button>
        <span role="img" aria-label={BUYERS.edwin.name} className="rowen-visit-portrait">
          <span className="appraiser-idle-sprite is-edwin block h-full w-full"
            style={{ backgroundImage: `url("${import.meta.env.BASE_URL}${BUYERS.edwin.idlePortrait}")` }} />
        </span>
        <img src={`${import.meta.env.BASE_URL}assets/background/event_back.png`} alt="" className="rowen-visit-background" draggable={false} />
        <strong className="rowen-visit-name">{BUYERS.edwin.name}<span className="rowen-visit-occupation"> · 감정사</span></strong>
        <div className="rowen-visit-dialogue">
          {phase === 'edwin' ? <TypewriterDialogue key={`edwin-${page}`} text={dialogue} />
            : <><DialogueSound text={dialogue} characterIntervalMs={42} /><p>{formatDialogue(dialogue)}</p></>}
          {error && <p role="alert" className="mt-1 text-xs text-[#8b221d]">{error}</p>}
        </div>
        {(phase === 'craft' || phase === 'appraisal' || phase === 'auction') && <div className="rowen-visit-actions">
          {phase === 'craft' && <button type="button" onClick={() => { onClose(); setScreen('craft') }}>마법석 만들기</button>}
          {phase === 'appraisal' && <button type="button" disabled={!tradeItemId} onClick={() => {
            if (!tradeItemId) { setError('가방에 감정할 마법석이 없어요. 먼저 하나 만들어 주세요.'); return }
            if (isAppraised) {
              advancePhase('appraisal')
              return
            }
            onClose()
            openTrade('sale', 'main', tradeItemId)
          }}>감정 받아보기</button>}
          {phase === 'auction' && <button type="button" onClick={enterAuction}>경매장으로 · 제3장 마치기</button>}
        </div>}
      </section>
    </div>
    {phase === 'edwin' && createPortal(<button type="button" id="chapter-three-next" className="rowen-visit-next rowen-visit-next-arrow"
      aria-label="다음 대사" onClick={event => { event.stopPropagation(); next() }}><span aria-hidden="true">&gt;</span></button>, document.body)}
  </>
}
