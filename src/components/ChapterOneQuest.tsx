import useAppStore from '../lib/store'
import { ROWEN } from '../data/rowen'

export default function ChapterOneQuest() {
  const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`
  const chapterOne = useAppStore(state => state.chapterOne)
  const starCount = useAppStore(state => state.inventory.star ?? 0)
  const openTrade = useAppStore(state => state.openTrade)
  const setScreen = useAppStore(state => state.setScreen)

  if (['notStarted', 'welcome', 'request', 'waiting', 'intro', 'complete'].includes(chapterOne.phase)) return null

  return <section aria-label="제1장 의뢰" className="absolute left-4 right-4 top-[13%] z-[8] rounded-xl border border-[#e7d2aa]/45 bg-[rgba(18,16,30,0.88)] px-3 py-2.5 text-[#fff0cf] shadow-lg">
    <p className="text-[11px] font-semibold tracking-wide text-[#efca87]">제1장 · 수신인 없는 편지</p>
    {chapterOne.phase === 'clues' && <>
      <p className="mt-1 text-xs">감정 화면에서 숲속의 편지를 감정사들에게 보여 주세요.</p>
      <button type="button" onClick={() => openTrade('sale', 'main')} className="mt-2 rounded-md border border-white/25 px-2.5 py-1 text-xs">편지 감정하러 가기</button>
    </>}
    {chapterOne.phase === 'craft' && <>
      <p className="mt-1 text-xs">별 재료가 가장 많이 들어간 마법석을 만들어 <span className="inline-flex items-center gap-1 align-middle">
        <span role="img" aria-label="로웬" className="inline-block h-5 w-5 overflow-hidden rounded-full bg-[#ead1ae]">
          <span className="bidder-idle-sprite block h-full w-full" style={{ backgroundImage: `url("${asset(ROWEN.portrait)}")` }} />
        </span>
        로웬
      </span>에게 전해 주세요.</p>
      <p className="mt-1 text-[11px] text-white/70">별 재료 보유: {starCount}개</p>
      <button type="button" onClick={() => setScreen(starCount > 0 ? 'craft' : 'expedition')}
        className="mt-2 rounded-lg border border-white/25 px-3 py-1.5 text-xs">
        {starCount > 0 ? '마법석 제작하기' : '별 재료를 찾으러 가기'}
      </button>
    </>}
    {chapterOne.phase === 'delivery' && <>
      <p className="mt-1 text-xs">마법석을 만들었어요. 메인 화면에서 <span className="inline-flex items-center gap-1 align-middle">
        <span role="img" aria-label="로웬" className="inline-block h-5 w-5 overflow-hidden rounded-full bg-[#ead1ae]">
          <span className="bidder-idle-sprite block h-full w-full" style={{ backgroundImage: `url("${asset(ROWEN.portrait)}")` }} />
        </span>
        로웬
      </span>에게 전해 주세요.</p>
      <button type="button" onClick={() => setScreen('main')} className="mt-2 rounded-md border border-white/25 px-2.5 py-1 text-xs">로웬에게 가기</button>
    </>}
  </section>
}
