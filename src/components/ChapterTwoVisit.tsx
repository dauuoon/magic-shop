import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import useAppStore from '../lib/store'
import { ROWEN } from '../data/rowen'
import { BUYERS } from '../data/trade'
import type { ChapterTwoPhase } from '../data/chapterTwo'
import { formatDialogue } from '../lib/dialogueText'
import './AppraiserIdleSprite.css'
import './BidderIdleSprite.css'
import './RowenVisit.css'

type Speaker = 'serena' | 'edwin' | 'rowen'
type Line = { speaker: Speaker; text: string }

const LINES: Record<'serena' | 'edwin' | 'aftermath', readonly Line[]> = {
  serena: [
    { speaker: 'serena', text: '안녕하세요. 로웬은 바람의 협곡으로 배달을 떠났다고 들었어요.' },
    { speaker: 'serena', text: '오늘은 제가 부탁드릴 일이 있어요.\n누군가 빛을 잃은 마법석을 맡기고 갔거든요.' },
    { speaker: 'serena', text: '새 마법석으로 바꾸는 편이 쉬울지도 몰라요.\n하지만 주인분은 이 돌을 다시 빛나게 하고 싶대요.' },
    { speaker: 'serena', text: '각인과 재료가 오랫동안 닳은 것 같아요.\n에드윈에게 틀도 살펴봐 달라고 부탁해 볼게요.' },
  ],
  edwin: [
    { speaker: 'edwin', text: '세레나에게 이야기를 들었습니다.\n마법석의 틀을 살펴보죠.' },
    { speaker: 'edwin', text: '여러 번 고쳐 쓴 흔적이 남아 있군요.\n주인에게 소중한 돌인가 봅니다.' },
    { speaker: 'edwin', text: '틀은 제가 손볼게요.\n별과 바람 재료를 하나씩 모아 주시겠어요?' },
  ],
  aftermath: [
    { speaker: 'serena', text: '다시 빛나기 시작했어요!\n주인분께 소중히 돌려드릴게요.' },
    { speaker: 'edwin', text: '오래 곁에 있던 물건도 다시 빛날 수 있군요.\n도와주셔서 감사합니다.' },
    { speaker: 'serena', text: '직접 만든 다른 마법석은 경매에서 소개할 수도 있어요.\n맡겨 주신 이 돌은 주인분께 돌려드리고요.' },
    { speaker: 'serena', text: '아, 로웬에게서 편지가 왔어요.\n바람의 협곡 소식인가 봐요.' },
    { speaker: 'rowen', text: '배달은 무사히 마쳤어요!\n편지를 아는 분은 아직 못 만났지만, 조금 더 물어보고 돌아갈게요.' },
  ],
}

export default function ChapterTwoVisit({ onClose }: { onClose: () => void }) {
  const phase = useAppStore(state => state.chapterTwo)
  const inventory = useAppStore(state => state.inventory)
  const advance = useAppStore(state => state.advanceChapterTwo)
  const setScreen = useAppStore(state => state.setScreen)
  const [page, setPage] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => { setPage(0); setError('') }, [phase])
  if (phase === 'notStarted' || phase === 'complete') return null

  const lines = phase === 'repair' ? null : LINES[phase]
  const line = lines?.[Math.min(page, lines.length - 1)]
  const speaker = line?.speaker ?? 'edwin'
  const name = speaker === 'rowen' ? '로웬의 편지' : BUYERS[speaker].name
  const portrait = speaker === 'rowen' ? ROWEN.portrait : BUYERS[speaker].idlePortrait
  const available = (inventory.star ?? 0) >= 1 && (inventory.wind ?? 0) >= 1
  const act = (current: ChapterTwoPhase) => {
    const result = advance(current)
    if (!result.ok) {
      setError(result.reason === 'storage' ? '이야기를 저장하지 못했어요. 다시 시도해 주세요.'
        : result.reason === 'insufficientMaterial' ? '별과 바람 재료가 하나씩 필요해요.' : '지금은 진행할 수 없어요.')
    }
  }
  const next = () => {
    if (!lines) return
    if (page < lines.length - 1) setPage(page + 1)
    else if (phase !== 'repair') {
      const last = phase === 'aftermath'
      const result = advance(phase)
      if (!result.ok) setError(result.reason === 'storage' ? '이야기를 저장하지 못했어요. 다시 시도해 주세요.' : '지금은 진행할 수 없어요.')
      else if (last) onClose()
    }
  }

  return <>
    <div className="rowen-visit-overlay" role="dialog" aria-modal="true" aria-labelledby="chapter-two-title"
      aria-owns={lines ? 'chapter-two-next' : undefined}
      onClick={event => {
        if (lines && event.target instanceof Element && !event.target.closest('button')) next()
      }}>
      <header className="rowen-visit-header"><h2 id="chapter-two-title">제2장 · 빛을 잃은 마법석</h2></header>
      <section className="rowen-visit-stage">
        <button type="button" className="rowen-visit-close" aria-label="닫기" onClick={onClose}>×</button>
        <span role="img" aria-label={name} className="rowen-visit-portrait">
          <span className={speaker === 'rowen' ? 'bidder-idle-sprite h-full w-full' : `appraiser-idle-sprite is-${speaker} block h-full w-full`}
            style={{ backgroundImage: `url("${import.meta.env.BASE_URL}${portrait}")` }} />
        </span>
        <img src={`${import.meta.env.BASE_URL}assets/background/event_back.png`} alt="" className="rowen-visit-background" draggable={false} />
        <strong className="rowen-visit-name">{name}<span className="rowen-visit-occupation"> · {speaker === 'rowen' ? ROWEN.occupation : '감정사'}</span></strong>
        <div className="rowen-visit-dialogue">
          <p>{formatDialogue(line?.text ?? '별과 바람 재료를 하나씩 사용해\n마법석의 빛을 되돌려 주세요.')}</p>
          {phase === 'repair' && <p className="mt-2 text-sm">별 {inventory.star ?? 0}개 · 바람 {inventory.wind ?? 0}개 보유</p>}
          {error && <p role="alert" className="mt-1 text-xs text-[#8b221d]">{error}</p>}
        </div>
        {phase === 'repair' && <div className="rowen-visit-actions">
          {!available && <button type="button" onClick={() => { onClose(); setScreen('expedition') }}>재료 찾기</button>}
          <button type="button" disabled={!available} onClick={() => act('repair')}>마법석 수리하기</button>
        </div>}
      </section>
    </div>
    {lines && createPortal(<button type="button" id="chapter-two-next" className="rowen-visit-next rowen-visit-next-arrow"
      aria-label="다음 대사" onClick={event => { event.stopPropagation(); next() }}><span aria-hidden="true">&gt;</span></button>, document.body)}
  </>
}
