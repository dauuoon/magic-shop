import useAppStore from '../lib/store'
import { ROWEN } from '../data/rowen'

export default function ChapterOneQuest() {
  const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`
  const chapterOne = useAppStore(state => state.chapterOne)
  const starCount = useAppStore(state => state.inventory.star ?? 0)
  const openTrade = useAppStore(state => state.openTrade)
  const setScreen = useAppStore(state => state.setScreen)

  if (['notStarted', 'welcome', 'request', 'waiting', 'intro', 'complete'].includes(chapterOne.phase)) return null

  return <section aria-label="제1장 의뢰" data-tutorial-target="quest"
    className="absolute left-[-11px] top-[38px] z-[8] w-[calc(68%+26px)] max-w-[350px] -rotate-[2deg] text-center text-[rgb(55,42,36)] shadow-[0_12px_40px_rgba(0,0,0,0.35)]">
    <img src={asset('assets/background/paper_bg_light_l.png')} alt="" draggable={false}
      className="pointer-events-none block h-[228px] w-full select-none object-fill" />
    <div className="absolute inset-0 flex translate-y-[8px] flex-col overflow-y-auto px-4 py-3">
    <p className="text-[14px] font-extrabold">제1장 · 수신인 없는 편지</p>
    <div className="my-2 h-px shrink-0 bg-black/10" />
    {chapterOne.phase === 'clues' && <>
      <p className="text-[14px] leading-5 [word-break:keep-all]">감정 화면에서 숲속의 편지를 감정사들에게 보여 주세요.</p>
      <button type="button" onClick={() => openTrade('sale', 'main')}
        className="mx-auto mt-3 rounded-lg border border-[#785c43]/45 bg-[#d2b185] px-3 py-1.5 text-xs font-bold">편지 감정하러 가기</button>
    </>}
    {chapterOne.phase === 'craft' && <>
      <p className="text-[14px] leading-5 [word-break:keep-all]">별 재료가 가장 많이 들어간 마법석을 만들어 <span className="inline-flex items-center gap-1 align-middle">
        <span role="img" aria-label="로웬" className="inline-block h-5 w-5 overflow-hidden rounded-full bg-[#ead1ae]">
          <span className="bidder-idle-sprite block h-full w-full" style={{ backgroundImage: `url("${asset(ROWEN.portrait)}")` }} />
        </span>
        로웬
      </span>에게 전해 주세요.</p>
      <p className="mt-2 text-[11px] font-semibold text-[#5f4c43]">별 재료 보유: {starCount}개</p>
      <button type="button" onClick={() => setScreen(starCount > 0 ? 'craft' : 'expedition')}
        className="mx-auto mt-2 rounded-lg border border-[#785c43]/45 bg-[#d2b185] px-3 py-1.5 text-xs font-bold">
        {starCount > 0 ? '마법석 제작하기' : '별 재료를 찾으러 가기'}
      </button>
    </>}
    {chapterOne.phase === 'delivery' && <>
      <p className="text-[14px] leading-5 [word-break:keep-all]">마법석을 만들었어요. 메인 화면에서 <span className="inline-flex items-center gap-1 align-middle">
        <span role="img" aria-label="로웬" className="inline-block h-5 w-5 overflow-hidden rounded-full bg-[#ead1ae]">
          <span className="bidder-idle-sprite block h-full w-full" style={{ backgroundImage: `url("${asset(ROWEN.portrait)}")` }} />
        </span>
        로웬
      </span>에게 전해 주세요.</p>
      <button type="button" onClick={() => setScreen('main')}
        className="mx-auto mt-3 rounded-lg border border-[#785c43]/45 bg-[#d2b185] px-3 py-1.5 text-xs font-bold">로웬에게 가기</button>
    </>}
    </div>
  </section>
}
