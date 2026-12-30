import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useState, useRef, useEffect, useSyncExternalStore, useCallback } from 'react'
import { createPortal } from 'react-dom'
import useAppStore from '../lib/store'
import { DEFAULT_SCENE_PROJECT, getEditorProject, getLayerImage, getLayerStyle, resolveSceneAsset, SCENE_ELEMENT_IMPORT_REVISION, subscribeToEditorProject, useSceneDesignWidth, useSceneViewportWidth } from '../lib/screenEditor'
import type { SceneLayer, ScenePage, SceneProject } from '../lib/screenEditor'
import SoftGlow from './SoftGlow'
import SideActions, { SideActionButton, SideActionPanel } from './SideActions'
import ParticlesCanvas from './ParticlesCanvas'
import UserProfile from './UserProfile'
import useRandomWiggle from '../lib/useRandomWiggle'
import { getOwnedTradeStones } from '../data/trade'
import { getStoryUnlocks } from '../data/chapterTwo'
import RowenVisit from './RowenVisit'
import ChapterTwoVisit from './ChapterTwoVisit'
import ChapterThreeVisit from './ChapterThreeVisit'
import ChapterFourVisit from './ChapterFourVisit'
import AnimatedNumber from './AnimatedNumber'
import { playCoinSound } from '../lib/coinSound'
import { playMailboxSound } from '../lib/mailboxSound'
import Mailbox from './Mailbox'
import PersonGiftVisit from './PersonGiftVisit'
import GameSettingsPopup from './GameSettingsPopup'
import './MainScreen.css'

function playVisitBell() {
  try {
    const sound = new Audio(`${import.meta.env.BASE_URL}assets/sound/door-bell.mp3`)
    void sound.play().catch((error: unknown) => console.warn('방문 벨소리를 재생하지 못했습니다.', error))
  } catch (error) {
    console.warn('방문 벨소리를 재생하지 못했습니다.', error)
  }
}

