import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { STONE_FRAMES } from '../data/itemCrafting'
import type { CraftedItemDef } from '../data/itemCrafting'
import { BUYERS, getOwnedTradeStones, TRADE_SETTINGS } from '../data/trade'
import type { AppraisalChoice, BuyerFeature, BuyerId, StoneAppraisal } from '../data/trade'
import { CRAFTING_MATERIALS } from '../data/items'
import { CHAPTER_ONE_LETTER_IMAGE } from '../data/chapterOne'
import { APPRAISER_IDS, getAppraiserClue } from '../data/appraiserRelationships'
import { APPRAISER_INTRODUCTIONS } from '../data/appraiserConversations'
import { getStoryUnlocks } from '../data/chapterTwo'
import type { PreferenceDiscovery } from '../data/appraiserRelationships'
import { RUNE_EFFECT_NAMES } from '../lib/runeBoard'
import { getOrnamentFocus, STONE_ORNAMENTS } from '../data/stoneOrnaments'
import { GLOW_POWDERS, LEGACY_GLOW_POINTS } from '../data/glowPowder'
import { SCENE_DESIGN_HEIGHT } from '../lib/screenEditor'
import { playSlideSound } from '../lib/slideSound'
import { formatDialogue } from '../lib/dialogueText'
import useAppStore from '../lib/store'
import StoneAppraisalCard, { EngravingIcon, FramePreferenceIcon } from './StoneAppraisalCard'
import TradeStoneBag, { CHAPTER_ONE_LETTER_ID, StonePriceTag, TradeStoneIcon } from './TradeStoneBag'
import TopBar from './TopBar'
import AppraiserAffinityHearts from './AppraiserAffinityHearts'
import PreferenceDiscoveryToast from './PreferenceDiscoveryToast'
import type { PreferenceNotice } from './PreferenceDiscoveryToast'
import ChapterOneScene from './ChapterOneScene'
import DialogueSound from './DialogueSound'
import type { ChapterOneSceneFrame } from './ChapterOneScene'
import './AppraiserIdleSprite.css'
import './SaleScreen.css'

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`
type Expression = 'idle' | 'focus' | 'interest' | 'accepted' | 'rejected'
type Reaction = { expression: Expression; speech: string; tone: 'neutral' | 'positive' | 'negative' }
const expressionNames: Record<Expression, string> = {
  idle: '기본', focus: '감정 집중', interest: '흥미', accepted: '감정 성공', rejected: '감정 완료',
}
type ChapterAppraiser = 'serena' | 'edwin'
const CHAPTER_CLUE_LINES: Record<ChapterAppraiser, string[]> = {
  serena: [
    '이 밀랍의 문양...오래된 것 같은데도\n손상된 곳이 없네요.',
    '밀랍이 그냥 떼어질 것 같지는 않네요.',
    '잠깐만요! 밀랍 봉인의 문양이\n마법석에 반응하는 것 같아요!',
    '마법석이라면,\n밀랍 봉인을 깔끔하게 떼어내는 데\n도움이 될지도 몰라요.',
    '편지의 밀랍 봉인은\n마법석에 반응하는 듯하다.',
  ],
  edwin: [
    '흥미롭군요.\n처음에는 단순한 문양인줄 알았는데...',
    '문양을 자세히 보니,\n별과 바람의 모양 같은데요?',
    '별과 바람이 들어간 마법석을 제작하여\n로웬에게 전해 주세요.',
    '밀랍 봉인의 문양에는\n별과 바람 모양이 그려져 있다.',
  ],
}
const CHAPTER_CLUE_RECAP: Record<ChapterAppraiser, string> = {
  serena: '밀랍 봉인이 마법석에 반응하는 것 같아요.',
  edwin: '밀랍 봉인의 문양에는 별과 바람 모양이 그려져 있습니다.',
}

export function getInspectedFeature(x: number, y: number, hasEngraving: boolean, ornament?: { x: number; y: number }): Exclude<BuyerFeature, 'material' | 'powder'> | null {
  if (ornament && Math.hypot(x - ornament.x, y - ornament.y) <= .14) return 'ornament'
  const distance = Math.hypot(x - .5, y - .5)
  if (distance <= .24) return hasEngraving ? 'engraving' : null
  return distance <= .6 ? 'frame' : null
}

function resultReaction(record: Extract<StoneAppraisal, { status: 'completed' }>): Reaction {
  return record.outcome === 'matched'
    ? { expression: 'accepted', speech: '찾던 특징이군요! 감정 보너스를 가격표에 더했어요.', tone: 'positive' }
    : { expression: 'rejected', speech: record.outcome === 'timeout'
      ? '시간이 끝났어요. 기본가로 가격표를 붙일게요.'
      : record.buyerId === 'serena' ? '이번에는 제가 찾던 특징이 아니네요. 기본가로 마칠게요.'
        : '아쉽지만 제가 찾던 특징은 아니군요. 기본가로 마치겠습니다.', tone: 'negative' }
}

export function AppraiserSpeech({ speech }: { speech: string }) {
  let offset = 0
  return <>{formatDialogue(speech).split(/(광채 각인|육각형? 틀|별과 바람|마법석|로웬|별(?!빛)|바람(?!의 협곡))/g).map((text, part) => {
    const start = offset
    const keyword = /^(별과 바람|마법석|로웬|별|바람)$/.test(text)
    const characters = Array.from(text, (character, index) => character === '\n'
      ? <br key={index} />
      : <span key={index} className={`sale-speech-character${keyword ? ' is-keyword' : ''}`} style={{ animationDelay: `${(start + index) * 28}ms` }}>{character}</span>)
    offset += Array.from(text).length
    const isFrame = text === '육각 틀' || text === '육각형 틀'
    if (!isFrame && text !== '광채 각인') return <span key={part}>{characters}</span>
    return <strong key={part} className="sale-speech-preference">
      <span className="sale-speech-icon sale-speech-character" style={{ animationDelay: `${start * 28}ms` }}>
        {isFrame ? <FramePreferenceIcon frame={BUYERS.edwin.preferredFrame} />
          : <EngravingIcon effect={BUYERS.serena.preferredEffect} />}
      </span>
      {characters}
    </strong>
  })}</>
}

export default function SaleScreen() {
  const inventory = useAppStore(state => state.inventory)
  const craftedItems = useAppStore(state => state.craftedItems)
  const appraisals = useAppStore(state => state.stoneAppraisals)
  const auction = useAppStore(state => state.auction)
  const buyerId = useAppStore(state => state.buyerId)
  const chapterOne = useAppStore(state => state.chapterOne)
  const chapterTwo = useAppStore(state => state.chapterTwo)
  const chapterTwoCraftedItemId = useAppStore(state => state.chapterTwoCraftedItemId)
  const selectAppraiser = useAppStore(state => state.selectAppraiser)
  const askChapterOneAppraiser = useAppStore(state => state.askChapterOneAppraiser)
  const relationships = useAppStore(state => state.appraiserRelationships)
  const selectedId = useAppStore(state => state.tradeItemId)
  const setSelectedId = useAppStore(state => state.setTradeItemId)
  const setScreen = useAppStore(state => state.setScreen)
  const returnFromTrade = useAppStore(state => state.returnFromTrade)
  const buyerPersisted = useAppStore(state => state.buyerPersisted)
  const gameDay = useAppStore(state => state.gameDay)
  const pendingAppraisal = gameDay.pending?.kind === 'appraisal'
  const [ready, setReady] = useState(false)
  const [marketError, setMarketError] = useState('')
  const [expiryError, setExpiryError] = useState('')
  const [switchError, setSwitchError] = useState('')
  const [chapterError, setChapterError] = useState('')
  const [selectedChapterLetter, setSelectedChapterLetter] = useState(false)
  const [letterZoomOpen, setLetterZoomOpen] = useState(false)
  const [letterLens, setLetterLens] = useState({ x: .9, y: .72 })
  const [chapterScene, setChapterScene] = useState<{ buyer: ChapterAppraiser; page: number } | null>(null)
  const [preferenceNotice, setPreferenceNotice] = useState<PreferenceNotice | null>(null)
  const [reaction, setReaction] = useState<Reaction>({ expression: 'idle', speech: APPRAISER_INTRODUCTIONS[buyerId], tone: 'neutral' })
  const [sceneHeight, setSceneHeight] = useState(SCENE_DESIGN_HEIGHT)
  const [direction, setDirection] = useState(1)
  const reducedMotion = useReducedMotion()
  const screenRef = useRef<HTMLDivElement>(null)
  const targetRef = useRef<HTMLDivElement>(null)
  const letterRef = useRef<HTMLDivElement>(null)
  const letterDrag = useRef<{ pointerId: number; x: number; y: number; lensX: number; lensY: number; moved: boolean } | null>(null)
  const suppressLetterClick = useRef(false)
  const announcedClues = useRef(new Set<ChapterAppraiser>())
  const visited = useRef(false)
  const stones = useMemo(() => getOwnedTradeStones(craftedItems, inventory), [craftedItems, inventory])
  const chapterLetterAvailable = chapterOne.phase === 'clues'
  const reservedId = auction.active?.status === 'pending' ? auction.active.itemId : undefined
  const selected = stones.find(([id]) => id === selectedId && id !== reservedId)
  const chapterTwoSerenaOnly = chapterTwo === 'appraisal'
    || (chapterTwo === 'complete' && chapterTwoCraftedItemId !== null && selectedId === chapterTwoCraftedItemId)
  const displayBuyer = chapterTwoSerenaOnly ? 'serena' : selected ? appraisals[selected[0]]?.buyerId ?? buyerId : buyerId
  const switchLocked = pendingAppraisal || Boolean(selected && appraisals[selected[0]]?.status === 'pending')
  const slideVariants = {
    enter: (step: number) => ({ x: reducedMotion ? '0%' : `${step * 100}%`, opacity: reducedMotion ? 1 : .7 }),
    center: { x: '0%', opacity: 1 },
    exit: (step: number) => ({ x: reducedMotion ? '0%' : `${step * -100}%`, opacity: reducedMotion ? 1 : .7 }),
  }
  const switchBuyer = (step: number) => {
    if (chapterTwoSerenaOnly) return
    const index = APPRAISER_IDS.indexOf(displayBuyer)
    const next = APPRAISER_IDS[(index + step + APPRAISER_IDS.length) % APPRAISER_IDS.length]
    const result = selectAppraiser(next)
    if (!result.ok) {
      setSwitchError(result.reason === 'locked' ? '진행 중인 감정이 있어요.' : '감정사 선택을 저장하지 못했어요. 다시 시도해 주세요.')
      return
    }
    playSlideSound()
    const unappraised = selected && !appraisals[selected[0]] ? selected[1] : undefined
    setDirection(step)
    setSwitchError('')
    if (chapterOne.phase === 'clues' && selectedChapterLetter) {
      setLetterZoomOpen(false)
      const hasAsked = next === 'serena' ? chapterOne.serenaClue : chapterOne.edwinClue
      setReaction({ expression: hasAsked ? 'interest' : 'focus',
        speech: hasAsked ? CHAPTER_CLUE_RECAP[next] : '편지의 밀랍 봉인과 표식을 살펴볼게요.',
        tone: hasAsked ? 'positive' : 'neutral' })
      return
    }
    setReaction({ expression: unappraised ? 'focus' : 'idle',
      speech: unappraised ? getAppraiserClue(next, relationships[next], unappraised) : APPRAISER_INTRODUCTIONS[next], tone: 'neutral' })
  }

  useEffect(() => {
    for (const id of APPRAISER_IDS) {
      const image = new Image()
      image.onerror = () => console.error('감정사 배경을 불러오지 못했습니다.', BUYERS[id].background)
      image.src = asset(BUYERS[id].background)
    }
  }, [])
  useEffect(() => {
    const screen = screenRef.current
    if (!screen) return
    const resize = () => setSceneHeight(screen.clientHeight)
    const observer = new ResizeObserver(resize)
    observer.observe(screen)
    resize()
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (visited.current) return
    visited.current = true
    const firstBuyer = chapterTwoSerenaOnly ? 'serena' : chapterOne.phase === 'clues' && !pendingAppraisal && !selected
      ? !chapterOne.serenaClue ? 'serena' : !chapterOne.edwinClue ? 'edwin' : buyerId
      : buyerId
    const result = buyerPersisted && firstBuyer === buyerId ? { ok: true } : selectAppraiser(firstBuyer)
    if (result.ok) setReady(true)
    else setMarketError('감정사 방문을 저장하지 못했어요. 다시 방문해 주세요.')
  }, [buyerPersisted, buyerId, chapterOne, chapterTwoSerenaOnly, pendingAppraisal, selected, selectAppraiser])
  useEffect(() => {
    if (chapterOne.phase !== 'clues') {
      setSelectedChapterLetter(false)
      setLetterZoomOpen(false)
      setChapterError('')
    }
  }, [chapterOne.phase])
  useEffect(() => {
    if (!selected && !selectedChapterLetter) {
      setReaction({ expression: 'idle', speech: APPRAISER_INTRODUCTIONS[buyerId], tone: 'neutral' })
    }
  }, [selectedId, selectedChapterLetter, buyerId, Boolean(selected), relationships])
  useEffect(() => {
    if (selectedChapterLetter) {
      setReaction({ expression: 'interest', speech: '편지의 밀랍 봉인과 표식을 살펴볼게요.', tone: 'neutral' })
    }
  }, [selectedChapterLetter])
  useEffect(() => {
    if (!chapterScene || chapterScene.page !== CHAPTER_CLUE_LINES[chapterScene.buyer].length - 1
      || announcedClues.current.has(chapterScene.buyer)) return
    announcedClues.current.add(chapterScene.buyer)
    const sound = new Audio(asset('assets/sound/find.mp3'))
    void sound.play().catch((error: unknown) => console.warn('단서 획득 효과음을 재생하지 못했습니다.', error))
  }, [chapterScene])
  const askAboutChapterLetter = () => {
    if (!selectedChapterLetter || !chapterLetterAvailable) return
    if (displayBuyer !== 'serena' && displayBuyer !== 'edwin') return
    const alreadyAsked = displayBuyer === 'serena' ? chapterOne.serenaClue : chapterOne.edwinClue
    if (alreadyAsked || (displayBuyer === 'edwin' && !chapterOne.serenaClue)) return
    setChapterError('')
    setChapterScene({ buyer: displayBuyer, page: 0 })
  }
  const advanceChapterClue = () => {
    if (!chapterScene) return
    const { buyer, page } = chapterScene
    if (page < CHAPTER_CLUE_LINES[buyer].length - 1) {
      setChapterScene({ buyer, page: page + 1 })
      return
    }
    if (!selectedChapterLetter || !chapterLetterAvailable) {
      setChapterError('편지를 감정대에 다시 올려 주세요.')
      return
    }
    const result = askChapterOneAppraiser(buyer)
    if (!result.ok) {
      setChapterError(result.reason === 'storage' ? '편지에 관한 단서를 저장하지 못했어요. 다시 시도해 주세요.'
        : result.reason === 'serenaFirst' ? '세레나의 단서를 먼저 확인해 주세요.' : '지금은 편지를 감정할 수 없어요.')
      return
    }
    setChapterError('')
    if (result.phase !== 'craft' && buyer === 'serena') {
      const next = selectAppraiser('edwin')
      if (next.ok) {
        setDirection(1)
        setReaction({ expression: 'focus', speech: '편지의 밀랍 봉인과 표식을 살펴볼게요.', tone: 'neutral' })
      } else {
        setChapterError('에드윈으로 전환하지 못했어요. 감정사를 직접 바꿔 주세요.')
        setReaction({ expression: 'interest', speech: CHAPTER_CLUE_RECAP.serena, tone: 'positive' })
      }
    } else {
      setReaction(result.phase === 'craft'
        ? { expression: 'idle', speech: APPRAISER_INTRODUCTIONS[buyer], tone: 'neutral' }
        : { expression: 'interest', speech: CHAPTER_CLUE_RECAP[buyer], tone: 'positive' })
    }
    setChapterScene(null)
    setLetterZoomOpen(false)
    if (result.phase === 'craft') setScreen('craft')
  }
  const chapterFrame: ChapterOneSceneFrame | null = chapterScene ? {
      image: chapterScene.buyer === 'serena' && chapterScene.page === 2 ? 'stamp-bright.png' : 'stamp.png',
      alt: '별과 바람이 새겨진 밀랍 봉인',
      speaker: chapterScene.page === CHAPTER_CLUE_LINES[chapterScene.buyer].length - 1 ? '✦ 단서 획득 ✦' : BUYERS[chapterScene.buyer].name,
      speakerId: chapterScene.page === CHAPTER_CLUE_LINES[chapterScene.buyer].length - 1 ? undefined : chapterScene.buyer,
      clue: chapterScene.page === CHAPTER_CLUE_LINES[chapterScene.buyer].length - 1,
      dialogue: CHAPTER_CLUE_LINES[chapterScene.buyer][chapterScene.page],
    } : null
  const finishExpiredAppraisals = () => {
    setExpiryError('')
    const state = useAppStore.getState()
    if (state.gameDay.pending) return
    for (const [id, record] of Object.entries(state.stoneAppraisals)) {
      if (useAppStore.getState().gameDay.pending) break
      if (id === state.tradeItemId || record.status !== 'pending' || record.deadline === null || Date.now() < record.deadline) continue
      const result = state.completeStoneAppraisal(id, null)
      if (!result.ok) setExpiryError(`시간이 끝난 감정의 가격표를 저장하지 못했어요. (${result.reason})`)
    }
  }
  useEffect(() => {
    const deadlines = Object.entries(appraisals).flatMap(([id, record]) =>
      id !== selectedId && record.status === 'pending' && record.deadline !== null ? [record.deadline] : [])
    if (!deadlines.length) return
    const timer = window.setTimeout(finishExpiredAppraisals, Math.max(0, Math.min(...deadlines) - Date.now()))
    return () => window.clearTimeout(timer)
  }, [appraisals, selectedId, gameDay.date, pendingAppraisal])

  return <div ref={screenRef} className="sale-screen" style={{ '--sale-scene-height': `${sceneHeight}px` } as CSSProperties}>
    <AnimatePresence initial={false} custom={direction}>
      <motion.img key={displayBuyer} className="sale-background" src={asset(BUYERS[displayBuyer].background)} alt="" draggable={false}
        data-screen-editor-background custom={direction} variants={slideVariants} initial="enter" animate="center" exit="exit"
        transition={{ duration: reducedMotion ? 0 : .35, ease: 'easeInOut' }} />
    </AnimatePresence>
    <TopBar title="마법석 감정" onBack={returnFromTrade} backDisabled={pendingAppraisal} />
    <main className="sale-layout">
      <section className="sale-meeting" aria-label="감정사">
        <div className="sale-appraiser-carousel">
          {!chapterTwoSerenaOnly && <button type="button" className="sale-appraiser-arrow" aria-label="이전 감정사" data-suppress-tap-sfx="true" disabled={switchLocked} onClick={() => switchBuyer(-1)}>‹</button>}
          <div className="sale-appraiser-viewport">
            <AnimatePresence initial={false} custom={direction}>
              <motion.div key={displayBuyer} className="sale-appraiser-slide" custom={direction} variants={slideVariants}
                initial="enter" animate="center" exit="exit" transition={{ duration: reducedMotion ? 0 : .35, ease: 'easeInOut' }}>
                <div className={`sale-appraiser is-${displayBuyer} is-${reaction.expression}`} role="img"
                  aria-label={`${BUYERS[displayBuyer].name} 표정: ${expressionNames[reaction.expression]}`}>
                  <span className="sale-appraiser-portrait" style={{ backgroundImage: `url("${asset(reaction.expression === 'idle'
                    ? BUYERS[displayBuyer].idlePortrait : BUYERS[displayBuyer].portrait)}")` }} />
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
          {!chapterTwoSerenaOnly && <button type="button" className="sale-appraiser-arrow" aria-label="다음 감정사" data-suppress-tap-sfx="true" disabled={switchLocked} onClick={() => switchBuyer(1)}>›</button>}
        </div>
        <div className={`sale-speech is-${reaction.tone}`} role="status">
          <svg className="sale-speech-tail" viewBox="0 0 24 12" aria-hidden="true"><path d="M1 11 L12 1 L23 11" /></svg>
          <div className="sale-speech-body">
            <strong className="sale-appraiser-name">{BUYERS[displayBuyer].name} · 감정사</strong>
            <AppraiserAffinityHearts affinity={relationships[displayBuyer].affinity} className="mb-1" />
            <span className="sale-speech-accessible">{formatDialogue(reaction.speech)}</span>
            <span key={reaction.speech} aria-hidden="true">
              <DialogueSound text={formatDialogue(reaction.speech)} characterIntervalMs={28} enabled={ready && !chapterScene} />
              <AppraiserSpeech speech={reaction.speech} />
            </span>
          </div>
        </div>
      </section>
      <section className="sale-counter" aria-label="감정대">
        {marketError && <p className="sale-error" role="alert">{marketError}</p>}
        {switchError && <p className="sale-error" role="alert">{switchError}</p>}
        {expiryError && <div className="sale-expiry-error">
          <p className="sale-error" role="alert">{expiryError}</p>
          <div className="sale-actions"><button type="button" onClick={finishExpiredAppraisals}>가격표 저장 다시 시도</button></div>
        </div>}
        <div ref={targetRef} className="trade-stone-target" aria-hidden />
        {selectedChapterLetter && chapterLetterAvailable ? <div ref={letterRef}
          className={`sale-placed-stone sale-placed-letter ${letterZoomOpen ? 'is-inspecting' : ''}`}
          role="group" aria-label="감정대에 올려둔 숲속에서 발견한 편지"
          onKeyDown={event => { if (event.key === 'Escape') setLetterZoomOpen(false) }}>
          <div className="sale-stone-landing">
            <img className="sale-letter-image" src={asset(CHAPTER_ONE_LETTER_IMAGE)} alt="" draggable={false} />
          </div>
          <button type="button" className={`sale-magnifier${letterZoomOpen ? ' is-inspecting' : ''}`}
            aria-label={letterZoomOpen ? '편지 돋보기 이동: 드래그하거나 방향키로 이동, 누르면 닫기' : '편지 확대해서 보기'}
            style={letterZoomOpen ? { left: `${letterLens.x * 100}%`, top: `${letterLens.y * 100}%` } : undefined}
            aria-expanded={letterZoomOpen}
            onClick={() => {
              if (suppressLetterClick.current) { suppressLetterClick.current = false; return }
              setLetterZoomOpen(value => !value)
            }}
            onPointerDown={event => {
              if (!letterZoomOpen || !event.isPrimary || event.button !== 0) return
              event.currentTarget.setPointerCapture(event.pointerId)
              letterDrag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, lensX: letterLens.x, lensY: letterLens.y, moved: false }
            }}
            onPointerMove={event => {
              const drag = letterDrag.current
              const rect = letterRef.current?.getBoundingClientRect()
              if (!drag || drag.pointerId !== event.pointerId || !rect?.width || !rect.height) return
              const dx = event.clientX - drag.x
              const dy = event.clientY - drag.y
              if (Math.hypot(dx, dy) > 3) drag.moved = true
              setLetterLens({ x: Math.max(-.15, Math.min(1.15, drag.lensX + dx / rect.width)),
                y: Math.max(-.15, Math.min(1.15, drag.lensY + dy / rect.height)) })
            }}
            onPointerUp={event => {
              if (letterDrag.current?.pointerId !== event.pointerId) return
              suppressLetterClick.current = letterDrag.current.moved
              letterDrag.current = null
            }}
            onPointerCancel={() => { letterDrag.current = null }}
            onLostPointerCapture={() => { letterDrag.current = null }}
            onKeyDown={event => {
              if (!letterZoomOpen) return
              const directions: Record<string, [number, number]> = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, -.15], ArrowDown: [0, .15] }
              const direction = directions[event.key]
              if (!direction) return
              event.preventDefault()
              setLetterLens(lens => ({ x: Math.max(-.15, Math.min(1.15, lens.x + direction[0])),
                y: Math.max(-.15, Math.min(1.15, lens.y + direction[1])) }))
            }}>
            <img src={asset('assets/particle/magnific-point.png')} alt="" draggable={false} />
          </button>
        </div>
          : selected ? <AppraiseStone key={selected[0]} id={selected[0]} item={selected[1]} ready={ready} onReaction={setReaction}
          onDiscover={discoveries => setPreferenceNotice({ text: `${BUYERS[discoveries[0].buyerId].name}의 취향 발견 · ${discoveries.map(discovery => discovery.label).join(' · ')}` })} />
          : (selectedId === reservedId && reservedId || stones.length > 0) ? <div className="sale-counter-empty">
            <span>{selectedId === reservedId && reservedId ? '경매가 진행 중인 마법석이에요.' : '✦ 마법석을 올려주세요 ✦'}</span>
          </div> : null}
        {selectedChapterLetter && chapterLetterAvailable && letterZoomOpen
          && letterLens.x >= 0 && letterLens.x <= 1 && letterLens.y >= 0 && letterLens.y <= 1 && <button type="button" className="sale-letter-ask"
          disabled={(displayBuyer === 'serena' && chapterOne.serenaClue) || (displayBuyer === 'edwin' && (chapterOne.edwinClue || !chapterOne.serenaClue))}
          onClick={askAboutChapterLetter}>
          {displayBuyer === 'edwin' && !chapterOne.serenaClue ? '세레나의 단서를 먼저 확인해 주세요'
            : (displayBuyer === 'serena' ? chapterOne.serenaClue : chapterOne.edwinClue)
            ? '이 감정사의 단서는 이미 확인했어요'
            : <><span className={`sale-letter-person-portrait appraiser-idle-sprite is-${displayBuyer}`}
              style={{ backgroundImage: `url("${asset(BUYERS[displayBuyer].idlePortrait)}")` }} />
              {BUYERS[displayBuyer].name}에게 편지 표식을 물어본다</>}
        </button>}
        {chapterError && !chapterScene && <p role="alert" className="sale-letter-error">{chapterError}</p>}
        <div className="sale-bottom is-empty">
          <TradeStoneBag items={stones}
            selectedId={selected?.[0] ?? (selectedChapterLetter ? CHAPTER_ONE_LETTER_ID : null)}
            appraisals={appraisals} targetRef={targetRef} reservedId={reservedId} disabled={pendingAppraisal}
            onSelect={id => { setSelectedChapterLetter(false); setLetterZoomOpen(false); setSelectedId(id) }}
            storyLetter={chapterLetterAvailable}
            onSelectStoryLetter={() => {
              setSelectedChapterLetter(true)
              setLetterZoomOpen(false)
              setLetterLens({ x: .9, y: .72 })
              setChapterError('')
              setSelectedId(null)
            }} />
        </div>
      </section>
    </main>
    <PreferenceDiscoveryToast notice={preferenceNotice} />
    {chapterScene && chapterFrame && <ChapterOneScene frame={chapterFrame}
      actionLabel={chapterScene.page === CHAPTER_CLUE_LINES[chapterScene.buyer].length - 1
        ? (chapterScene.buyer === 'serena' ? chapterOne.edwinClue : chapterOne.serenaClue) ? '공방으로 돌아가기' : '확인'
        : '다음'}
      onAdvance={advanceChapterClue}
      onPrevious={chapterScene.page > 0 ? () => setChapterScene({ ...chapterScene, page: chapterScene.page - 1 }) : undefined}
      onClose={() => { setChapterScene(null); setChapterError('') }} error={chapterError} />}
  </div>
}

