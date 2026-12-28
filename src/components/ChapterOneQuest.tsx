import { useEffect, useState } from 'react'
import useAppStore from '../lib/store'
import { ROWEN } from '../data/rowen'

export default function ChapterOneQuest() {
  const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`
  const chapterOne = useAppStore(state => state.chapterOne)
  const chapterTwo = useAppStore(state => state.chapterTwo)
  const chapterThree = useAppStore(state => state.chapterThree)
  const chapterFour = useAppStore(state => state.chapterFour)
  const starCount = useAppStore(state => state.inventory.star ?? 0)
  const windCount = useAppStore(state => state.inventory.wind ?? 0)
  const openTrade = useAppStore(state => state.openTrade)
  const setScreen = useAppStore(state => state.setScreen)

  const [selectedQuest, setSelectedQuest] = useState<'one' | 'two' | 'three' | 'four' | null>(null)
  useEffect(() => { setSelectedQuest(null) }, [chapterOne.phase, chapterTwo, chapterThree, chapterFour])
  const hasChapterOne = ['clues', 'craft', 'delivery', 'complete'].includes(chapterOne.phase)
  const hasChapterTwo = chapterOne.phase === 'complete' && chapterTwo !== 'notStarted'
  const hasChapterThree = chapterTwo === 'complete' && chapterThree !== 'notStarted'
  const hasChapterFour = chapterThree === 'complete' && chapterFour !== 'notStarted'
  const selected = selectedQuest ?? (hasChapterFour ? 'four' : hasChapterThree ? 'three' : hasChapterTwo ? 'two' : 'one')
  const hasGuidance = selected === 'four' ? hasChapterFour
    : selected === 'three' ? hasChapterThree : selected === 'two' ? hasChapterTwo : hasChapterOne
  const hasMaterials = starCount > 0 && windCount > 0
  const rowen = <span className="inline-flex items-center gap-1 align-baseline font-bold whitespace-nowrap">
    <span role="img" aria-label="로웬" className="inline-block h-[1em] w-[1em] overflow-hidden rounded-full bg-[#ead1ae]">
      <span className="bidder-idle-sprite block h-full w-full" style={{ backgroundImage: `url("${asset(ROWEN.portrait)}")` }} />
    </span>
    로웬
  </span>

  const title = selected === 'four' ? '제 4장 · 인물 도감' : selected === 'three' ? '제 3장 · 경매장의 문'
    : selected === 'two' ? '제 2장 · 마법석을 보는 눈' : '제 1장 · 오래된 편지'

  return <section aria-label={!hasGuidance ? '스토리' : `${title} 스토리`} data-tutorial-target="quest"
    className="absolute left-[-11px] top-[38px] z-[8] w-[calc(68%+26px)] max-w-[350px] -rotate-[2deg] text-center text-[rgb(55,42,36)] shadow-[0_12px_40px_rgba(0,0,0,0.35)]">
    <img src={asset('assets/background/paper_bg_light_l.png')} alt="" draggable={false}
      className="pointer-events-none block h-[228px] w-full select-none object-fill" />
    <div className="absolute inset-0 flex translate-y-[8px] flex-col overflow-y-auto px-4 py-3">
    <p className="text-[14px] font-extrabold">{!hasGuidance ? '스토리' : title}</p>
    {(hasChapterTwo || hasChapterThree || hasChapterFour) && <div className="mt-1 flex justify-center gap-2 text-[11px]">
      <button type="button" className="rounded border border-[#785c43]/45 px-2 py-0.5 aria-pressed:bg-[#d2b185]"
        aria-pressed={selected === 'one'} onClick={() => setSelectedQuest('one')}>제 1장</button>
      <button type="button" className="rounded border border-[#785c43]/45 px-2 py-0.5 aria-pressed:bg-[#d2b185]"
        aria-pressed={selected === 'two'} onClick={() => setSelectedQuest('two')}>제 2장</button>
      {hasChapterThree && <button type="button" className="rounded border border-[#785c43]/45 px-2 py-0.5 aria-pressed:bg-[#d2b185]"
        aria-pressed={selected === 'three'} onClick={() => setSelectedQuest('three')}>제 3장</button>}
      {hasChapterFour && <button type="button" className="rounded border border-[#785c43]/45 px-2 py-0.5 aria-pressed:bg-[#d2b185]"
        aria-pressed={selected === 'four'} onClick={() => setSelectedQuest('four')}>제 4장</button>}
    </div>}
    <div className="my-2 h-px shrink-0 bg-black/10" />
    {!hasGuidance && <p className="flex flex-1 items-center justify-center pb-6 text-[14px]">진행 중인 스토리가 없습니다</p>}
    {selected === 'one' && chapterOne.phase === 'clues' && <>
      <p className="text-[14px] leading-5 [word-break:keep-all]">감정 화면에서 오래된 편지를<br />감정사들에게 보여 주세요.</p>
      <button type="button" onClick={() => openTrade('sale', 'main')}
        className="mx-auto mt-3 rounded-lg border border-[#785c43]/45 bg-[#d2b185] px-3 py-1.5 text-xs font-bold">편지 감정하러 가기</button>
    </>}
    {selected === 'one' && chapterOne.phase === 'craft' && <>
      <p className="text-[14px] leading-5 [word-break:keep-all]">편지의 밀랍 봉인을 살펴볼 수 있도록<br />
        <strong>별</strong>과 <strong>바람</strong> 재료가 들어간 마법석을 만들어<br />{rowen}에게 전해 주세요.</p>
      <p className="mt-2 text-[11px] font-semibold text-[#5f4c43]"><strong>별</strong> {starCount}개 · <strong>바람</strong> {windCount}개 보유</p>
      <button type="button" onClick={() => setScreen(hasMaterials ? 'craft' : 'expedition')}
        className={`mx-auto mt-2 rounded-lg border px-3 py-1.5 text-xs font-bold ${hasMaterials
          ? 'border-[#785c43]/45 bg-[#d2b185]'
          : 'border-[#f2d18a]/75 bg-gradient-to-b from-[#f3d982] to-[#bd842d] text-[#51321e]'}`}>
        {hasMaterials ? '마법석 제작하기' : '재료 찾기'}
      </button>
    </>}
    {selected === 'one' && chapterOne.phase === 'delivery' && <>
      <p className="text-[14px] leading-5 [word-break:keep-all]">마법석을 만들었어요.<br />메인 화면에서 {rowen}에게 전해 주세요.</p>
      <button type="button" onClick={() => setScreen('main')}
        className="mx-auto mt-3 rounded-lg border border-[#785c43]/45 bg-[#d2b185] px-3 py-1.5 text-xs font-bold">로웬에게 가기</button>
    </>}
    {selected === 'one' && chapterOne.phase === 'complete' && <>
      <p className="text-[14px] leading-5 [word-break:keep-all]">편지의 밀랍 봉인을 살펴볼 수 있도록<br />
        <strong>별</strong>과 <strong>바람</strong> 재료가 들어간 마법석을 만들어<br />{rowen}에게 전해 주세요.</p>
      <p className="mt-2 text-xs font-bold text-[#80502c]">의뢰 완료</p>
    </>}
    {selected === 'two' && hasChapterTwo && <>
      <p className="text-[14px] leading-5 [word-break:keep-all]">마법석을 만들어 감정받고<br />재료가 부족하면 교환소를 이용해 보세요.</p>
      {chapterTwo === 'complete' ? <p className="mt-2 text-xs font-bold text-[#80502c]">의뢰 완료</p>
        : <button type="button" onClick={() => setScreen('main')}
          className="mx-auto mt-2 rounded-lg border border-[#785c43]/45 bg-[#d2b185] px-3 py-1.5 text-xs font-bold">제 2장 이어하기</button>}
    </>}
    {selected === 'three' && hasChapterThree && <>
      <p className="text-[14px] leading-5 [word-break:keep-all]">마법석을 제작하고 감정한 뒤<br />경매장에 출품해 보세요.</p>
      {chapterThree === 'complete' ? <p className="mt-2 text-xs font-bold text-[#80502c]">의뢰 완료</p>
        : <button type="button" onClick={() => setScreen('main')}
          className="mx-auto mt-2 rounded-lg border border-[#785c43]/45 bg-[#d2b185] px-3 py-1.5 text-xs font-bold">제 3장 이어하기</button>}
    </>}
    {selected === 'four' && hasChapterFour && <>
      <p className="text-[14px] leading-5 [word-break:keep-all]">미라와 함께 인물 도감을 살펴보고<br />취향과 호감도를 알아보세요.</p>
      <p className="mt-1 text-[11px] leading-4">새 취향 발견 +5 · 대화(10G) +0.1</p>
      {chapterFour === 'complete' ? <p className="mt-2 text-xs font-bold text-[#80502c]">튜토리얼 완료</p>
        : <button type="button" onClick={() => setScreen('main')}
          className="mx-auto mt-2 rounded-lg border border-[#785c43]/45 bg-[#d2b185] px-3 py-1.5 text-xs font-bold">제 4장 이어하기</button>}
    </>}
    </div>
  </section>
}
