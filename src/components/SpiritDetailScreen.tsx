import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import TopBar from './TopBar'
import useAppStore, { SPIRIT_COMMUNICATION_DAILY_LIMIT } from '../lib/store'
import { getSpiritAnimationFrames, getSpiritArtworkPath, SPIRITS } from '../data/spirits'
import { DEFAULT_SPIRIT_DETAIL_META, SPIRIT_DETAIL_META } from '../data/spiritDetails'
import { SPIRIT_RARITY_TOKENS } from '../data/rarity'
import { getSpiritSummonHistory } from '../lib/spiritSummonHistory'
import { formatDialogue } from '../lib/dialogueText'
import { dialogueKeywords } from './DialogueKeywords'
import DialogueSound from './DialogueSound'
import { getPersonPreferences, getRelationshipStage } from '../data/appraiserRelationships'
import { APPRAISER_CONVERSATION_COST, APPRAISER_CONVERSATION_DAILY_LIMIT, APPRAISER_INTRODUCTIONS } from '../data/appraiserConversations'
import { BUYERS, getBidder } from '../data/trade'
import type { PersonId } from '../data/trade'
import { BIDDER_PROFILES, isBidderId } from '../data/bidderProfiles'
import { STONE_ORNAMENTS } from '../data/stoneOrnaments'
import { EngravingIcon, FramePreferenceIcon } from './StoneAppraisalCard'
import AppraiserAffinityHearts from './AppraiserAffinityHearts'
import BidderIdleSprite from './BidderIdleSprite'
import GoldAmount from './GoldAmount'
import './AppraiserIdleSprite.css'
import './SpiritDetailScreen.css'
import { ROWEN } from '../data/rowen'

export default function SpiritDetailScreen() {
  const selectedAppraiserId = useAppStore(state => state.selectedAppraiserId)
  const selectedRowen = useAppStore(state => state.selectedRowen)
  return selectedRowen ? <AppraiserDetailScreen buyer="rowen" /> : selectedAppraiserId
    ? <AppraiserDetailScreen buyer={selectedAppraiserId} />
    : <SpiritDetailContent />
}