export default function MainScreen() {
  const a = (p: string) => `${import.meta.env.BASE_URL}${p.replace(/^\//, '')}`
  const setScreen = useAppStore(s => s.setScreen)
  const openTrade = useAppStore(s => s.openTrade)
  const inventory = useAppStore(s => s.inventory)
  const craftedItems = useAppStore(s => s.craftedItems)
  const appraisals = useAppStore(s => s.stoneAppraisals)
  const seenAuctionItemIds = useAppStore(s => s.seenAuctionItemIds)
  const rowenRequest = useAppStore(s => s.rowen.request)
  const rowenGift = useAppStore(s => s.rowen.gift)
  const chapterOne = useAppStore(s => s.chapterOne)
  const chapterTwo = useAppStore(s => s.chapterTwo)
  const chapterThree = useAppStore(s => s.chapterThree)
  const chapterFour = useAppStore(s => s.chapterFour)
  const advanceChapterTwo = useAppStore(s => s.advanceChapterTwo)
  const advanceChapterThree = useAppStore(s => s.advanceChapterThree)
  const advanceChapterFour = useAppStore(s => s.advanceChapterFour)
  const progressionEnabled = useAppStore(s => s.progressionEnabled)
  const startChapterOne = useAppStore(s => s.startChapterOne)
  const mail = useAppStore(s => s.mail)
  const rowenNoticePending = useAppStore(s => s.rowenNoticePending)
  const tutorialCompleted = useAppStore(s => s.tutorialCompleted)
  const showLevelUpPopup = useAppStore(s => s.showLevelUpPopup)
  const pendingLevelUp = useAppStore(s => s.pendingLevelUp)
  const dayTransition = useAppStore(s => s.dayTransition)
  const ticketRewardPending = useAppStore(s => s.ticketRewardQueue.length > 0)
  const screen = useAppStore(s => s.screen)
  const gameDay = useAppStore(s => s.gameDay)
  const unlocks = getStoryUnlocks(chapterOne.phase, chapterTwo, progressionEnabled, gameDay.day, chapterThree)
  const gameDayError = useAppStore(s => s.gameDayError)
  const ensureGameDay = useAppStore(s => s.ensureGameDay)
  const restoreDayResult = useAppStore(s => s.restoreDayResult)
  const advanceGameDay = useAppStore(s => s.advanceGameDay)
  const setProgress = useAppStore(s => s.setProgress)
  const coins = useAppStore(s => s.coins)
  const mana = useAppStore(s => s.mana)
  const recomputeMana = useAppStore(s => s.recomputeMana)
  const resetGameData = useAppStore(s => s.resetGameData)
  const sceneProject = useSyncExternalStore(subscribeToEditorProject, getEditorProject, getEditorProject)
  const viewportWidth = useSceneViewportWidth()
  const sceneDesignWidth = useSceneDesignWidth()
  const isCompactViewport = viewportWidth <= 360
  const [menuOpen, setMenuOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [rowenVisitOpen, setRowenVisitOpen] = useState(false)
  const [rowenEntry, setRowenEntry] = useState<'menu' | 'event' | 'chapter'>('menu')
  const [chapterOneError, setChapterOneError] = useState('')
  const [chapterTwoOpen, setChapterTwoOpen] = useState(false)
  const [chapterTwoError, setChapterTwoError] = useState('')
  const [chapterThreeOpen, setChapterThreeOpen] = useState(false)
  const [chapterThreeError, setChapterThreeError] = useState('')
  const [chapterFourOpen, setChapterFourOpen] = useState(false)
  const [chapterFourError, setChapterFourError] = useState('')
  const [mailOpen, setMailOpen] = useState(false)
  const [personVisitId, setPersonVisitId] = useState<string | null>(null)
  const mailDay = gameDay.date
  const [dayNotice, setDayNotice] = useState('')
  const [coinGain, setCoinGain] = useState<{ id: number; from: number; to: number; x: number; y: number; targetX: number; targetY: number } | null>(null)
  const coinTargetRef = useRef<HTMLImageElement>(null)
  const coinSequence = useRef(0)
  const previousCoins = useRef(coins)
  const previousTutorialCompleted = useRef(tutorialCompleted)
  const lastChapterVisit = useRef<string | null>(null)
  const chapterTwoVisitAttempted = useRef(false)
  const chapterThreeVisitAttempted = useRef(false)
  const chapterFourVisitAttempted = useRef(false)
  const reducedMotion = useReducedMotion()
  const [customPageId, setCustomPageId] = useState<string | null>(null)
  const [pressedLayerId, setPressedLayerId] = useState<string | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const mainPage = sceneProject.pages.find(page => page.id === 'main')
  const defaultMainPage = DEFAULT_SCENE_PROJECT.pages.find(page => page.id === 'main')
  const hiddenCoreLayerIds = new Set(mainPage?.hiddenCoreLayerIds ?? [])
  const coreNameById: Record<string, string> = { exchange: '공방', expedition: '던전', craft: '솥' }
  const activeCustomPageId = customPageId === '__game_main__' ? null : customPageId ?? (!mainPage ? sceneProject.startPageId : null)
  const currentCustomPage = activeCustomPageId ? sceneProject.pages.find(page => page.id === activeCustomPageId) : undefined
  const mainBackground = mainPage ? mainPage.background : 'assets/background/main_back_em.png'
  const stones = getOwnedTradeStones(craftedItems, inventory)
  const hasUnappraisedStone = stones.some(([id]) => appraisals[id]?.status !== 'completed')
  const hasUnseenAuctionStone = stones.some(([id]) => !seenAuctionItemIds.includes(id))
  const hasUnreadMail = mail.letters.some(letter => !letter.read && letter.arrivalDay <= mailDay)
    || (mail.gifts?.some(gift => !gift.claimed && gift.date <= mailDay) ?? false)
  const hasArrivedMail = mail.letters.some(letter => letter.arrivalDay <= mailDay)
    || (mail.gifts?.some(gift => gift.date <= mailDay) ?? false)
  const pendingPersonVisit = mail.gifts?.find(gift => gift.visitPending && gift.date <= mailDay)
  const closeRowenVisit = () => {
    if (rowenVisitOpen) playMailboxSound('merchant_open')
    setRowenVisitOpen(false)
  }
  const getMainLayer = (id: string) => {
    const savedLayer = mainPage?.layers.find(layer => layer.id === id)
    if (savedLayer) return savedLayer
    const hasImportedLayer = mainPage?.elementImportRevision === SCENE_ELEMENT_IMPORT_REVISION && mainPage.layers.some(layer => layer.sourceSelector && layer.groupName === coreNameById[id])
    return hiddenCoreLayerIds.has(id) || hasImportedLayer ? undefined : defaultMainPage?.layers.find(layer => layer.id === id)
  }

  const animateCoinGain = useCallback((from: number, source: HTMLElement | null, fallbackPosition?: { x: number; y: number }) => {
    const to = useAppStore.getState().coins
    if (to <= from) return
    const start = source?.getBoundingClientRect()
    const end = coinTargetRef.current?.getBoundingClientRect()
    const origin = start
      ? { x: start.left + start.width / 2, y: start.top + start.height / 2 }
      : fallbackPosition
    if (!origin || !end) {
      console.warn('골드 보상 연출의 위치를 찾지 못했습니다.')
      return
    }
    playCoinSound()
    setCoinGain({ id: ++coinSequence.current, from, to,
      x: origin.x, y: origin.y,
      targetX: end.left + end.width / 2, targetY: end.top + end.height / 2 })
  }, [])

  useEffect(() => {
    if (customPageId && customPageId !== '__game_main__' && !sceneProject.pages.some(page => page.id === customPageId)) setCustomPageId(null)
  }, [customPageId, sceneProject])

  useEffect(() => {
    if (!tutorialCompleted || screen !== 'main' || dayTransition !== null || ticketRewardPending
      || showLevelUpPopup || pendingLevelUp || chapterOne.phase !== 'notStarted') return
    const delay = previousTutorialCompleted.current || reducedMotion ? 1000 : 2000
    const timer = window.setTimeout(() => {
      const result = startChapterOne()
      if (!result.ok) {
        console.error('제1장을 시작하지 못했습니다.')
        setChapterOneError('제 1장 진행 상황을 저장하지 못했어요. 다시 시도해 주세요.')
      } else {
        setChapterOneError('')
        setRowenEntry('chapter')
        setRowenVisitOpen(true)
      }
    }, delay)
    return () => window.clearTimeout(timer)
  }, [tutorialCompleted, screen, dayTransition, ticketRewardPending, showLevelUpPopup, pendingLevelUp, chapterOne.phase, startChapterOne, reducedMotion])

  useEffect(() => {
    if (screen !== 'main' || dayTransition !== null || ticketRewardPending || showLevelUpPopup || pendingLevelUp
      || !['welcome', 'request', 'intro', 'delivery'].includes(chapterOne.phase)) return
    setRowenEntry('chapter')
    setRowenVisitOpen(true)
  }, [screen, dayTransition, ticketRewardPending, showLevelUpPopup, pendingLevelUp, chapterOne.phase])

  useEffect(() => {
    if (chapterOne.phase === 'notStarted') {
      lastChapterVisit.current = null
      return
    }
    if (!rowenVisitOpen || rowenEntry !== 'chapter' || currentCustomPage) return
    const visit = chapterOne.phase === 'request' ? 'welcome' : chapterOne.phase
    if (!['welcome', 'intro', 'delivery'].includes(visit) || lastChapterVisit.current === visit) return
    lastChapterVisit.current = visit
    playVisitBell()
  }, [chapterOne.phase, rowenVisitOpen, rowenEntry, currentCustomPage])

  useEffect(() => {
    if (screen !== 'main') {
      chapterTwoVisitAttempted.current = false
      return
    }
    if (chapterOne.phase !== 'complete' || chapterTwo === 'complete' || chapterTwo === 'exchange' || chapterTwoVisitAttempted.current
      || rowenVisitOpen || mailOpen || personVisitId || currentCustomPage
      || chapterThreeOpen || chapterFourOpen || dayTransition !== null || ticketRewardPending
      || showLevelUpPopup || pendingLevelUp || !tutorialCompleted) return
    chapterTwoVisitAttempted.current = true
    if (chapterTwo === 'notStarted') {
      const result = advanceChapterTwo('notStarted')
      if (!result.ok) {
        chapterTwoVisitAttempted.current = false
        setChapterTwoError('제 2장을 시작하지 못했어요. 다시 시도해 주세요.')
        return
      }
    }
    setChapterTwoError('')
    setChapterTwoOpen(true)
  }, [chapterOne.phase, chapterTwo, screen, rowenVisitOpen, mailOpen, personVisitId,
    currentCustomPage, chapterThreeOpen, chapterFourOpen, dayTransition, ticketRewardPending, showLevelUpPopup,
    pendingLevelUp, tutorialCompleted, advanceChapterTwo])

  useEffect(() => {
    if (screen !== 'main') {
      chapterThreeVisitAttempted.current = false
      return
    }
    if (chapterTwo !== 'complete' || chapterThree === 'complete' || chapterThreeVisitAttempted.current
      || rowenVisitOpen || rowenNoticePending || mailOpen || personVisitId || pendingPersonVisit
      || currentCustomPage || chapterTwoOpen || chapterFourOpen || dayTransition !== null
      || ticketRewardPending || showLevelUpPopup || pendingLevelUp || !tutorialCompleted) return
    chapterThreeVisitAttempted.current = true
    if (chapterThree === 'notStarted') {
      const result = advanceChapterThree('notStarted')
      if (!result.ok) {
        chapterThreeVisitAttempted.current = false
        setChapterThreeError('제 3장을 시작하지 못했어요. 다시 시도해 주세요.')
        return
      }
    }
    setChapterThreeError('')
    setChapterThreeOpen(true)
    playVisitBell()
  }, [screen, chapterTwo, chapterThree, rowenVisitOpen, rowenNoticePending, mailOpen, personVisitId,
    pendingPersonVisit, currentCustomPage, chapterTwoOpen, chapterFourOpen, dayTransition, ticketRewardPending,
    showLevelUpPopup, pendingLevelUp, tutorialCompleted, advanceChapterThree])

  useEffect(() => {
    if (screen !== 'main') {
      chapterFourVisitAttempted.current = false
      return
    }
    if (chapterThree !== 'complete' || chapterFour === 'complete' || chapterFourVisitAttempted.current
      || rowenVisitOpen || rowenNoticePending || mailOpen || personVisitId || pendingPersonVisit
      || currentCustomPage || chapterTwoOpen || chapterThreeOpen || dayTransition !== null
      || ticketRewardPending || showLevelUpPopup || pendingLevelUp || !tutorialCompleted) return
    chapterFourVisitAttempted.current = true
    if (chapterFour === 'notStarted') {
      const result = advanceChapterFour('notStarted')
      if (!result.ok) {
        chapterFourVisitAttempted.current = false
        setChapterFourError('제 4장을 시작하지 못했어요. 다시 시도해 주세요.')
        return
      }
    }
    setChapterFourError('')
    setChapterFourOpen(true)
    playVisitBell()
  }, [screen, chapterThree, chapterFour, rowenVisitOpen, rowenNoticePending, mailOpen, personVisitId,
    pendingPersonVisit, currentCustomPage, chapterTwoOpen, chapterThreeOpen, dayTransition, ticketRewardPending,
    showLevelUpPopup, pendingLevelUp, tutorialCompleted, advanceChapterFour])

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!menuRef.current) return
      if (!menuRef.current.contains(e.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  // Keep mana display in sync on main screen as well.
  useEffect(() => {
    const id = setInterval(() => recomputeMana(), 1000)
    return () => clearInterval(id)
  }, [recomputeMana])

  useEffect(() => {
    if (!coinGain) return
    const timer = window.setTimeout(() => setCoinGain(null), 1500)
    return () => window.clearTimeout(timer)
  }, [coinGain])

  useEffect(() => {
    if (!previousTutorialCompleted.current && tutorialCompleted && coins > previousCoins.current) {
      animateCoinGain(previousCoins.current, null, { x: window.innerWidth / 2, y: window.innerHeight * .82 })
    }
    previousCoins.current = coins
    previousTutorialCompleted.current = tutorialCompleted
  }, [tutorialCompleted, coins, animateCoinGain])

  useEffect(() => {
    if (!pendingPersonVisit || personVisitId || rowenNoticePending || rowenVisitOpen || chapterTwoOpen
      || chapterThreeOpen || chapterFourOpen || mailOpen || currentCustomPage
      || (chapterOne.phase === 'complete' && chapterTwo !== 'complete')
      || !tutorialCompleted || screen !== 'main' || showLevelUpPopup || pendingLevelUp || dayTransition !== null || ticketRewardPending) return
    const timer = window.setTimeout(() => {
      setPersonVisitId(pendingPersonVisit.id)
      playVisitBell()
    }, 350)
    return () => window.clearTimeout(timer)
  }, [pendingPersonVisit, personVisitId, rowenNoticePending, rowenVisitOpen, chapterTwoOpen, chapterThreeOpen,
    chapterFourOpen, mailOpen, currentCustomPage,
    chapterOne.phase, chapterTwo, tutorialCompleted, screen, showLevelUpPopup, pendingLevelUp, dayTransition, ticketRewardPending])

  if (currentCustomPage) {
    return <RuntimeScenePage page={currentCustomPage} project={sceneProject} onNavigate={id => setCustomPageId(id === 'main' ? null : id)} onReturn={() => setCustomPageId(mainPage ? null : '__game_main__')} />
  }

  const activateLayer = (layer: SceneLayer | undefined, defaultScreen: Parameters<typeof setScreen>[0]) => {
    const destination = sceneProject.pages.find(page => page.id === layer?.destinationPageId)
    if (destination?.gameScreen) {
      setScreen(destination.gameScreen)
      return
    }
    if (destination) {
      setCustomPageId(destination.id)
      return
    }
    setScreen(defaultScreen)
  }

  return (
    <div className="relative w-full h-full bg-black">
      {/* background image */}
      {mainBackground && <img
        src={resolveSceneAsset(mainBackground)}
        alt="Main background"
        data-screen-editor-background
        className="absolute inset-0 w-full h-full object-cover"
      />}

      {/* glow overlay similar to splash */}
      <div className="absolute inset-0 z-[5] pointer-events-none">
        <div className="absolute left-0 top-0 ml-[-70px] mt-[70px] opacity-70">
          <SoftGlow />
        </div>
        <div className="absolute right-3 bottom-20 opacity-50 scale-90">
          <SoftGlow />
        </div>
      </div>

      {/* side actions */}
      <SideActions>
        <SideActionPanel compact={isCompactViewport}>
          <SideActionButton label="교환" icon="assets/particle/change_icon.png" badge={false} compact={isCompactViewport} disabled={!unlocks.exchange} onClick={() => activateLayer(getMainLayer('exchange'), 'exchange')} />
          <SideActionButton label="우편" icon="assets/particle/post_icon.png" badge={Boolean(rowenRequest || rowenGift) || hasUnreadMail} compact={isCompactViewport} disabled={!unlocks.mail} suppressTapSfx onClick={() => { playMailboxSound('merchant_open'); setRowenEntry('menu'); setRowenVisitOpen(true) }} />
          <SideActionButton label="감정" icon="assets/particle/magnific_icon.png" badge={hasUnappraisedStone || chapterOne.phase === 'clues'} compact={isCompactViewport} disabled={!unlocks.sale} onClick={() => openTrade('sale', 'main')} />
          <SideActionButton label="경매" icon="assets/particle/auction_icon.png" badge={hasUnseenAuctionStone} compact={isCompactViewport} disabled={!unlocks.auction} onClick={() => openTrade('auction', 'main')} />
        </SideActionPanel>
      </SideActions>
      <div className="absolute bottom-5 right-7 z-20 flex flex-col items-center gap-2">
        <div className="flex gap-1.5" role="img" aria-label={`오늘 활동 ${gameDay.activities}/3`}>
          {[0, 1, 2].map(index => <span key={index} className={`h-2.5 w-2.5 rounded-full border border-[#a5a2a3] ${index < gameDay.activities ? 'bg-[#e2c39a]' : 'bg-transparent'}`} />)}
        </div>
        <button type="button" aria-label="다음 날" onClick={() => {
          if (gameDayError) setDayNotice(ensureGameDay().ok ? '일차를 저장했어요.' : '일차를 저장하지 못했어요.')
          else if (gameDay.pending) restoreDayResult()
          else setDayNotice(advanceGameDay(gameDay.day).ok ? '' : '다음 날을 저장하지 못했어요.')
        }} className="next-day-button flex h-[80px] w-[80px] flex-col items-center justify-center text-white"
          style={{ backgroundImage: `url("${a('assets/particle/nextday.png')}")` }}>
          <span className="next-day-play-icon flex h-[38px] w-[38px] -translate-y-[1px] items-center justify-center text-[#e9c77e] drop-shadow-[0_1px_3px_rgba(35,22,12,0.8)]">
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 34 34" fill="currentColor">
              <path d="M6 3.5 29 17 6 30.5Z" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="mt-1 -translate-y-[6px] text-[11px] font-bold leading-none text-[#e9c77e] drop-shadow-[0_1px_2px_rgba(35,22,12,0.8)]">다음 날</span>
        </button>
        {dayNotice && <span role="status" className="absolute bottom-full right-0 mb-2 whitespace-nowrap rounded-lg bg-[#1a1021]/90 px-3 py-2 text-xs text-[#f5dfb6]">{dayNotice}</span>}
      </div>

      {/* right-side single settings icon */}
      <div className="absolute right-[13px] top-[109px] z-20 pointer-events-auto">
        <div ref={menuRef} className="relative inline-block w-[46px]">
          <motion.button type="button" whileTap={{ scale: 0.96 }} aria-label="설정" className="group relative w-[46px] h-[46px]" onClick={() => setMenuOpen(v => !v)}>
            <span className="relative w-full h-full rounded-full bg-transparent flex items-center justify-center">
              <span aria-hidden className="pointer-events-none absolute -inset-2 rounded-full bg-[radial-gradient(closest-side,rgba(8,10,22,0.95),rgba(8,10,22,0)_72%)] blur-[16px]" />
              <img src={a('assets/particle/set_icon.png')} alt="설정" className="w-9 h-9 object-contain drop-shadow-[0_0_14px_rgba(8,10,22,0.6)]" draggable={false} />
            </span>
          </motion.button>
          {menuOpen && (
            <div className="absolute right-0 top-full mt-2 w-[130px] rounded-lg bg-[rgba(10,12,30,0.85)] border border-white/10 backdrop-blur-md shadow-[0_10px_30px_rgba(0,0,0,0.45)] overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  setSettingsOpen(true)
                }}
                className="w-full text-center px-3 py-2 text-[14px] text-[#cfd3db] hover:bg-white/10"
              >
                게임설정
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  setScreen('license')
                }}
                className="w-full text-center px-3 py-2 text-[14px] text-[#cfd3db] hover:bg-white/10"
              >
                라이선스
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  setProgress(0)
                  setScreen('loading')
                }}
                className="w-full text-center px-3 py-2 text-[14px] text-[#cfd3db] hover:bg-white/10"
              >
                재시작
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  window.close()
                }}
                className="w-full text-center px-3 py-2 text-[14px] text-red-400 hover:bg-white/10"
              >
                게임종료
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  const confirmed = window.confirm('데이터를 초기화하고 처음부터 다시 시작할까요?')
                  if (!confirmed) return
                  resetGameData()
                }}
                className="w-full text-center px-3 py-2 text-[14px] text-[#cfd3db] hover:bg-white/10"
              >
                데이터초기화
              </button>
            </div>
          )}
        </div>
      </div>

      {settingsOpen && createPortal(<GameSettingsPopup onClose={() => setSettingsOpen(false)} />, document.body)}

      {/* dim overlay for readability */}
      <div className="absolute inset-0 bg-black/20" />

      {/* Top-right currency badges (coin + mana), no plus button */}
      <div className={`absolute ${rowenVisitOpen ? 'z-[75]' : 'z-10'} flex items-center gap-2`} style={{ top: isCompactViewport ? 28 : 32, right: isCompactViewport ? 14 : 17 }}>
        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          className="flex items-center gap-2 rounded-full px-3 py-1.5 bg-[rgba(10,12,30,0.55)] border border-white/10 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_6px_24px_rgba(0,0,0,0.25)]"
          aria-label="코인"
        >
          <span className="relative inline-flex w-5 h-5 items-center justify-center">
            <span aria-hidden className="pointer-events-none absolute inset-0 rounded-full bg-[radial-gradient(closest-side,rgba(255,214,99,0.55),rgba(255,214,99,0)_70%)] blur-[6px]" />
            <img ref={coinTargetRef} src={a('assets/particle/money.png')} alt="coin" className="relative w-5 h-5 drop-shadow-[0_0_8px_rgba(227,189,135,0.35)]" />
          </span>
          <span className={`text-white/90 font-semibold tabular-nums ${isCompactViewport ? 'text-[12px]' : 'text-[14px]'}`}>{coinGain?.to === coins
            ? <AnimatedNumber key={coinGain.id} initialValue={coinGain.from} value={coins} duration={.8} reducedMotion={reducedMotion} />
            : coins.toLocaleString()}</span>
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          className="flex items-center gap-2 rounded-full px-3 py-1.5 bg-[rgba(10,12,30,0.55)] border border-white/10 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_6px_24px_rgba(0,0,0,0.25)]"
          aria-label="마나"
        >
          <span className="relative inline-flex w-5 h-5 items-center justify-center">
            <span aria-hidden className="pointer-events-none absolute inset-0 rounded-full bg-[radial-gradient(closest-side,rgba(155,203,255,0.5),rgba(155,203,255,0)_70%)] blur-[6px]" />
            <img src={a('assets/particle/gem.png')} alt="mana" className="relative w-5 h-5 drop-shadow-[0_0_8px_rgba(155,203,255,0.35)]" />
          </span>
          <span className={`text-white/90 font-semibold tabular-nums ${isCompactViewport ? 'text-[12px]' : 'text-[14px]'}`}>{mana}</span>
        </motion.button>
      </div>

      {/* Top-left user profile */}
      <UserProfile />

      {/* subtle particles like loading screen (lower density) */}
      <div className="absolute inset-0 z-[3] pointer-events-none">
        <AnimatePresence initial={false}>
          <motion.div key={gameDay.weather} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1.2 }}>
            <div className={`absolute inset-0 ${gameDay.weather === 'clear' ? 'opacity-60' : ''}`}>
              <ParticlesCanvas weather={gameDay.weather} density={0.00007} baseAlpha={0.2} swingAlpha={0.7} sizeScale={1.35} />
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* main interactive buildings (1차 배치) */}
      <div className="absolute inset-0 z-[6] pointer-events-auto select-none">
        {/* 공방 (좌측) */}
        {unlocks.exchange && getMainLayer('exchange') && <motion.button
          type="button"
          disabled={!unlocks.exchange}
          aria-label="공방"
          whileTap={!unlocks.exchange || getMainLayer('exchange')?.effect === 'none' ? undefined : { scale: 0.9, y: 2 }}
          style={getLayerStyle(getMainLayer('exchange')!, sceneDesignWidth)}
          className={`absolute max-w-none cursor-pointer overflow-visible${unlocks.exchange ? '' : ' opacity-40'}`}
          onPointerDown={() => setPressedLayerId('exchange')}
          onPointerUp={() => setPressedLayerId(null)}
          onPointerLeave={() => setPressedLayerId(null)}
          onClick={() => activateLayer(getMainLayer('exchange'), 'exchange')}
          data-tutorial-target="exchange"
        >
          <Wiggly className="h-full">
            <span
              aria-hidden
              className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[85%] h-[85%] rounded-full blur-[18px] -z-10 bg-[radial-gradient(closest-side,rgba(255,223,88,0.55),rgba(255,223,88,0)_70%)] animate-[glowFlicker_2400ms_ease-in-out_infinite]"
            />
            {getLayerImage(getMainLayer('exchange')!, pressedLayerId === 'exchange' ? 'pressed' : 'default') && <img
              src={resolveSceneAsset(getLayerImage(getMainLayer('exchange')!, pressedLayerId === 'exchange' ? 'pressed' : 'default'))}
              alt="공방"
              className="block h-full w-full object-contain"
              draggable={false}
            />}

            {/* 공방 앞 라벨 + 텍스트 */}
            <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-[calc(-5%+170px)] z-[3] w-[46%] max-w-none ml-[70px]">
              <img
                src={a('assets/particle/M_brown.png')}
                alt="라벨"
                className="w-full h-auto object-contain drop-shadow-[0_4px_18px_rgba(0,0,0,0.35)]"
                draggable={false}
              />
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="-translate-y-[2px] inline-block font-semibold tracking-wide text-[#ac8a7a]" style={{ fontSize: `${Math.min(15, Math.max(12, viewportWidth * 0.03))}px` }}>
                  교환 하기
                </span>
              </div>
            </div>
          </Wiggly>
        </motion.button>}

        {/* 던전 (우측) */}
        {getMainLayer('expedition') && <motion.button
          type="button"
          aria-label="던전"
          whileTap={getMainLayer('expedition')?.effect === 'none' ? undefined : { scale: 0.9, y: 2 }}
          style={getLayerStyle(getMainLayer('expedition')!, sceneDesignWidth)}
          className="main-dungeon-cta absolute max-w-none cursor-pointer overflow-visible"
          onPointerDown={() => setPressedLayerId('expedition')}
          onPointerUp={() => setPressedLayerId(null)}
          onPointerLeave={() => setPressedLayerId(null)}
          onClick={() => activateLayer(getMainLayer('expedition'), 'expedition')}
        >
          <Wiggly className="h-full">
            <span
              aria-hidden
              className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[85%] h-[85%] rounded-full blur-[18px] -z-10 bg-[radial-gradient(closest-side,rgba(255,223,88,0.5),rgba(255,223,88,0)_70%)] animate-[glowFlicker_2600ms_ease-in-out_infinite]"
            />
            {getLayerImage(getMainLayer('expedition')!, pressedLayerId === 'expedition' ? 'pressed' : 'default') && <img
              src={resolveSceneAsset(getLayerImage(getMainLayer('expedition')!, pressedLayerId === 'expedition' ? 'pressed' : 'default'))}
              alt="던전"
              className="block h-full w-full object-contain"
              style={{ transform: 'translateY(-10px) scale(1.08)' }}
              draggable={false}
            />}

            {/* 던전 앞 라벨 + 텍스트 */}
            <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-[calc(-5%+225px)] z-[3] w-[46%] max-w-none">
              <img
                src={a('assets/particle/M_brown.png')}
                alt="라벨"
                className="w-full h-auto object-contain drop-shadow-[0_4px_18px_rgba(0,0,0,0.35)]"
                draggable={false}
              />
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="-translate-y-[2px] inline-block font-semibold tracking-wide text-[#ac8a7a]" style={{ fontSize: `${Math.min(15, Math.max(12, viewportWidth * 0.03))}px` }}>
                  탐험 가기
                </span>
              </div>
            </div>
          </Wiggly>
        </motion.button>}

        {/* 솥 (가운데, 최상단) - 래퍼로 위치 고정하여 클릭 시 이동 버그 방지 */}
        {getMainLayer('craft') && <div style={getLayerStyle(getMainLayer('craft')!, sceneDesignWidth)} className="absolute" data-tutorial-target="workshop">
          <button
            type="button"
            aria-label="솥"
            className="relative block h-full w-full cursor-pointer overflow-visible"
            onPointerDown={() => setPressedLayerId('craft')}
            onPointerUp={() => setPressedLayerId(null)}
            onPointerLeave={() => setPressedLayerId(null)}
            onPointerCancel={() => setPressedLayerId(null)}
            onClick={() => activateLayer(getMainLayer('craft'), 'craft')}
          >
            <span aria-hidden className="absolute -inset-2" />
            <motion.span className="pointer-events-none block h-full w-full"
              animate={pressedLayerId === 'craft' && getMainLayer('craft')?.effect !== 'none' ? { scale: 0.9, y: 2 } : { scale: 1, y: 0 }}>
            <Wiggly strength="pot" className="h-full">
              <span
                aria-hidden
                className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[88%] h-[88%] rounded-full blur-[22px] -z-10 bg-[radial-gradient(closest-side,rgba(255,223,88,0.6),rgba(255,223,88,0)_72%)] animate-[glowFlicker_2200ms_ease-in-out_infinite]"
              />
              {getLayerImage(getMainLayer('craft')!, pressedLayerId === 'craft' ? 'pressed' : 'default') && <img
                src={resolveSceneAsset(getLayerImage(getMainLayer('craft')!, pressedLayerId === 'craft' ? 'pressed' : 'default'))}
                alt="솥"
                className="block h-full w-full object-contain"
                style={{ transform: 'translateY(-10px) scale(1.08)' }}
                draggable={false}
              />}

              {/* 솥 앞 라벨 + 텍스트 */}
              <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-[calc(-6%+10px)] z-[3] w-[56%] max-w-none">
                <img
                  src={a('assets/particle/M_brown.png')}
                  alt="라벨"
                  className="w-full h-auto object-contain drop-shadow-[0_4px_18px_rgba(0,0,0,0.35)]"
                  draggable={false}
                />
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="-translate-y-[2px] inline-block font-semibold tracking-wide text-[#ac8a7a]" style={{ fontSize: `${Math.min(15, Math.max(12, viewportWidth * 0.03))}px` }}>
                    제작 하기
                  </span>
                </div>
              </div>
            </Wiggly>
            </motion.span>
          </button>
        </div>}
        {mainPage?.layers.filter(layer => !layer.sourceSelector && !['exchange', 'expedition', 'craft'].includes(layer.id) && Boolean(getLayerImage(layer))).map(layer => (
          <motion.button key={layer.id} type="button" aria-label={layer.name} style={getLayerStyle(layer, sceneDesignWidth)} className="absolute overflow-hidden p-0" whileTap={layer.effect === 'none' ? undefined : { scale: 0.94 }} onClick={() => layer.destinationPageId && setCustomPageId(layer.destinationPageId)}>
            <img src={resolveSceneAsset(getLayerImage(layer))} alt={layer.name} draggable={false} className="h-full w-full" style={{ objectFit: layer.imageFit ?? 'contain' }} />
          </motion.button>
        ))}
      </div>
      <AnimatePresence>
        {mailOpen && <Mailbox key="mailbox" onClose={() => setMailOpen(false)} onOpenRowen={() => { setMailOpen(false); setRowenEntry('event'); setRowenVisitOpen(true) }} />}
      </AnimatePresence>
      {chapterOneError && <p role="alert" className="absolute bottom-4 left-4 right-4 z-[95] rounded-lg bg-[#291b25] p-3 text-sm text-[#ffb5a8]">{chapterOneError}</p>}
      {chapterTwoError && <p role="alert" className="absolute bottom-4 left-4 right-4 z-[95] rounded-lg bg-[#291b25] p-3 text-sm text-[#ffb5a8]">{chapterTwoError}</p>}
      {chapterThreeError && <p role="alert" className="absolute bottom-4 left-4 right-4 z-[95] rounded-lg bg-[#291b25] p-3 text-sm text-[#ffb5a8]">{chapterThreeError}</p>}
      {chapterFourError && <p role="alert" className="absolute bottom-4 left-4 right-4 z-[95] rounded-lg bg-[#291b25] p-3 text-sm text-[#ffb5a8]">{chapterFourError}</p>}
      <RowenVisit open={rowenVisitOpen} setOpen={open => open ? setRowenVisitOpen(true) : closeRowenVisit()} entry={rowenEntry} hasArrivedMail={hasArrivedMail} hasUnreadMail={hasUnreadMail}
        blocked={Boolean(personVisitId) || mailOpen || chapterTwoOpen || chapterThreeOpen || chapterFourOpen
          || chapterOne.phase !== 'complete' || chapterTwo !== 'complete'}
        onAutoVisit={() => { playVisitBell(); setRowenEntry('event'); setRowenVisitOpen(true) }}
        onOpenMailbox={() => { playMailboxSound('paper'); closeRowenVisit(); setMailOpen(true) }}
        onReward={(from, source) => animateCoinGain(from, source)} />
      {personVisitId && <PersonGiftVisit id={personVisitId} onClose={() => setPersonVisitId(null)} />}
      {chapterTwoOpen && <ChapterTwoVisit onClose={() => setChapterTwoOpen(false)} />}
      {chapterThreeOpen && <ChapterThreeVisit onClose={() => setChapterThreeOpen(false)} />}
      {chapterFourOpen && <ChapterFourVisit onClose={() => setChapterFourOpen(false)} />}
      {coinGain && !reducedMotion && createPortal(<div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[9999]">
        {Array.from({ length: 7 }, (_, index) => <motion.img key={`${coinGain.id}-${index}`}
          src={a('assets/particle/money.png')} alt="" draggable={false} className="absolute left-0 top-0 h-[22px] w-[22px]"
          initial={{ x: coinGain.x - 11, y: coinGain.y - 11, scale: .6, opacity: 0 }}
          animate={{ x: [coinGain.x - 11, coinGain.x + (index % 3 - 1) * 16, coinGain.targetX - 11],
            y: [coinGain.y - 11, coinGain.y + 24 + index % 2 * 12, coinGain.targetY - 11],
            scale: [.6, 1, .65], opacity: [0, 1, 1, 0] }}
          transition={{ duration: .65, delay: index * .055, ease: 'easeIn' }} />)}
      </div>, document.body)}
    </div>
  )
}

