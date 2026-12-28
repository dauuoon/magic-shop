import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import useAppStore from '../lib/store'
import { BUYERS, getOwnedTradeStones } from '../data/trade'
import TypewriterDialogue from './TypewriterDialogue'
import './AppraiserIdleSprite.css'
import './RowenVisit.css'

const EDWIN_LINES = [
  '안녕하세요, 에드윈입니다. 세레나에게 이야기를 들었어요.',
  '감정과 교환을 무사히 마치셨군요. 이제 경매에 대해 알려드릴게요.',
  '경매장에서는 감정이 끝난\n마법석을 출품해 다른 수집가들의\n입찰을 받을 수 있습니다.',
  '직접 만든 마법석을 감정한 뒤,\n경매장에 출품해 보세요.',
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
      ? '우선 새로운 마법석을 만들어 보세요.\n완성한 마법석은 감정을 마쳐야\n경매를 진행할 수 있습니다.'
      : phase === 'appraisal'
        ? '직접 만든 마법석을 감정한 뒤,\n경매장에 출품해 보세요.'
        : '이제 직접 만든 마법석을\n경매장에 출품해 입찰을 받아 보세요.'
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
    if (phase === 'edwin') {
      if (page < EDWIN_LINES.length - 1) { setPage(page + 1); return }
      advancePhase('edwin')
      return
    }
    if (phase === 'craft') {
      onClose()
      setScreen('craft')
      return
    }
    if (phase === 'appraisal') {
      if (!tradeItemId) {
        setError('가방에 감정할 마법석이 없어요. 먼저 하나 만들어 주세요.')
        return
      }
      if (isAppraised) {
        advancePhase('appraisal')
        return
      }
      onClose()
      openTrade('sale', 'main', tradeItemId)
      return
    }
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
      aria-owns="chapter-three-next"
      onClick={event => {
        if (phase === 'edwin' && event.target instanceof Element && !event.target.closest('button')) next()
      }}>
      <header className="rowen-visit-header"><h2 id="chapter-three-title">제 3장 · 경매장의 문</h2></header>
      <section className="rowen-visit-stage">
        <button type="button" className="rowen-visit-close" aria-label="닫기" onClick={onClose}>×</button>
        <span role="img" aria-label={BUYERS.edwin.name} className="rowen-visit-portrait">
          <span className="appraiser-idle-sprite is-edwin block h-full w-full"
            style={{ backgroundImage: `url("${import.meta.env.BASE_URL}${BUYERS.edwin.idlePortrait}")` }} />
        </span>
        <img src={`${import.meta.env.BASE_URL}assets/background/event_back.png`} alt="" className="rowen-visit-background" draggable={false} />
        <strong className="rowen-visit-name">{BUYERS.edwin.name}<span className="rowen-visit-occupation"> · 감정사</span></strong>
        <div className="rowen-visit-dialogue">
          <TypewriterDialogue key={`${phase}-${page}`} text={dialogue} />
          {error && <p role="alert" className="mt-1 text-xs text-[#8b221d]">{error}</p>}
        </div>
      </section>
    </div>
    {createPortal(<button type="button" id="chapter-three-next" className="rowen-visit-next rowen-visit-next-arrow"
      aria-label={phase === 'craft' ? '제작 페이지로 이동' : phase === 'appraisal' ? '감정 페이지로 이동'
        : phase === 'auction' ? '경매 페이지로 이동' : '다음 대사'}
      onClick={event => { event.stopPropagation(); next() }}><span aria-hidden="true">&gt;</span></button>, document.body)}
  </>
}