export function AppraiserDetailScreen({ buyer }: { buyer: PersonId }) {
  const setScreen = useAppStore(state => state.setScreen)
  const record = useAppStore(state => state.appraiserRelationships[buyer])
  const rowen = useAppStore(state => state.rowen)
  const acknowledge = useAppStore(state => state.acknowledgeAppraiserPreferences)
  const conversations = useAppStore(state => state.appraiserConversations)
  const talkToAppraiser = useAppStore(state => state.talkToAppraiser)
  const [error, setError] = useState('')
  const [conversationError, setConversationError] = useState('')
  const todayKey = useAppStore(state => state.gameDay.date)
  const [line, setLine] = useState<string | null>(null)
  const [typedLine, setTypedLine] = useState('')
  const [feedback, setFeedback] = useState('')
  const a = (path: string) => `${import.meta.env.BASE_URL}${path}`
  const name = buyer === 'rowen' ? ROWEN.name : isBidderId(buyer) ? getBidder(buyer).name : BUYERS[buyer].name
  const introduction = formatDialogue(buyer === 'rowen' ? ROWEN.introduction : isBidderId(buyer) ? BIDDER_PROFILES[buyer].introduction : APPRAISER_INTRODUCTIONS[buyer])
  const occupation = buyer === 'rowen' ? ROWEN.occupation : isBidderId(buyer) ? '입찰자' : '감정사'
  const count = conversations.dayKey === todayKey ? conversations.counts[buyer] ?? 0 : 0
  const isTalkLimitReached = count >= APPRAISER_CONVERSATION_DAILY_LIMIT
  const stage = getRelationshipStage(record.affinity)
  const stageName = buyer === 'rowen' && stage.id === 'firstMeeting'
    && (rowen.met || Object.values(rowen.visits).some(count => count > 0) || record.affinity > 0) ? '어색함' : stage.name

  useEffect(() => {
    setTypedLine('')
    if (!line) return
    let index = 0
    const timer = window.setInterval(() => {
      index += 1
      setTypedLine(line.slice(0, index))
      if (index >= line.length) window.clearInterval(timer)
    }, 42)
    return () => window.clearInterval(timer)
  }, [line])

  const acknowledgeNewPreferences = () => {
    const result = acknowledge(buyer)
    setError(result.ok ? '' : '새 기록을 저장하지 못했어요. 다시 확인해 주세요.')
  }

  useEffect(() => {
    const result = acknowledge(buyer)
    setError(result.ok ? '' : '새 기록을 저장하지 못했어요. 다시 확인해 주세요.')
  }, [acknowledge, buyer])

  const triggerTalk = () => {
    const result = talkToAppraiser(buyer)
    if (!result.ok) {
      setFeedback('')
      setConversationError(result.reason === 'storage'
        ? '대화를 저장하지 못했어요. 다시 시도해 주세요.'
        : result.reason === 'insufficientCoins'
          ? '골드가 부족해요. 대화에는 10골드가 필요해요.'
          : '오늘의 대화를 모두 마쳤어요.')
      return
    }
    setConversationError('')
    setLine(formatDialogue(result.line))
    setFeedback(`-${result.cost}`)
    const audio = new Audio(a('assets/sound/num_coin.mp3'))
    void audio.play().catch(error => console.warn('대화 보상 효과음을 재생하지 못했습니다.', error))
  }

  return <div className="relative w-full h-full overflow-hidden bg-[#100b19]">
    <img src={a('assets/background/book.png')} alt="" className="absolute inset-0 h-full w-full object-cover opacity-80" draggable={false} />
    <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_42%,rgba(179,125,91,0.2),rgba(12,9,20,0.75)_68%)]" />
    <TopBar title="인물 도감" onBack={() => setScreen('book')} />
    <main className="absolute inset-0 z-10 overflow-y-auto px-5 pb-12 pt-[82px] text-center">
      <div className="mx-auto w-full max-w-[360px]">
        <h1 className="m-0 text-[28px] font-semibold leading-tight tracking-wide text-[#e4c18e]">{name}</h1>
        <AppraiserAffinityHearts affinity={record.affinity} className="mt-2 text-[13px]" />
        <div className="mt-2 flex items-center justify-center gap-2">
          <span className="appraiser-relationship-stage" aria-label={`관계 단계: ${stageName}`}>
            {stageName}
          </span>
          <span className="appraiser-relationship-stage appraiser-occupation" aria-label={`직업: ${occupation}`}>{occupation}</span>
        </div>

        <div className="relative mt-3 flex h-[220px] items-center justify-center">
          <motion.div
            className="absolute h-[180px] w-[180px] rounded-full"
            animate={{ scale: [1, 1.05, 1], opacity: [0.2, 0.3, 0.2] }}
            transition={{ duration: 3.4, ease: 'easeInOut', repeat: Infinity }}
            style={{ background: 'radial-gradient(circle, rgba(226,181,137,0.35), rgba(226,181,137,0.08) 54%, transparent 74%)' }}
          />
          {buyer === 'rowen' ? <motion.span
            role="img"
            aria-label={`${name} 기본 초상`}
            className="relative z-10 block h-[180px] w-[180px] drop-shadow-[0_12px_24px_rgba(0,0,0,0.45)]"
            animate={{ y: [10, 7, 10] }}
            transition={{ duration: 2.8, ease: 'easeInOut', repeat: Infinity }}
          ><span aria-hidden="true" className="bidder-idle-sprite h-full w-full" style={{ backgroundImage: `url("${a(ROWEN.portrait)}")` }} /></motion.span>
            : isBidderId(buyer) ? <motion.span
            role="img"
            aria-label={`${name} 기본 초상`}
            className="relative z-10 block h-[180px] w-[180px] drop-shadow-[0_12px_24px_rgba(0,0,0,0.45)]"
            animate={{ y: [10, 7, 10] }}
            transition={{ duration: 2.8, ease: 'easeInOut', repeat: Infinity }}
          ><BidderIdleSprite id={buyer} className="h-full w-full" /></motion.span> : <motion.span
            role="img"
            aria-label={`${name} 기본 초상`}
            className={`appraiser-detail-portrait appraiser-idle-sprite is-${buyer} relative z-10 block h-[180px] w-[180px] max-w-full drop-shadow-[0_12px_24px_rgba(0,0,0,0.45)]`}
            animate={{ y: [10, 7, 10] }}
            transition={{ duration: 2.8, ease: 'easeInOut', repeat: Infinity }}
            style={{
              backgroundImage: `url("${a(BUYERS[buyer].idlePortrait)}")`,
            }}
          />}
        </div>

        <div className="appraiser-detail-conversation">
          <button type="button" onClick={triggerTalk} disabled={isTalkLimitReached}
            className="appraiser-detail-talk"
            title={`말풍선 소통 (${count}/${APPRAISER_CONVERSATION_DAILY_LIMIT}) · ${APPRAISER_CONVERSATION_COST}골드 소모`}
            aria-label={`말풍선 소통 (${count}/${APPRAISER_CONVERSATION_DAILY_LIMIT}) · ${APPRAISER_CONVERSATION_COST}골드 소모`}>
            <img src={a('assets/particle/talk.png')} alt="" aria-hidden draggable={false} />
          </button>
          <div className="appraiser-detail-speech">
            <p className="appraiser-detail-speech-line">
              <span className="sr-only" aria-live="polite">{line ?? introduction}</span>
              <DialogueSound text={line ?? introduction} characterIntervalMs={line ? 42 : undefined} />
              <span aria-hidden="true">{dialogueKeywords(line ?? introduction, line ? typedLine.length : introduction.length)}</span>
            </p>
            <p className="appraiser-detail-talk-feedback" role="status">
              오늘 대화 ({count}/{APPRAISER_CONVERSATION_DAILY_LIMIT}) · {feedback
                ? <><img src={a('assets/particle/money.png')} alt="골드" className="inline-block h-4 w-4 object-contain align-middle" /> {feedback}</>
                : <>대화 비용 <GoldAmount amount={APPRAISER_CONVERSATION_COST} /></>}
            </p>
            {conversationError && <p className="appraiser-detail-talk-error" role="alert">{conversationError}</p>}
          </div>
        </div>
        <section className="mt-5 min-h-[218px] rounded-2xl border border-[#d6b77a66] bg-[#09071188] px-5 py-4 text-left">
          <h2 className="mb-2 text-center text-[16px] font-semibold tracking-wide text-[#e4c18e]">· 발견한 취향 ·</h2>
          {buyer === 'rowen' ? <p className="py-2 text-center text-[14px] text-white/60">아직 등록된 취향이 없어요.</p> :
          <ul className="m-0 list-none divide-y divide-[#d6b77a33] p-0 text-[14px] leading-relaxed text-white/85">
            {([
              ['material', '좋아하는 재료'], ['frame', '좋아하는 형태'],
              ['engraving', '좋아하는 각인'], ['ornament', '좋아하는 장식'], ['powder', '좋아하는 가루'],
            ] as const).map(([feature, title]) => <li key={feature} className="appraiser-preference-row py-2">
              <span className="text-[#e4c18e]">{title}</span>
              <div className="appraiser-preference-list">
                {getPersonPreferences(buyer).filter(preference => preference.feature === feature).map(preference =>
                  <span key={preference.id} className="appraiser-preference-slot">
                    {record.discoveredPreferenceIds.includes(preference.id)
                    ? <span className="appraiser-preference">
                      <span className="appraiser-preference-icon" aria-hidden="true">
                        {preference.feature === 'material' ? <img src={a(`assets/item/it/it_${preference.value}.png`)} alt="" />
                          : preference.feature === 'frame' ? <FramePreferenceIcon frame={preference.value} />
                            : preference.feature === 'engraving' ? <EngravingIcon effect={preference.value} />
                              : preference.feature === 'ornament' ? <img src={a(STONE_ORNAMENTS[preference.value].image)} alt="" />
                                : <span aria-hidden="true">✦</span>}
                      </span>
                      {preference.detail}
                    </span>
                    : <span className="text-white/50" aria-label="아직 발견하지 못한 취향">???</span>}
                  </span>)}
              </div>
            </li>)}
          </ul>}
        </section>
        {error && <div className="mt-3 text-[12px] text-[#ffb5a8]" role="alert">
          <p>{error}</p>
          <button type="button" className="underline underline-offset-2" onClick={acknowledgeNewPreferences}>확인 저장 다시 시도</button>
        </div>}
      </div>
    </main>
  </div>
}