function Wiggly({ children, strength, className }: { children: React.ReactNode, strength?: 'pot' | 'default', className?: string }) {
  const controls = useRandomWiggle(
    4200 + Math.random() * 1500,
    8800 + Math.random() * 1800,
    strength === 'pot' ? 1.4 : 0.9,
    0.72,
  )
  return (
    <motion.div
      animate={controls}
      className={className}
      style={{ transformOrigin: '50% 85%' }}
      transition={{ duration: 0.72, ease: 'easeInOut' }}
    >
      {children}
    </motion.div>
  )
}

function RuntimeScenePage({ page, project, onNavigate, onReturn }: { page: ScenePage; project: SceneProject; onNavigate: (id: string) => void; onReturn: () => void }) {
  const sceneDesignWidth = useSceneDesignWidth()
  return (
    <div className="relative h-full w-full overflow-hidden bg-black">
      {page.background && <img src={resolveSceneAsset(page.background)} alt="" className="absolute inset-0 h-full w-full object-fill" />}
      {page.layers.filter(layer => Boolean(getLayerImage(layer))).slice().sort((left, right) => left.z - right.z).map(layer => <motion.button key={layer.id} type="button" aria-label={layer.name} style={getLayerStyle(layer, sceneDesignWidth)} className="absolute overflow-hidden p-0" whileTap={layer.effect === 'none' ? undefined : { scale: layer.effect === 'press' ? 0.94 : 1 }} onClick={() => {
        if (layer.tapSound) {
          const sound = new Audio(resolveSceneAsset(layer.tapSound))
          void sound.play().catch(() => undefined)
        }
        if (layer.destinationPageId && project.pages.some(item => item.id === layer.destinationPageId)) onNavigate(layer.destinationPageId)
      }}>
        <img src={resolveSceneAsset(getLayerImage(layer))} alt={layer.name} draggable={false} className="h-full w-full object-contain" />
      </motion.button>)}
      <button type="button" onClick={onReturn} className="absolute left-3 top-3 z-50 rounded border border-white/20 bg-black/55 px-3 py-2 text-xs text-white/85">게임 메인</button>
    </div>
  )
}