function AppraiseStone({ id, item, ready, onReaction, onDiscover }: {
  id: string; item: CraftedItemDef; ready: boolean; onReaction: (reaction: Reaction) => void
  onDiscover: (discoveries: PreferenceDiscovery[]) => void
}) {
  const record = useAppStore(state => state.stoneAppraisals[id])
  const currentBuyer = useAppStore(state => state.buyerId)
  const buyer = record?.buyerId ?? currentBuyer
  const relationship = useAppStore(state => state.appraiserRelationships[buyer])
  const startAppraisal = useAppStore(state => state.startStoneAppraisal)
  const startClock = useAppStore(state => state.startStoneAppraisalClock)
  const completeAppraisal = useAppStore(state => state.completeStoneAppraisal)
  const advanceChapterTwo = useAppStore(state => state.advanceChapterTwo)
  const setScreen = useAppStore(state => state.setScreen)
  const pending = useAppStore(state => state.gameDay.pending)
  const returnFromTrade = useAppStore(state => state.returnFromTrade)
  const chapterOne = useAppStore(state => state.chapterOne.phase)
  const chapterTwo = useAppStore(state => state.chapterTwo)
  const chapterTwoCraftedItemId = useAppStore(state => state.chapterTwoCraftedItemId)
  const chapterThree = useAppStore(state => state.chapterThree)
  const chapterThreeCraftedItemId = useAppStore(state => state.chapterThreeCraftedItemId)
  const progressionEnabled = useAppStore(state => state.progressionEnabled)
  const auctionUnlocked = getStoryUnlocks(chapterOne, chapterTwo, progressionEnabled, useAppStore(s => s.gameDay.day), chapterThree).auction
  const confirmDayResult = useAppStore(state => state.confirmDayResult)
  const [now, setNow] = useState(Date.now)
  const [revealed, setRevealed] = useState(record?.status === 'completed')
  const [highlightedFeature, setHighlightedFeature] = useState<BuyerFeature | null>(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState<'clock' | 'timeout' | 'chapterTwo' | 'chapterThree' | AppraisalChoice | null>(null)
  const [lens, setLens] = useState({ x: 1.05, y: .8 })
  const [visibleFeature, setVisibleFeature] = useState<Exclude<BuyerFeature, 'material' | 'powder'> | null>(null)
  const [visiblePowder, setVisiblePowder] = useState(false)
  const stoneRef = useRef<HTMLDivElement>(null)
  const lensDrag = useRef<{ pointerId: number; x: number; y: number; lensX: number; lensY: number } | null>(null)
  const chosen = useRef(false)
  const reducedMotion = useReducedMotion()
  const inspecting = record?.status === 'pending' || (record?.status === 'completed' && !revealed)
  const deadline = record?.status === 'pending' ? record.deadline : null
  const remaining = Math.max(0, (deadline ?? now) - now)
  const frameName = STONE_FRAMES[item.frame ?? 'classic'].name
  const engravingNames = item.runeBoard?.effects.map(effect => RUNE_EFFECT_NAMES[effect]).join(' · ')
  const ornament = item.runeBoard?.ornament ? STONE_ORNAMENTS[item.runeBoard.ornament] : null
  const canChoose = record?.status === 'pending' && deadline !== null && remaining > 0 && !chosen.current
  const showMaterials = visibleFeature !== 'ornament' && Math.hypot(lens.x - .5, lens.y - .5) <= .24
  const hasChoices = Boolean(visibleFeature || showMaterials || visiblePowder)

  useEffect(() => {
    if (!record || record.status === 'pending') onReaction({ expression: 'focus', speech: getAppraiserClue(buyer, relationship, item), tone: 'neutral' })
  }, [buyer, onReaction, record?.status, relationship, item])

  useEffect(() => {
    if (chapterTwo !== 'appraisal' || id !== chapterTwoCraftedItemId || record?.status !== 'completed') return
    const result = advanceChapterTwo('appraisal')
    if (!result.ok) {
      setError('감정은 완료했지만 제 2장 진행을 저장하지 못했어요. 다시 시도해 주세요.')
      setRetry('chapterTwo')
    }
  }, [advanceChapterTwo, chapterTwo, chapterTwoCraftedItemId, id, record?.status])
  const advanceChapterThree = useAppStore(state => state.advanceChapterThree)
  useEffect(() => {
    if (chapterThree !== 'appraisal' || id !== chapterThreeCraftedItemId || record?.status !== 'completed') return
    const result = advanceChapterThree('appraisal')
    if (!result.ok) {
      setError('감정은 완료했지만 제 3장 진행을 저장하지 못했어요. 다시 시도해 주세요.')
      setRetry('chapterThree')
    }
  }, [advanceChapterThree, chapterThree, chapterThreeCraftedItemId, id, record?.status])

  const finish = (feature: AppraisalChoice | null) => {
    if (chosen.current) return
    const result = completeAppraisal(id, feature)
    if (!result.ok) {
      setError(result.reason === 'storage' ? '가격표를 저장하지 못했어요. 저장을 다시 시도해 주세요.'
        : `감정을 완료하지 못했어요. (${result.reason})`)
      setRetry(feature ?? 'timeout')
      return
    }
    chosen.current = true
    if (result.discoveries?.length) onDiscover(result.discoveries)
    setHighlightedFeature(typeof feature === 'object' && feature ? feature.feature : feature)
    setError('')
    setRetry(null)
  }
  useEffect(() => {
    if (deadline === null) return
    let expiredAttempted = false
    const tick = () => {
      const current = Date.now()
      setNow(current)
      if (current >= deadline && !chosen.current && !expiredAttempted) { expiredAttempted = true; finish(null) }
    }
    tick()
    const timer = window.setInterval(tick, 50)
    return () => window.clearInterval(timer)
  }, [deadline, id])

  useEffect(() => {
    if (record?.status !== 'completed') return
    if (revealed || record.outcome !== 'matched') {
      setRevealed(true)
      onReaction(resultReaction(record))
      return
    }
    const reactionTimer = window.setTimeout(() => onReaction(resultReaction(record)), 300)
    const priceTimer = window.setTimeout(() => {
      setRevealed(true)
      const sound = new Audio(asset('assets/sound/shine_0.mp3'))
      sound.volume = 0.8
      void sound.play().catch((error: unknown) => console.warn('감정 효과음을 재생하지 못했습니다.', error))
    }, 550)
    return () => { window.clearTimeout(reactionTimer); window.clearTimeout(priceTimer) }
  }, [record, revealed, onReaction])

  const beginClock = () => {
    const current = useAppStore.getState().stoneAppraisals[id]
    if (current?.status !== 'pending' || current.deadline !== null) return
    const result = startClock(id)
    if (!result.ok) { setError('제한 시간을 저장하지 못했어요. 저장을 다시 시도해 주세요.'); setRetry('clock') }
    else { setError(''); setRetry(null); setNow(Date.now()) }
  }
  const begin = () => {
    const result = startAppraisal(id)
    if (!result.ok) setError(`감정을 시작하지 못했어요. (${result.reason})`)
    else { setError(''); setNow(Date.now()) }
  }
  const moveLens = (x: number, y: number) => {
    const position = { x: Math.max(-.15, Math.min(1.15, x)), y: Math.max(-.15, Math.min(1.15, y)) }
    setLens(position)
    const stoneBounds = stoneRef.current?.getBoundingClientRect()
    const iconBounds = stoneRef.current?.querySelector('.crafted-item-icon')?.getBoundingClientRect()
    const focus = item.runeBoard?.ornament ? getOrnamentFocus(item.runeBoard.ornament, item.frame ?? 'classic', item.ornamentPosition) : undefined
    const ornamentPoint = focus && stoneBounds?.width && iconBounds ? {
      x: (iconBounds.left + iconBounds.width * focus.x - stoneBounds.left) / stoneBounds.width,
      y: (iconBounds.top + iconBounds.height * focus.y - stoneBounds.top) / stoneBounds.height,
    } : undefined
    setVisibleFeature(getInspectedFeature(position.x, position.y, Boolean(engravingNames), ornamentPoint))
    setVisiblePowder(Boolean(item.glowType && stoneBounds?.width && stoneBounds.height && iconBounds
      && (item.glowPoints ?? LEGACY_GLOW_POINTS).some(([x, y]) => Math.hypot(
        position.x - (iconBounds.left + iconBounds.width * x / 1000 - stoneBounds.left) / stoneBounds.width,
        position.y - (iconBounds.top + iconBounds.height * y / 1000 - stoneBounds.top) / stoneBounds.height,
      ) <= .14)))
  }
  const dragLens = (event: PointerEvent<HTMLButtonElement>) => {
    const drag = lensDrag.current
    const rect = stoneRef.current?.getBoundingClientRect()
    if (!drag || drag.pointerId !== event.pointerId || !rect || !canChoose) return
    moveLens(drag.lensX + (event.clientX - drag.x) / rect.width, drag.lensY + (event.clientY - drag.y) / rect.height)
  }
  const releaseLens = (event: PointerEvent<HTMLButtonElement>) => {
    if (lensDrag.current?.pointerId === event.pointerId) lensDrag.current = null
  }

  return <>
    <div ref={stoneRef} className={`sale-placed-stone ${inspecting ? 'is-inspecting' : ''}`}>
      <div className="sale-stone-landing"><TradeStoneIcon item={item} animateGlow className="h-full w-full" /></div>
      {record?.status === 'completed' && record.outcome === 'matched' && highlightedFeature
        && <span className={`sale-feature-glow is-${highlightedFeature}`} aria-hidden />}
      {record?.status === 'completed' && revealed && <StonePriceTag appraisal={record} rarity={item.rarity ?? 'common'} />}
      {record?.status !== 'completed' && <motion.button type="button"
        className={`sale-magnifier ${inspecting ? 'is-inspecting' : ''}`}
        aria-label={inspecting ? '돋보기 이동: 드래그하거나 방향키로 특징 찾기' : '돋보기로 감정 시작'}
        aria-expanded={inspecting} aria-controls={`sale-inspection-${id}`}
        disabled={!ready || (inspecting && !canChoose)} onClick={() => { if (!inspecting) begin() }}
        onPointerDown={event => {
          if (!canChoose || !event.isPrimary || event.button !== 0) return
          event.currentTarget.setPointerCapture(event.pointerId)
          lensDrag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, lensX: lens.x, lensY: lens.y }
        }}
        onPointerMove={dragLens} onPointerUp={releaseLens} onPointerCancel={releaseLens} onLostPointerCapture={releaseLens}
        onKeyDown={event => {
          if (!canChoose) return
          const directions: Record<string, [number, number]> = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, -.15], ArrowDown: [0, .15] }
          const direction = directions[event.key]
          if (!direction) return
          event.preventDefault()
          moveLens(lens.x + direction[0], lens.y + direction[1])
        }}
        initial={{ top: '72%', left: '90%', width: '58%', x: '0%', y: '0%' }}
        animate={inspecting ? { top: `${lens.y * 100}%`, left: `${lens.x * 100}%`, width: '90%', x: '-38%', y: '-38%' }
          : { top: '72%', left: '90%', width: '58%', x: '0%', y: '0%' }}
        transition={{ duration: reducedMotion || deadline !== null ? 0 : TRADE_SETTINGS.appraisalZoomMs / 1000 }}
        onAnimationComplete={beginClock}>
        <img src={asset('assets/particle/magnific-point.png')} alt="" draggable={false} />
      </motion.button>}
      {record?.status === 'pending' && deadline !== null && <div id={`sale-inspection-${id}`} className="sale-inspection" role="group" aria-label="보석 특징 짚기">
        {hasChoices && <div className="sale-feature-choices">
          {(visibleFeature || visiblePowder) && <div className="sale-primary-choices">
          {visibleFeature && <button type="button" className="sale-feature-choice"
            aria-label={visibleFeature === 'frame' ? `${frameName} 틀 보여주기`
              : visibleFeature === 'ornament' ? `${ornament?.name} 장식 보여주기` : `${engravingNames} 각인 보여주기`}
            disabled={!canChoose} data-suppress-tap-sfx="true" onClick={() => finish(visibleFeature)}>
            {visibleFeature === 'frame' ? <><span className="sale-feature-icon"><FramePreferenceIcon frame={item.frame ?? 'classic'} /></span>{frameName} 틀</>
              : visibleFeature === 'ornament' && ornament ? <><span className="sale-feature-icon"><img src={asset(ornament.image)} alt="" /></span>{ornament.name}</>
                : `${engravingNames} 각인`}
          </button>}
          {visiblePowder && item.glowType && <button type="button" className="sale-feature-choice"
            aria-label={`${GLOW_POWDERS[item.glowType].name} 가루 보여주기`} disabled={!canChoose}
            data-suppress-tap-sfx="true" onClick={() => finish('powder')}>
            <span className="sale-powder-icon" style={{ color: GLOW_POWDERS[item.glowType].color }} aria-hidden>✦</span>
            {GLOW_POWDERS[item.glowType].name} 가루
          </button>}
          </div>}
          {showMaterials && <div className="sale-material-choices" aria-label="재료 어필">
            {item.craftedMaterialIds.map(materialId => {
              const material = CRAFTING_MATERIALS.find(entry => entry.id === materialId)
              if (!material) throw new Error(`Unknown crafted material: ${materialId}`)
              return <button key={materialId} type="button" className="sale-feature-choice sale-material-choice"
                aria-label={`${material.name} 재료 보여주기`} disabled={!canChoose} data-suppress-tap-sfx="true"
                onClick={() => finish({ feature: 'material', materialId })}>
                <img src={asset(`assets/item/it/it_${materialId}.png`)} alt="" draggable={false} />{material.name}
              </button>
            })}
          </div>}
        </div>}
      </div>}
    </div>
    <div className={`sale-offer ${canChoose && hasChoices ? 'is-choosing' : ''}`}>
      <StoneAppraisalCard item={item} appraisal={record} revealed={revealed} />
    </div>
    <div className={`sale-appraisal-controls ${record?.status === 'completed' && revealed ? 'is-completed' : ''}`}>
      {record?.status === 'pending' ? <>
        {deadline === null ? <p role="status">확대 감정 준비 중…</p> : <>
          <div className="sale-time-label"><span>돋보기로 특징이나 재료를 찾아 어필하세요</span><b>남은 시간 {(remaining / 1000).toFixed(1)}초</b></div>
          <div className="sale-time-gauge" role="progressbar" aria-label="감정 남은 시간" aria-valuemin={0}
            aria-valuemax={record.durationMs / 1000} aria-valuenow={Math.ceil(remaining / 100) / 10}>
            <span style={{ width: `${Math.min(100, remaining / record.durationMs * 100)}%` }} />
          </div>
        </>}
      </> : record?.status === 'completed' && revealed ? <>
        <p className={`sale-appraisal-result ${record.outcome === 'matched' ? 'is-matched' : ''}`} role="status">
          {record.outcome === 'matched' ? '특징 어필 성공 · 감정 완료' : record.outcome === 'timeout' ? '시간 초과 · 기본가로 완료' : '선호와 다른 특징 · 기본가로 완료'}
        </p>
        <div className="sale-actions"><button type="button" className="trade-auction-button" onClick={() => {
          if (pending?.kind === 'appraisal') {
            if (!confirmDayResult().ok) { setError('다음 날을 저장하지 못했어요. 다시 시도해 주세요.'); return }
            setError('')
          } else if (auctionUnlocked) setScreen('auction')
          else returnFromTrade()
        }}>
          <span>{pending?.kind === 'appraisal' ? '▶ 다음 날' : auctionUnlocked ? '경매장으로' : '돌아가기'}</span>
        </button></div>
      </> : <p role="status">{record ? '감정 결과를 정리하고 있어요…' : '말풍선을 읽고 돋보기를 눌러 감정을 시작하세요.'}</p>}
      {error && <p className="sale-error" role="alert">{error}</p>}
      {retry && <div className="sale-actions"><button type="button" onClick={() => {
        if (retry === 'clock') beginClock()
        else if (retry === 'chapterTwo') {
          const result = advanceChapterTwo('appraisal')
          if (result.ok) { setError(''); setRetry(null) }
          else setError('제 2장 진행을 저장하지 못했어요. 다시 시도해 주세요.')
        }
        else if (retry === 'chapterThree') {
          const result = advanceChapterThree('appraisal')
          if (result.ok) { setError(''); setRetry(null) }
          else setError('제 3장 진행을 저장하지 못했어요. 다시 시도해 주세요.')
        }
        else finish(retry === 'timeout' ? null : retry)
      }}>저장 다시 시도</button></div>}
    </div>
  </>
}