function SpiritDetailContent() {
  const setScreen = useAppStore((s) => s.setScreen)
  const selectedSpiritId = useAppStore((s) => s.selectedSpiritId)
  const a = (p: string) => `${import.meta.env.BASE_URL}${p.replace(/^\//, '')}`
  const claimSpiritCommunicationReward = useAppStore((s) => s.claimSpiritCommunicationReward)
  const spiritCommunicationRewards = useAppStore((s) => s.spiritCommunicationRewards)

  const playRewardSfx = () => {
    try {
      const audio = new Audio(a('assets/sound/num_coin.mp3'))
      void audio.play()
    } catch {
      // ignore sound playback errors
    }
  }

  const spirit = SPIRITS.find((s) => s.id === selectedSpiritId) ?? SPIRITS[0]
  const meta = SPIRIT_DETAIL_META[spirit.id] ?? DEFAULT_SPIRIT_DETAIL_META
  const summonHistory = getSpiritSummonHistory(spirit.id)
  const spiritFrames = getSpiritAnimationFrames(spirit.id)
  const hasAnimatedFrames = spiritFrames.length === 3
  const [isHistoryOpen, setIsHistoryOpen] = useState(true)

  const themePalette: Record<string, { overlay: string; glow: string; accent: string }> = {
    '따뜻한 골드': {
      overlay: 'radial-gradient(circle at 50% 35%, rgba(255, 215, 150, 0.26), rgba(11, 11, 11, 0.72) 60%)',
      glow: 'radial-gradient(circle, rgba(255,215,150,0.34) 0%, rgba(255,215,150,0.10) 54%, rgba(255,215,150,0) 74%)',
      accent: '#e7b96e',
    },
    '차가운 푸른빛': {
      overlay: 'radial-gradient(circle at 50% 35%, rgba(140, 199, 255, 0.24), rgba(10, 18, 28, 0.74) 60%)',
      glow: 'radial-gradient(circle, rgba(140,199,255,0.30) 0%, rgba(140,199,255,0.10) 54%, rgba(140,199,255,0) 74%)',
      accent: '#8ec7ff',
    },
    '보라빛 신비': {
      overlay: 'radial-gradient(circle at 50% 35%, rgba(187, 152, 255, 0.24), rgba(22, 14, 32, 0.74) 60%)',
      glow: 'radial-gradient(circle, rgba(187,152,255,0.30) 0%, rgba(187,152,255,0.10) 54%, rgba(187,152,255,0) 74%)',
      accent: '#b99cff',
    },
    '붉은 불빛': {
      overlay: 'radial-gradient(circle at 50% 35%, rgba(255, 151, 94, 0.24), rgba(34, 14, 10, 0.76) 60%)',
      glow: 'radial-gradient(circle, rgba(255,151,94,0.30) 0%, rgba(255,151,94,0.10) 54%, rgba(255,151,94,0) 74%)',
      accent: '#ff9d63',
    },
    '푸릇한 그린빛': {
      overlay: 'radial-gradient(circle at 50% 35%, rgba(140, 225, 140, 0.24), rgba(10, 24, 14, 0.74) 60%)',
      glow: 'radial-gradient(circle, rgba(140,225,140,0.30) 0%, rgba(140,225,140,0.10) 54%, rgba(140,225,140,0) 74%)',
      accent: '#7fda7f',
    },
  }
  const themeStyle = themePalette[meta.themeLabel] ?? themePalette['따뜻한 골드']
  const accentColor = themeStyle.accent
  const summonCountText = summonHistory ? `${summonHistory.craftCount}회` : meta.craftCount
  const firstMetDateText = summonHistory?.firstMetDate ?? meta.firstMetDate
  const detailRarityColorByKey: Record<typeof meta.rarityKey, string> = {
    common: '#C2C7D1',
    rare: '#A894FF',
    epic: '#5FBFFF',
    legendary: SPIRIT_RARITY_TOKENS.legendary.mainColor,
  }
  const detailRarityColor = detailRarityColorByKey[meta.rarityKey]
  const conversationLines = (meta.conversationLines ?? [])
    .map((line) => String(line).trim())
    .filter((line) => line.length > 0)
  const effectiveConversationLines = conversationLines.length > 0
    ? conversationLines
    : DEFAULT_SPIRIT_DETAIL_META.conversationLines
  const [isTalkOpen, setIsTalkOpen] = useState(false)
  const [talkLineIndex, setTalkLineIndex] = useState(0)
  const [typedTalkText, setTypedTalkText] = useState('')
  const [talkFeedback, setTalkFeedback] = useState<string | null>(null)
  const todayKey = useAppStore(state => state.gameDay.date)
  const activeTalkLine = formatDialogue(effectiveConversationLines[talkLineIndex] ?? '')
  const todayClaimedCount = spiritCommunicationRewards.dayKey === todayKey
    ? (spiritCommunicationRewards.claimedCountBySpiritId[spirit.id] ?? 0)
    : 0
  const todayUsedTalkLineIndexes = spiritCommunicationRewards.dayKey === todayKey
    ? (spiritCommunicationRewards.usedTalkLineIndexesBySpiritId[spirit.id] ?? [])
    : []
  const isDailyTalkLimitReached = todayClaimedCount >= SPIRIT_COMMUNICATION_DAILY_LIMIT

  useEffect(() => {
    if (!isTalkOpen) {
      setTypedTalkText('')
      return
    }
    let index = 0
    setTypedTalkText('')
    const timer = window.setInterval(() => {
      index += 1
      setTypedTalkText(activeTalkLine.slice(0, index))
      if (index >= activeTalkLine.length) {
        window.clearInterval(timer)
      }
    }, 42)
    return () => window.clearInterval(timer)
  }, [activeTalkLine, isTalkOpen])

  const triggerSpiritTalk = () => {
    if (isDailyTalkLimitReached) {
      setIsTalkOpen(true)
      setTalkFeedback('이 정령과의 오늘 소통 보상 3회를 모두 받았습니다.')
      return
    }

    const availableLineIndexes = effectiveConversationLines
      .map((_, index) => index)
      .filter((index) => !todayUsedTalkLineIndexes.includes(index))
    const randomPool = availableLineIndexes.length > 0
      ? availableLineIndexes
      : effectiveConversationLines.map((_, index) => index)
    const nextIndex = randomPool[Math.floor(Math.random() * randomPool.length)] ?? 0

    setTalkLineIndex(nextIndex)
    setIsTalkOpen(true)

    const reward = claimSpiritCommunicationReward(spirit.id, nextIndex)
    if (reward.granted) {
      playRewardSfx()
      const rewardLabel = reward.rewardType === 'gold'
        ? `골드 +${reward.amount}`
        : reward.rewardType === 'mana'
          ? `마나 +${reward.amount}`
          : `경험치 +${reward.amount}`
      setTalkFeedback(`${rewardLabel} · 이 정령 남은 소통 ${reward.remaining}회`)
      return
    }
    setTalkFeedback('이 정령의 오늘 소통 보상은 모두 받았습니다.')
  }

  return (
    <div className="relative w-full h-full bg-black overflow-hidden">
      <img
        src={a('assets/background/book.png')}
        alt="정령 상세 배경"
        data-screen-editor-background
        className="absolute inset-0 w-full h-full object-cover opacity-80"
        draggable={false}
      />
      <div className="absolute inset-0" style={{ background: themeStyle.overlay }} />

      <TopBar onBack={() => setScreen('book')} />

      <div className="absolute inset-0 z-10 overflow-y-auto px-5 pt-[90px] pb-24">
        <div className="mx-auto w-full max-w-[360px] text-center">
          <div className="text-[#d4b183] font-semibold tracking-wide" style={{ fontSize: '36px', lineHeight: '1.2' }}>{spirit.name}</div>

          <div className="mt-2 flex items-center justify-center gap-2 text-[14px]">
            <span className="px-2 py-0.5 rounded-full border border-white/20 bg-white/10 text-white/80">
              {meta.typeLabel}
            </span>
            <span
              className="px-2 py-0.5 rounded-full border text-white/80"
              style={{
                color: detailRarityColor,
                borderColor: detailRarityColor,
                backgroundColor: 'rgba(255,255,255,0.04)',
              }}
            >
              {meta.rarityLabel}
            </span>
          </div>

          <div className="relative mt-4 h-[300px] flex items-center justify-center">
            <motion.div
              className="absolute w-[270px] h-[270px] rounded-full"
              animate={{ scale: [1, 1.06, 1], opacity: [0.2, 0.3, 0.2] }}
              transition={{ duration: 3.4, ease: 'easeInOut', repeat: Infinity }}
              style={{
                background: themeStyle.glow,
              }}
            />

            <motion.div
              className="relative z-10 w-[260px] h-[260px]"
              animate={{ y: [20, 17, 20] }}
              transition={{ duration: 2.8, ease: 'easeInOut', repeat: Infinity }}
            >
              {hasAnimatedFrames ? (
                <>
                  <motion.img
                    src={a(spiritFrames[0])}
                    alt={`${spirit.name} 프레임 1`}
                    className="absolute inset-0 w-full h-full object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.4)]"
                    draggable={false}
                    animate={{ opacity: [1, 0.15, 0.15, 0.15, 1] }}
                    transition={{ duration: 2.8, ease: 'linear', repeat: Infinity, times: [0, 0.25, 0.5, 0.75, 1] }}
                  />
                  <motion.img
                    src={a(spiritFrames[1])}
                    alt={`${spirit.name} 프레임 2`}
                    className="absolute inset-0 w-full h-full object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.4)]"
                    draggable={false}
                    animate={{ opacity: [0.15, 1, 0.15, 1, 0.15] }}
                    transition={{ duration: 2.8, ease: 'linear', repeat: Infinity, times: [0, 0.25, 0.5, 0.75, 1] }}
                  />
                  <motion.img
                    src={a(spiritFrames[2])}
                    alt={`${spirit.name} 프레임 3`}
                    className="absolute inset-0 w-full h-full object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.4)]"
                    draggable={false}
                    animate={{ opacity: [0.15, 0.15, 1, 0.15, 0.15] }}
                    transition={{ duration: 2.8, ease: 'linear', repeat: Infinity, times: [0, 0.25, 0.5, 0.75, 1] }}
                  />
                </>
              ) : (
                <img
                  src={a(getSpiritArtworkPath(spirit.id))}
                  alt={spirit.name}
                  className="absolute inset-0 w-full h-full object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.4)]"
                  draggable={false}
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = a('assets/codex/unknown.png')
                  }}
                />
              )}
            </motion.div>
          </div>

          <div className="-mt-[20px]">
            <button
              type="button"
              onClick={triggerSpiritTalk}
              disabled={isDailyTalkLimitReached}
              title={`말풍선 소통 (${todayClaimedCount}/${SPIRIT_COMMUNICATION_DAILY_LIMIT})`}
              aria-label={`말풍선 소통 (${todayClaimedCount}/${SPIRIT_COMMUNICATION_DAILY_LIMIT})`}
              className={`relative z-10 inline-flex h-12 w-12 items-center justify-center transition-opacity ${isDailyTalkLimitReached ? 'opacity-45 cursor-not-allowed' : 'opacity-100'}`}
            >
              <img src={a('assets/particle/talk.png')} alt="" aria-hidden className="h-12 w-12 object-contain" draggable={false} />
            </button>
            <AnimatePresence initial={false}>
              {isTalkOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -4, height: 0 }}
                  animate={{ opacity: 1, y: 0, height: 'auto' }}
                  exit={{ opacity: 0, y: -4, height: 0 }}
                  transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                  className="relative z-0 mt-[-13px] w-full overflow-hidden rounded-[16px] bg-[rgba(0,0,0,0.5)] px-6 py-3 text-center"
                >
                  <p className="min-h-[30px] whitespace-pre-line text-[14px] leading-[1.6]" style={{ color: accentColor }}>
                    {typedTalkText}
                    {typedTalkText.length < activeTalkLine.length && <span className="ml-0.5 animate-pulse">|</span>}
                  </p>
                  {talkFeedback && (
                    <p className="mt-0.5 text-[12px] text-white/50">{talkFeedback.startsWith('골드 ')
                      && <img src={a('assets/particle/money.png')} alt="" className="mr-1 inline-block h-4 w-4 object-contain align-middle" />}{talkFeedback}</p>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="mt-[12px] text-center">
            <div
              className="rounded-[16px] px-6 py-3"
              style={{ backgroundColor: meta.storyBoxColor || 'rgba(8,10,20,0.5)' }}
            >
              <p className="whitespace-pre-line text-[15px] leading-[1.7] text-white/90 break-words overflow-wrap-anywhere">
                {meta.story}
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {meta.keywords.map((keyword) => (
                  <span
                    key={keyword}
                    className="h-[20px] rounded-full bg-transparent px-1 text-[12px] leading-[20px]"
                    style={{
                      color: accentColor,
                      fontWeight: 600,
                      letterSpacing: '0.02em',
                    }}
                  >
                    #{keyword}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div
            className="my-8 h-px w-full"
            style={{
              background: `linear-gradient(90deg, transparent 0%, ${accentColor} 50%, transparent 100%)`,
              opacity: 0.75,
            }}
          />

          <div className="text-left">
            <button
              type="button"
              onClick={() => setIsHistoryOpen((prev) => !prev)}
              className="mb-2 flex w-full items-center justify-between gap-2 text-[15px] font-semibold tracking-wide text-[#c8c3b8]"
            >
              <span className="flex items-center gap-2">
                <img src={a('assets/particle/history.png')} alt="" className="h-4 w-4 object-contain" />
                <span>정령 소환 기록</span>
              </span>
              <img
                src={a(`assets/particle/${isHistoryOpen ? 'arrow_up.svg' : 'arrow_down.svg'}`)}
                alt=""
                className="h-4 w-4 object-contain"
              />
            </button>
            <AnimatePresence initial={false}>
              {isHistoryOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: 'easeOut' }}
                  className="mt-1 overflow-hidden rounded-[14px] bg-[rgba(255,255,255,0.03)] px-3 py-2.5 text-[13px] leading-[1.75] text-[#d7d2c8]"
                >
                  <div><span className="text-[#b8b1a4]">소환 횟수</span>: <span className="font-semibold text-[#e8e3d7]">{summonCountText}</span></div>
                  <div><span className="text-[#b8b1a4]">최고 일치율</span>: <span className="font-semibold text-[#e8e3d7]">{meta.requestMatchRate}</span></div>
                  <div><span className="text-[#b8b1a4]">첫 소환일</span>: <span className="font-semibold text-[#e8e3d7]">{firstMetDateText}</span></div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  )
}
