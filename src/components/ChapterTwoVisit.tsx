import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import useAppStore from '../lib/store'
import { BUYERS, getOwnedTradeStones } from '../data/trade'
import { formatDialogue } from '../lib/dialogueText'
import DialogueSound from './DialogueSound'
import TypewriterDialogue from './TypewriterDialogue'
import './AppraiserIdleSprite.css'
import './RowenVisit.css'

const SERENA_LINES = [
  '안녕하세요! 저번에 뵀었죠? 감정사 세레나예요.',
  '지난번 로웬에게 전한 마법석이\n편지를 여는 데 큰 도움이 됐다고 들었어요.',
  '마법석은 재료, 틀, 각인, 장식, 가루 등에 따라\n저마다 다른 매력을 지니고 있답니다.',
  '감정대에서 돋보기로 살펴보고\n감정사마다 좋아할 특징을 찾아 어필하면\n감정 보너스를 받을 수 있어요.',
  '먼저 공방에서 마법석 하나를 만들어\n저에게 감정하러 와주세요!',
]

const EXCHANGE_LINES = [
  '[교환소]\n재료나 감정이 끝난 마법석을 저울에 올리면\n가치에 따라 교환이 가능하답니다.',
  '이제 교환소가 열리니, 교환을 잘 해보시길...!\n행운을 빌게요!',
]

export default function ChapterTwoVisit({ onClose }: { onClose: () => void }) {
  const phase = useAppStore(state => state.chapterTwo)
  const inventory = useAppStore(state => state.inventory)
  const craftedItems = useAppStore(state => state.craftedItems)
  const appraisals = useAppStore(state => state.stoneAppraisals)
  const chapterStoneId = useAppStore(state => state.chapterTwoCraftedItemId)
  const openTrade = useAppStore(state => state.openTrade)
  const setScreen = useAppStore(state => state.setScreen)
  const [page, setPage] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => { setPage(0); setError('') }, [phase])
  if (phase === 'notStarted' || phase === 'complete') return null

  const lines = phase === 'serena' ? SERENA_LINES
    : phase === 'exchangeBriefing' ? EXCHANGE_LINES : null
  const hasNextArrow = Boolean(lines) || phase === 'craft' || phase === 'appraisal'
  const dialogue = phase === 'craft'
    ? '재료 세 가지를 골라 마법석을 만들어 보세요.'
    : phase === 'appraisal'
      ? '제작한 마법석을 감정대에 올리고\n돋보기를 눌러 감정을 시작하세요.\n감정 시간이 끝나면 기본 가격으로 감정이 완료 돼요.'
      : lines?.[Math.min(page, lines.length - 1)] ?? ''
  const ownedStones = getOwnedTradeStones(craftedItems, inventory)
  const appraisalItemId = chapterStoneId && inventory[chapterStoneId]
    ? chapterStoneId : ownedStones.find(([id]) => appraisals[id]?.status !== 'completed')?.[0]
  const alreadyAppraised = Boolean(appraisalItemId && appraisals[appraisalItemId]?.status === 'completed')

  const advance = (current: 'serena' | 'appraisal') => {
    const result = useAppStore.getState().advanceChapterTwo(current)
    if (!result.ok) {
      setError('이야기 진행을 저장하지 못했어요. 다시 시도해 주세요.')
      return false
    }
    setError('')
    return true
  }
  const next = () => {
    if (lines && page < lines.length - 1) {
      setPage(page + 1)
      return
    }
    if (phase === 'craft') {
      onClose()
      setScreen('craft')
      return
    }
    if (phase === 'appraisal') {
      if (!appraisalItemId) {
        setError('가방에 감정할 마법석이 없어요. 먼저 하나 만들어 주세요.')
        return
      }
      if (alreadyAppraised) {
        if (advance('appraisal')) return
      } else {
        onClose()
        openTrade('sale', 'main', appraisalItemId)
      }
      return
    }
    if (phase === 'serena') advance(phase)
    if (phase === 'exchangeBriefing') {
      const result = useAppStore.getState().advanceChapterTwo('exchangeBriefing')
      if (!result.ok) {
        setError('이야기 진행을 저장하지 못했어요. 다시 시도해 주세요.')
        return
      }
      setError('')
      onClose()
      setScreen('exchange')
    }
  }

  return <>
    <div className="rowen-visit-overlay" role="dialog" aria-modal="true" aria-labelledby="chapter-two-title"
      aria-owns={hasNextArrow ? 'chapter-two-next' : undefined}
      onClick={event => {
        if (lines && event.target instanceof Element && !event.target.closest('button')) next()
      }}>
      <header className="rowen-visit-header"><h2 id="chapter-two-title">제 2장 · 마법석을 보는 눈</h2></header>
      <section className="rowen-visit-stage">
        <button type="button" className="rowen-visit-close" aria-label="닫기" onClick={onClose}>×</button>
        <span role="img" aria-label={BUYERS.serena.name} className="rowen-visit-portrait">
          <span className="appraiser-idle-sprite is-serena block h-full w-full"
            style={{ backgroundImage: `url("${import.meta.env.BASE_URL}${BUYERS.serena.idlePortrait}")` }} />
        </span>
        <img src={`${import.meta.env.BASE_URL}assets/background/event_back.png`} alt="" className="rowen-visit-background" draggable={false} />
        <strong className="rowen-visit-name">{BUYERS.serena.name}<span className="rowen-visit-occupation"> · 감정사</span></strong>
        <div className="rowen-visit-dialogue">
          {lines || phase === 'craft' ? <TypewriterDialogue key={`${phase}-${page}`} text={dialogue} />
            : <><DialogueSound text={dialogue} characterIntervalMs={42} />
              <p>{formatDialogue(dialogue)}</p></>}
          {phase === 'appraisal' && !appraisalItemId && <p className="mt-2 text-sm">가방에 감정할 마법석이 없어요. 먼저 하나 만들어 주세요.</p>}
          {error && <p role="alert" className="mt-1 text-xs text-[#8b221d]">{error}</p>}
        </div>
      </section>
    </div>
    {hasNextArrow && createPortal(<button type="button" id="chapter-two-next" className="rowen-visit-next rowen-visit-next-arrow"
      aria-label={phase === 'craft' ? '제작 페이지로 이동' : phase === 'appraisal' ? '감정 페이지로 이동'
        : phase === 'exchangeBriefing' ? '교환소로 이동' : '다음 대사'}
      onClick={event => { event.stopPropagation(); next() }}><span aria-hidden="true">&gt;</span></button>, document.body)}
  </>
}
