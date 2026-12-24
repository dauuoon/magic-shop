import { useLayoutEffect, useRef } from 'react'
import useAppStore from '../lib/store'
import SoftGlow from './SoftGlow'
import ParticlesCanvas from './ParticlesCanvas'
import TopBar from './TopBar'
import PeopleCodex from './PeopleCodex'
import { APPRAISER_IDS, OTHER_PERSON_IDS, PERSON_IDS, getPersonPreferences, hasUnreadPreferences } from '../data/appraiserRelationships'
import { BIDDER_IDS } from '../data/bidderProfiles'

export default function BookScreen() {
  const setScreen = useAppStore(s => s.setScreen)
  const relationships = useAppStore(s => s.appraiserRelationships)
  const tab = useAppStore(s => s.bookTab)
  const setTab = useAppStore(s => s.setBookTab)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const a = (path: string) => `${import.meta.env.BASE_URL}${path}`
  const tabs = [
    { label: '전체', people: PERSON_IDS },
    { label: '감정사', people: APPRAISER_IDS },
    { label: '입찰자', people: BIDDER_IDS },
    { label: '기타', people: OTHER_PERSON_IDS },
  ] as const
  const preferenceCount = PERSON_IDS.reduce((count, id) => count + relationships[id].discoveredPreferenceIds.length, 0)
  const preferenceTotal = PERSON_IDS.reduce((count, id) => count + getPersonPreferences(id).length, 0)

  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0
  }, [tab])

  return (
    <div className="relative w-full h-full bg-black">
      <img
        src={a('assets/background/book.png')}
        alt="Book background"
        data-screen-editor-background
        className="absolute inset-0 w-full h-full object-cover"
        onError={(event) => {
          event.currentTarget.src = a('assets/background/main_back_em.png')
        }}
      />
      <div className="absolute inset-0 z-[5] pointer-events-none">
        <div className="absolute left-0 top-0 ml-[-70px] mt-[70px] opacity-60"><SoftGlow /></div>
        <div className="absolute right-3 bottom-20 opacity-45 scale-90"><SoftGlow /></div>
      </div>
      <div className="absolute inset-0 bg-black/28" />
      <div className="absolute top-0 left-0 right-0 z-[12] pointer-events-none">
        <img
          src={a('assets/background/book_top.png')}
          alt=""
          className="block w-full h-auto object-cover"
          onError={(event) => { event.currentTarget.style.display = 'none' }}
        />
      </div>
      <div className="absolute left-5 right-5 top-[70px] z-[20]">
        <div className="mb-3">
          <h2 className="text-[#b78960] text-[26px] font-medium drop-shadow-[0_2px_10px_rgba(0,0,0,0.5)]">인물 도감</h2>
          <div className="mt-[6px] flex items-center gap-3 text-white/80 text-[12px]">
            <span className="text-[#b78960]">발견한 취향 {preferenceCount} / {preferenceTotal}</span>
            <div className="relative h-2 w-[180px] bg-white/10 rounded-full overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-gradient-to-r from-[#E3BD87] to-[#E3BD87]/40"
                style={{ width: `${preferenceTotal ? Math.min(100, Math.round(preferenceCount / preferenceTotal * 100)) : 0}%` }}
              />
            </div>
          </div>
        </div>
        <div className="mx-auto mt-[20px] mb-2 grid w-[94%] grid-cols-4 gap-1">
          {tabs.map(({ label, people }) => (
            <button
              key={label}
              type="button"
              onClick={() => setTab(label)}
              aria-pressed={tab === label}
              className={
                `px-1 py-2 rounded-full whitespace-nowrap text-[12px] transition-colors border ` +
                (tab === label
                  ? 'text-white bg-[linear-gradient(180deg,#6F49C6_0%,#8C66E8_100%)] border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_6px_18px_rgba(78,41,141,0.45)]'
                  : 'text-[#E3BD87]/80 bg-white/[0.04] border-[#6A59A8]/30 hover:bg-white/[0.08]')
              }
            >
              {`${label}(${people.length})`}
              {people.some(id => hasUnreadPreferences(relationships[id])) && <span className="ml-1 text-[#ff8995]" aria-label="새 인물 기록">N</span>}
            </button>
          ))}
        </div>
      </div>
      <TopBar onBack={() => setScreen('main')} />
      <div ref={scrollRef} className="absolute left-0 right-0 top-[205px] bottom-0 z-[13] overflow-y-auto p-5 pt-[max(0px,calc(58.62%-223px))] book-scroll">
        <PeopleCodex />
      </div>
      <div className="absolute inset-0 z-[3] opacity-60 pointer-events-none">
        <ParticlesCanvas density={0.00007} baseAlpha={0.2} swingAlpha={0.7} sizeScale={1.35} />
      </div>
    </div>
  )
}
