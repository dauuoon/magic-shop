import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import useAppStore from '../lib/store'
import { BUYERS, getOwnedTradeStones } from '../data/trade'
import { getStoryUnlocks } from '../data/chapterTwo'
import { formatDialogue } from '../lib/dialogueText'
import DialogueSound from './DialogueSound'
import TypewriterDialogue from './TypewriterDialogue'
import './AppraiserIdleSprite.css'
import './RowenVisit.css'

const SERENA_LINES = [
  '지난번 로웬에게 전한 마법석이 편지를 여는 데 큰 도움이 됐다고 들었어요.',
  '마법석은 재료와 틀, 각인에 따라 저마다 다른 매력을 지니고 있답니다.',
  '감정대에서 돋보기로 살펴보고 제가 좋아할 특징을 찾아 어필하면 감정 보너스를 받을 수 있어요.',
  '먼저 공방에서 마법석 하나를 만들어 감정까지 해 볼까요?',
]

const EXCHANGE_LINES = [
  '재료가 모자라면 탐험 외에 교환소에서도 구해볼 수 있어요.',
  '가방의 재료나 감정이 끝난 마법석을 저울에 올리면 오늘의 교환 제안을 확인할 수 있답니다.',
  '올린 물건과 제안의 가치를 비교하고, 괜찮은 교환인지 살펴본 뒤 결정해 보세요.',
]

export default function ChapterTwoVisit({ onClose }: { onClose: () => void }) {
  const phase = useAppStore(state => state.chapterTwo)
  const day = useAppStore(state => state.gameDay.day)
  const chapterOne = useAppStore(state => state.chapterOne.phase)
  const chapterThree = useAppStore(state => state.chapterThree)
  const progressionEnabled = useAppStore(state => state.progressionEnabled)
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

  const lines = phase === 'serena' ? SERENA_LINES : phase === 'exchange' ? EXCHANGE_LINES : null
  const dialogue = phase === 'craft'
    ? '재료 세 가지를 골라 마법석을 만들어 보세요. 재료가 부족하다면 교환소에서 찾아볼 수도 있어요.'
    : phase === 'appraisal'
      ? '만든 마법석을 감정대에 올리고 돋보기를 눌러 감정을 시작하세요. 시간이 끝나도 기본 가격으로 감정이 완료돼요.'
      : lines?.[Math.min(page, lines.length - 1)] ?? ''
  const ownedStones = getOwnedTradeStones(craftedItems, inventory)
  const appraisalItemId = chapterStoneId && inventory[chapterStoneId]
    ? chapterStoneId : ownedStones.find(([id]) => appraisals[id]?.status !== 'completed')?.[0]
  const alreadyAppraised = Boolean(appraisalItemId && appraisals[appraisalItemId]?.status === 'completed')
  const exchangeUnlocked = getStoryUnlocks(chapterOne, phase, progressionEnabled, day, chapterThree).exchange

  const advance = (current: 'serena' | 'appraisal' | 'exchange') => {
    const result = useAppStore.getState().advanceChapterTwo(current)
    if (!result.ok) {
      setError('이야기 진행을 저장하지 못했어요. 다시 시도해 주세요.')
      return false
    }
    setError('')
    return true
  }
  const next = () => {
    if (!lines) return
    if (page < lines.length - 1) {
      setPage(page + 1)
      return
    }
    const phaseToAdvance = phase === 'serena' || phase === 'exchange' ? phase : null
    if (!phaseToAdvance || !advance(phaseToAdvance)) return
    if (phase === 'exchange') onClose()
  }
  const exploreExchange = () => {
    if (!advance('exchange')) return
    onClose()
    setScreen('exchange')
  }

  return <>
    <div className="rowen-visit-overlay" role="dialog" aria-modal="true" aria-labelledby="chapter-two-title"
      aria-owns={lines ? 'chapter-two-next' : undefined}
      onClick={event => {
        if (lines && event.target instanceof Element && !event.target.closest('button')) next()
      }}>
      <header className="rowen-visit-header"><h2 id="chapter-two-title">제2장 · 마법석을 보는 눈</h2></header>
      <section className="rowen-visit-stage">
        <button type="button" className="rowen-visit-close" aria-label="닫기" onClick={onClose}>×</button>
        <span role="img" aria-label={BUYERS.serena.name} className="rowen-visit-portrait">
          <span className="appraiser-idle-sprite is-serena block h-full w-full"
            style={{ backgroundImage: `url("${import.meta.env.BASE_URL}${BUYERS.serena.idlePortrait}")` }} />
        </span>
        <img src={`${import.meta.env.BASE_URL}assets/background/event_back.png`} alt="" className="rowen-visit-background" draggable={false} />
        <strong className="rowen-visit-name">{BUYERS.serena.name}<span className="rowen-visit-occupation"> · 감정사</span></strong>
        <div className="rowen-visit-dialogue">
          {lines ? <TypewriterDialogue key={`${phase}-${page}`} text={dialogue} />
            : <><DialogueSound text={dialogue} characterIntervalMs={42} />
              <p>{formatDialogue(dialogue)}</p></>}
          {phase === 'appraisal' && !appraisalItemId && <p className="mt-2 text-sm">가방에 감정할 마법석이 없어요. 먼저 하나 만들어 주세요.</p>}
          {error && <p role="alert" className="mt-1 text-xs text-[#8b221d]">{error}</p>}
        </div>
        {(phase === 'craft' || phase === 'appraisal' || phase === 'exchange' && page === EXCHANGE_LINES.length - 1) &&
          <div className="rowen-visit-actions">
            {phase === 'craft' && <>
              <button type="button" onClick={() => { onClose(); setScreen('craft') }}>마법석 만들기</button>
              {exchangeUnlocked && <button type="button" onClick={() => { onClose(); setScreen('exchange') }}>교환소에서 재료 찾기</button>}
              {!exchangeUnlocked && day < 3 && <p className="text-xs">교환소는 3일차부터 이용할 수 있어요.</p>}
            </>}
            {phase === 'appraisal' && <button type="button" disabled={!appraisalItemId} onClick={() => {
              if (!appraisalItemId) return
              if (alreadyAppraised) {
                if (advance('appraisal')) onClose()
              } else {
                onClose()
                openTrade('sale', 'main', appraisalItemId)
              }
            }}>{alreadyAppraised ? '감정 결과 확인' : '감정 받아보기'}</button>}
            {phase === 'exchange' && page === EXCHANGE_LINES.length - 1 &&
              <button type="button" disabled={!exchangeUnlocked} onClick={exploreExchange}>
                {exchangeUnlocked ? '교환소 둘러보기 · 제2장 마치기' : '교환소는 3일차부터 이용할 수 있어요'}
              </button>}
          </div>}
      </section>
    </div>
    {lines && createPortal(<button type="button" id="chapter-two-next" className="rowen-visit-next rowen-visit-next-arrow"
      aria-label="다음 대사" onClick={event => { event.stopPropagation(); next() }}><span aria-hidden="true">&gt;</span></button>, document.body)}
  </>
}
