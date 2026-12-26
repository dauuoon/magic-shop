import { motion } from 'framer-motion'
import { APPRAISER_IDS, hasUnreadPreferences } from '../data/appraiserRelationships'
import { BIDDER_IDS, isBidderId } from '../data/bidderProfiles'
import { BUYERS, getBidder } from '../data/trade'
import type { TradePersonId } from '../data/trade'
import useAppStore from '../lib/store'
import BidderIdleSprite from './BidderIdleSprite'
import AppraiserAffinityHearts from './AppraiserAffinityHearts'
import { ROWEN } from '../data/rowen'
import './PeopleCodex.css'
import './AppraiserIdleSprite.css'

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`

function Portrait({ buyer }: { buyer: TradePersonId }) {
  if (isBidderId(buyer)) return <span className="people-codex-bidder">
    <BidderIdleSprite id={buyer} className="bidder-profile-sprite" />
  </span>
  return <span aria-hidden="true" className={`people-codex-portrait appraiser-idle-sprite is-${buyer}`}
    style={{ backgroundImage: `url("${asset(BUYERS[buyer].idlePortrait)}")` }} />
}

export default function PeopleCodex() {
  const records = useAppStore(state => state.appraiserRelationships)
  const rowenState = useAppStore(state => state.rowen)
  const openAppraiserDetail = useAppStore(state => state.openAppraiserDetail)
  const openRowenDetail = useAppStore(state => state.openRowenDetail)
  const tab = useAppStore(state => state.bookTab)
  const people = tab === '감정사' ? APPRAISER_IDS : tab === '입찰자' ? BIDDER_IDS
    : tab === '기타' ? [] : [...APPRAISER_IDS, ...BIDDER_IDS]
  return <section className="people-codex" aria-label="인물 도감">
    <div className="grid grid-cols-3 gap-x-3 gap-y-4 mt-[10px] pb-6 relative z-[1]">
      {people.map(buyer => <div key={buyer} className="people-codex-entry">
      <motion.button
        type="button"
        onClick={() => openAppraiserDetail(buyer)}
        whileTap={{ scale: 0.96, y: 1 }}
        className="relative block aspect-[3/4] w-full cursor-pointer select-none overflow-hidden rounded-xl border-0 bg-transparent p-0 focus:outline-none"
        aria-label={`${isBidderId(buyer) ? getBidder(buyer).name : BUYERS[buyer].name} 상세${hasUnreadPreferences(records[buyer]) ? ' · 새 기록' : ''}`}
      >
        {hasUnreadPreferences(records[buyer]) && <span
          aria-label="새 기록"
          className="absolute right-[4px] top-[4px] z-[5] inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#DE4E57] px-[5px] text-[10px] font-extrabold leading-none text-white shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
        >N</span>}
        <img
          aria-hidden
          src={asset(isBidderId(buyer) ? 'assets/codex/card_common_auction.png' : 'assets/codex/card_common.png')}
          className="pointer-events-none absolute inset-0 h-full w-full select-none object-contain"
          draggable={false}
        />
        <motion.div
          className="absolute inset-[8%]"
          animate={{ y: [0, -1.5, 0], scale: [1, 1.015, 1] }}
          transition={{ duration: 2.8, ease: 'easeInOut', repeat: Infinity }}
        >
          <Portrait buyer={buyer} />
        </motion.div>
        <div className="absolute bottom-[18px] left-0 right-0 z-[2] text-center">
          <span className="inline-block text-[13px] font-semibold text-[#feecbd] drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]">
            {isBidderId(buyer) ? getBidder(buyer).name : BUYERS[buyer].name}
          </span>
        </div>
      </motion.button>
      <AppraiserAffinityHearts affinity={records[buyer].affinity} showPercent={false} className="people-codex-hearts" />
      </div>)}
      {(tab === '전체' || tab === '기타') && <div className="people-codex-entry">
        <motion.button type="button" onClick={openRowenDetail} whileTap={{ scale: 0.96, y: 1 }}
          className="relative block aspect-[3/4] w-full cursor-pointer select-none overflow-hidden rounded-xl border-0 bg-transparent p-0 focus:outline-none"
          aria-label={`로웬 상세${records.rowen.affinity > rowenState.seenAffinity ? ' · 새 기록' : ''}`}>
          {records.rowen.affinity > rowenState.seenAffinity && <span
            aria-label="새 기록"
            className="absolute right-[4px] top-[4px] z-[5] inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#DE4E57] px-[5px] text-[10px] font-extrabold leading-none text-white shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
          >N</span>}
          <img aria-hidden src={asset('assets/codex/card_common_etc.png')} className="pointer-events-none absolute inset-0 h-full w-full object-contain" draggable={false} />
          <motion.div className="absolute inset-[8%]" animate={{ y: [0, -1.5, 0], scale: [1, 1.015, 1] }}
            transition={{ duration: 2.8, ease: 'easeInOut', repeat: Infinity }}>
            <span className="people-codex-bidder is-rowen">
              <span aria-hidden="true" className="bidder-idle-sprite bidder-profile-sprite" style={{ backgroundImage: `url("${asset(ROWEN.portrait)}")` }} />
            </span>
          </motion.div>
          <span className="absolute bottom-[18px] left-0 right-0 z-[2] text-center text-[13px] font-semibold text-[#feecbd] drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]">{ROWEN.name}</span>
        </motion.button>
        <AppraiserAffinityHearts affinity={records.rowen.affinity} showPercent={false} className="people-codex-hearts" />
      </div>}
    </div>
  </section>
}
