import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import useAppStore from '../lib/store'
import { STONE_FRAMES } from '../data/itemCrafting'
import { ROWEN, ROWEN_MATERIAL_REWARD, ROWEN_REWARD } from '../data/rowen'
import type { RowenGift } from '../data/rowen'
import { CRAFTING_MATERIALS } from '../data/items'
import { MATERIAL_COLORS } from '../data/materialColors'
import { BUYERS } from '../data/trade'
import { CHAPTER_ONE_FIRST_REQUEST, isChapterOneDeliveryStone } from '../data/chapterOne'
import { formatDialogue } from '../lib/dialogueText'
import { SPIRIT_RARITY_TOKENS } from '../data/rarity'
import CraftedItemIcon from './CraftedItemIcon'
import { FramePreferenceIcon } from './StoneAppraisalCard'
import AppraiserAffinityHearts from './AppraiserAffinityHearts'
import ChapterOneScene from './ChapterOneScene'
import { dialogueKeywords } from './DialogueKeywords'
import DialogueSound from './DialogueSound'
import type { ChapterOneSceneFrame } from './ChapterOneScene'
import './BidderIdleSprite.css'
import './AppraiserIdleSprite.css'
import './RowenVisit.css'

const STONE_DIALOGUES = [
  ['“저도 하나 부탁드려도 될까요?', '밤에는 봉투에 적힌 주소가 잘 안 보여서요.', '‘손바닥 안에서 은은하게 빛나는 돌’이면 좋겠어요.”'],
  ['“먼 마을까지 소포를 전해야 해요.', '어두운 길에서 길잡이가 되어 줄', '‘작고 따뜻한 빛을 내는 돌’을 부탁드려요.”'],
  ['“비가 와도 편지를 지켜야 하거든요.', '가방 속에 오래 간직할 수 있는', '‘든든한 마법석’을 만들어 주시겠어요?”'],
]
const MATERIAL_DIALOGUES = [
  ['“오늘은 작은 도움이 필요해요.', '편지를 묶을 준비물이 모자라서요.', '를 조금 나눠 주시겠어요?”'],
  ['“먼 마을에서 급히 부탁을 받았어요.', '다음 배달길에 꼭 가져가야 하는', '가 필요해요.”'],
  ['“배달을 마치고 선물을 전하려고요.', '길에서 찾으려니 쉽지 않더라고요.', '를 부탁드려도 될까요?”'],
]
const COMPLETED_DIALOGUE = '“고맙습니다! 소중히 전해 드릴게요.”'
const CHAPTER_ONE_WELCOME = [
  '안녕하세요. 여기가 새로 문을 연 마법 공방인가요?',
  '저는 로웬이에요.\n마을 사이를 오가며 편지를 배달하고 있어요.',
  '처음 뵙자마자 부탁드려도 될지 모르겠지만…',
]
const CHAPTER_ONE_INTRO = [
  '안녕하세요! 어제 주신 꽃, 잘 썼어요.',
  '그런데 오는 길에 조금 이상한 걸 발견했어요.',
  '별빛 숲 깊은 곳에\n오래된 우편함이 하나 있거든요?',
]
const CHAPTER_ONE_REQUEST = '편지지를 꾸미려고 하는데 꽃이 모자라서요. 혹시 꽃 한 송이를 나눠 주실 수 있을까요?'
const CHAPTER_ONE_WAITING = [
  '고마워요!\n이 꽃으로 편지지를\n예쁘게 꾸밀 수 있겠어요.',
  '오늘은 밀린 우편을 정리해야 해서요.\n내일 다시 방문하겠습니다!',
]
const CHAPTER_ONE_DELIVERY = [
  '마법석을 만들어 주셨군요.',
  '정말 예뻐요. 마치 작은 별을 손안에 담아 놓은 것 같아요.',
  '그럼 편지 가까이에 가져가 볼게요.',
]
const CHAPTER_ONE_COMPLETE = '편지는 바람의 협곡에서 쓴 것 같아요. 배달길에 아는 분이 계실지 물어볼게요.'
const LETTER_TEXT = '덕분에 오래 기다리던\n소식을 들을 수 있었답니다.\n\n정말 고마워요.\n\n바람의 협곡에서.'
const CHAPTER_ONE_SCENES: Record<'intro' | 'delivery', ChapterOneSceneFrame[]> = {
  intro: [
    { image: 'postbox.png', alt: '숲속에 버려진 오래된 우편함', speaker: '로웬', speakerId: 'rowen',
      dialogue: '오래된 우편함 안에\n편지 한 통이 들어 있었어요.' },
    { image: 'letter-close.png', alt: '숲속 우편함에서 발견한 낡은 편지', speaker: '로웬', speakerId: 'rowen',
      dialogue: '보내는 사람도 받는 사람도\n적혀 있지 않고,\n편지가 밀랍으로 봉인 되어있더라구요...!' },
    { image: 'stamp.png', alt: '별과 바람이 새겨진 편지의 밀랍 봉인', speaker: '로웬', speakerId: 'rowen',
      dialogue: '그런데 밀랍에는 처음 보는 문양이 있었어요.\n그냥 장식인 줄 알았는데,\n무엇을 의미하는 걸까요?' },
    { image: 'stamp.png', alt: '별과 바람이 새겨진 편지의 밀랍 봉인', speaker: '로웬', speakerId: 'rowen',
      dialogue: '혹시...?\u00a0감정사분들이라면\n이 문양이 무엇인지 알지도 몰라요!' },
  ],
  delivery: [
    { image: 'letter-close.png', alt: '밀랍 봉인된 편지', speaker: '로웬', speakerId: 'rowen',
      dialogue: '별빛을 편지에\n가까이 비춰 볼게요.' },
    { image: 'letter-close-bright.png', alt: '밀랍 봉인이 빛나는 편지 봉투', speaker: '로웬', speakerId: 'rowen',
      dialogue: '앗… 밀랍 봉인이\n빛나고 있어요!' },
    { image: 'stamp-bright.png', alt: '별빛에 반응해 빛나는 편지의 밀랍 봉인', speaker: '로웬', speakerId: 'rowen',
      dialogue: '마법석의 빛이 닿으니까\n문양이 움직여요.' },
    { image: 'letter-open.png', alt: '밀랍 봉인이 풀려 펼쳐진 편지', speaker: '로웬', speakerId: 'rowen',
      dialogue: '편지 앞부분은 흐려서\n읽을 수 없네요.\n아래에는 글씨가 남아 있어요.' },
    { image: 'letter-open.png', alt: '펼쳐진 편지', speaker: '편지 내용',
      dialogue: LETTER_TEXT, letterOnPaper: true },
    { image: 'letter-open.png', alt: '펼쳐진 편지', speaker: '로웬', speakerId: 'rowen',
      dialogue: '누군가에게 고마움을\n전하는 답장인가 봐요.', paperText: LETTER_TEXT },
    { image: 'map2.png', alt: '바람의 협곡', speaker: '로웬', speakerId: 'rowen',
      dialogue: '보낸 주소는 없지만,\n바람의 협곡에서 쓴 편지인가 봐요!' },
    { image: 'map2.png', alt: '바람의 협곡', speaker: '로웬', speakerId: 'rowen',
      dialogue: '마침 다음 배달 장소라서...\n혹시 아는 분이 계실지 물어볼게요.\n도움 주셔서 감사해요!' },
    { image: 'map2.png', alt: '바람의 협곡', speaker: '제1장 완료', clue: true,
      dialogue: '오래된 편지\n편지가 바람의 협곡에서\n쓰였다는 단서를 찾았습니다.' },
  ],
}

function RowenDialogueLine({ text, highlightedPrefix = '', leading, onComplete, soundEnabled = true }: {
  text: string; highlightedPrefix?: string; leading?: ReactNode; onComplete?: () => void; soundEnabled?: boolean
}) {
  const [visibleCount, setVisibleCount] = useState(0)
  const formatted = formatDialogue(text)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setVisibleCount(formatted.length)
      onComplete?.()
      return
    }
    let count = 0
    const timer = window.setInterval(() => {
      count += 1
      setVisibleCount(count)
      if (count >= formatted.length) {
        window.clearInterval(timer)
        onComplete?.()
      }
    }, 42)
    return () => window.clearInterval(timer)
  }, [formatted, onComplete])

  return <div className="rowen-dialogue-line">
    <DialogueSound text={formatted} characterIntervalMs={42} enabled={soundEnabled} />
    <span className="sr-only" aria-live="polite">{formatted}</span>
    <div aria-hidden="true">
      {visibleCount > 0 && leading}
      {highlightedPrefix && <strong>{dialogueKeywords(formatted.slice(0, highlightedPrefix.length), visibleCount)}</strong>}
      {dialogueKeywords(formatted.slice(highlightedPrefix.length), Math.max(0, visibleCount - highlightedPrefix.length))}
    </div>
  </div>
}

function ChapterOneRequestDialogue({ materialCount, dialogueComplete, onComplete, soundEnabled }: {
  materialCount: number; dialogueComplete: boolean; onComplete: () => void; soundEnabled: boolean
}) {
  return <>
    <RowenDialogueLine text={CHAPTER_ONE_REQUEST} onComplete={onComplete} soundEnabled={soundEnabled} />
    {dialogueComplete && <div className="rowen-visit-request rowen-chapter-flower-request">
      <span className="rowen-chapter-flower inline-flex items-center gap-2 text-sm font-bold"
        style={{ background: MATERIAL_COLORS[CHAPTER_ONE_FIRST_REQUEST.materialId] }}>
        <img className="h-6 w-6 object-contain" src={`${import.meta.env.BASE_URL}assets/item/it/it_${CHAPTER_ONE_FIRST_REQUEST.materialId}.png`} alt="" />
        <span className="rowen-chapter-flower-label">꽃 -{CHAPTER_ONE_FIRST_REQUEST.amount}송이 (보유 {materialCount}송이)</span>
      </span>
    </div>}
  </>
}

export default function RowenVisit({ open, setOpen, entry, hasArrivedMail, hasUnreadMail, onAutoVisit, onOpenMailbox, onReward, blocked = false }: {
  open: boolean
  setOpen: (open: boolean) => void
  entry: 'menu' | 'event' | 'chapter'
  hasArrivedMail: boolean
  hasUnreadMail: boolean
  onAutoVisit: () => void
  onOpenMailbox: () => void
  onReward: (from: number, source: HTMLElement | null) => void
  blocked?: boolean
}) {
  const reducedMotion = useReducedMotion()
  const rewardRef = useRef<HTMLParagraphElement>(null)
  const rowen = useAppStore(state => state.rowen)
  const affinity = useAppStore(state => state.appraiserRelationships.rowen.affinity)
  const inventory = useAppStore(state => state.inventory)
  const craftedItems = useAppStore(state => state.craftedItems)
  const auction = useAppStore(state => state.auction)
  const tutorialCompleted = useAppStore(state => state.tutorialCompleted)
  const showLevelUpPopup = useAppStore(state => state.showLevelUpPopup)
  const pendingLevelUp = useAppStore(state => state.pendingLevelUp)
  const dayTransition = useAppStore(state => state.dayTransition)
  const ticketRewardPending = useAppStore(state => state.ticketRewardQueue.length > 0)
  const chapterOne = useAppStore(state => state.chapterOne)
  const screen = useAppStore(state => state.screen)
  const setScreen = useAppStore(state => state.setScreen)
  const openTrade = useAppStore(state => state.openTrade)
  const tryVisit = useAppStore(state => state.tryRowenVisit)
  const rowenNoticePending = useAppStore(state => state.rowenNoticePending)
  const acknowledgeVisit = useAppStore(state => state.acknowledgeRowenVisit)
  const markMet = useAppStore(state => state.markRowenMet)
  const completeRequest = useAppStore(state => state.completeRowenRequest)
  const acceptChapterOneLetter = useAppStore(state => state.acceptChapterOneLetter)
  const beginChapterOneRequest = useAppStore(state => state.beginChapterOneRequest)
  const completeChapterOneIntroRequest = useAppStore(state => state.completeChapterOneIntroRequest)
  const completeChapterOneDelivery = useAppStore(state => state.completeChapterOneDelivery)
  const claimGift = useAppStore(state => state.claimRowenGift)
  const attempted = useRef(false)
  const handledNotice = useRef(false)
  const [completed, setCompleted] = useState(false)
  const [completedReward, setCompletedReward] = useState(ROWEN_REWARD)
  const [view, setView] = useState<'menu' | 'dialogue' | 'request' | 'gift' | 'chapter'>('dialogue')
  const [receivedGift, setReceivedGift] = useState<RowenGift | null>(null)
  const [dialoguePage, setDialoguePage] = useState(0)
  const [completedDialogue, setCompletedDialogue] = useState<string | null>(null)
  const [flowerDialogueComplete, setFlowerDialogueComplete] = useState(false)
  const [flowerButtonVisible, setFlowerButtonVisible] = useState(false)
  const [chapterScene, setChapterScene] = useState<{ kind: 'intro' | 'delivery'; page: number } | null>(null)
  const playedSceneSounds = useRef(new Set<number>())
  const [transitionPending, setTransitionPending] = useState(false)
  const transitionTimer = useRef<number | null>(null)
  const [flowerTransfer, setFlowerTransfer] = useState(false)
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const canShowVisit = tutorialCompleted && screen === 'main' && !showLevelUpPopup
    && !pendingLevelUp && dayTransition === null && !ticketRewardPending && !blocked
  const request = rowen.request
  const chapterItem = chapterOne.craftedItemId ? craftedItems[chapterOne.craftedItemId] : undefined
  const previousRequest = useRef(request)
  const requestIntroViewed = useRef(Boolean(request && !rowenNoticePending))

  useEffect(() => {
    if (previousRequest.current === request) return
    previousRequest.current = request
    if (request) {
      setDialoguePage(0)
      requestIntroViewed.current = false
    }
  }, [request])

  useEffect(() => {
    if (!open) return
    setCompleted(false)
    setCompletedReward(ROWEN_REWARD)
    if (entry === 'chapter') setDialoguePage(0)
    setView(entry === 'chapter' ? 'chapter' : entry === 'menu' ? 'menu' : rowen.gift ? 'gift' : requestIntroViewed.current ? 'request' : 'dialogue')
    setReceivedGift(null)
    setSelectedItemId(null)
    setChapterScene(null)
    setFlowerTransfer(false)
    setError('')
  }, [open, entry])

  useEffect(() => {
    if (!open) {
      setCompletedDialogue(null)
      setTransitionPending(false)
      if (transitionTimer.current !== null) {
        window.clearTimeout(transitionTimer.current)
        transitionTimer.current = null
      }
    }
  }, [open])

  useEffect(() => {
    if (!chapterScene) {
      playedSceneSounds.current.clear()
      return
    }
    if (chapterScene.kind !== 'delivery' || playedSceneSounds.current.has(chapterScene.page)) return
    const soundFile = chapterScene.page === 1 ? 'shine_0.mp3'
      : chapterScene.page === CHAPTER_ONE_SCENES.delivery.length - 1 ? 'find.mp3' : null
    if (!soundFile) return
    playedSceneSounds.current.add(chapterScene.page)
    const sound = new Audio(`${import.meta.env.BASE_URL}assets/sound/${soundFile}`)
    void sound.play().catch((error: unknown) => console.warn('이야기 효과음을 재생하지 못했습니다.', error))
  }, [chapterScene])

  useEffect(() => () => {
    if (transitionTimer.current !== null) window.clearTimeout(transitionTimer.current)
  }, [])

  useEffect(() => {
    if (!open || view !== 'chapter' || chapterOne.phase !== 'request') {
      setFlowerDialogueComplete(false)
      setFlowerButtonVisible(false)
    }
  }, [open, view, chapterOne.phase])

  useEffect(() => {
    if (!open || view !== 'chapter' || chapterOne.phase !== 'request' || !flowerDialogueComplete) return
    if (reducedMotion) {
      setFlowerButtonVisible(true)
      return
    }
    const timer = window.setTimeout(() => setFlowerButtonVisible(true), 500)
    return () => window.clearTimeout(timer)
  }, [open, view, chapterOne.phase, flowerDialogueComplete, reducedMotion])

  useEffect(() => {
    if (open && !markMet().ok) setError('로웬과의 만남을 저장하지 못했어요. 다음에 다시 시도해 주세요.')
  }, [open, markMet])

  useEffect(() => {
    if (attempted.current || !canShowVisit) return
    attempted.current = true
    const result = tryVisit()
    if (!result.ok) setError('로웬의 방문을 저장하지 못했어요. 다음에 다시 시도해 주세요.')
  }, [canShowVisit, tryVisit])

  useEffect(() => {
    if (!rowenNoticePending) {
      handledNotice.current = false
      return
    }
    if (handledNotice.current || !canShowVisit) return
    if (!acknowledgeVisit().ok) {
      setError('로웬의 방문을 저장하지 못했어요. 다음에 다시 시도해 주세요.')
      return
    }
    handledNotice.current = true
    onAutoVisit()
  }, [rowenNoticePending, canShowVisit, acknowledgeVisit, onAutoVisit])

  const materialRequest = request && 'materialId' in request ? request : null
  const stoneRequest = request && 'frame' in request ? request : null
  const matchingItems = stoneRequest ? Object.values(craftedItems).filter(item =>
    (inventory[item.id] ?? 0) > 0 && (item.frame ?? 'classic') === stoneRequest.frame
    && !(auction.active?.status === 'pending' && auction.active.itemId === item.id)) : []
  const materialName = materialRequest ? CRAFTING_MATERIALS.find(item => item.id === materialRequest.materialId)?.name ?? materialRequest.materialId : ''
  const materialCount = materialRequest ? inventory[materialRequest.materialId] ?? 0 : 0
  const variant = request ? Math.max(0, (rowen.visits[request.regionId] ?? 1) - 1) % STONE_DIALOGUES.length : 0
  const highlight = materialRequest ? `‘${materialName} ${materialRequest.amount}개’` : ''
  const dialogue = materialRequest
    ? [MATERIAL_DIALOGUES[variant][0], MATERIAL_DIALOGUES[variant][1], `${highlight}${MATERIAL_DIALOGUES[variant][2]}`]
    : STONE_DIALOGUES[variant]
  const reward = materialRequest ? ROWEN_MATERIAL_REWARD : ROWEN_REWARD
  const gift = receivedGift ?? rowen.gift
  const giftName = gift?.kind === 'auctionTicket' ? '경매권 1장'
    : gift ? `${CRAFTING_MATERIALS.find(item => item.id === gift.materialId)?.name ?? gift.materialId} ${gift.amount}개` : ''
  const chapterLines = chapterOne.phase === 'welcome' ? CHAPTER_ONE_WELCOME
    : chapterOne.phase === 'intro' ? CHAPTER_ONE_INTRO
      : chapterOne.phase === 'waiting' ? CHAPTER_ONE_WAITING
        : chapterOne.phase === 'delivery' ? CHAPTER_ONE_DELIVERY
          : [chapterOne.phase === 'request' ? CHAPTER_ONE_REQUEST
            : chapterOne.phase === 'complete' ? CHAPTER_ONE_COMPLETE : '감정사분들이 이 문양을 알아봐 주시면 좋겠어요.']
  const dialogueKey = view === 'chapter' ? `chapter-${chapterOne.phase}-${dialoguePage}` : `dialogue-${dialoguePage}`
  const finishDialogue = useCallback(() => setCompletedDialogue(dialogueKey), [dialogueKey])
  const finishFlowerDialogue = useCallback(() => setFlowerDialogueComplete(true), [])
  const advanceDialogue = () => {
    if (completedDialogue !== dialogueKey) return
    if (view === 'chapter') {
      if (dialoguePage < chapterLines.length - 1) setDialoguePage(dialoguePage + 1)
      else if (chapterOne.phase === 'intro') {
        setError('')
        setChapterScene({ kind: 'intro', page: 0 })
      }
      return
    }
    if (dialoguePage < 2) {
      setDialoguePage(page => Math.min(2, page + 1))
      return
    }
    requestIntroViewed.current = true
    setView('request')
  }

  const actOnChapterOne = () => {
    if (chapterOne.phase === 'welcome') {
      const result = beginChapterOneRequest()
      if (!result.ok) setError(result.reason === 'storage' ? '부탁을 저장하지 못했어요. 다시 시도해 주세요.' : '지금은 부탁을 들을 수 없어요.')
      else { setDialoguePage(0); setError('') }
      return
    }
    if (chapterOne.phase === 'request') {
      const previousCoins = useAppStore.getState().coins
      const result = completeChapterOneIntroRequest()
      if (!result.ok) {
        setError(result.reason === 'storage' ? '재료 전달을 저장하지 못했어요. 다시 시도해 주세요.'
          : result.reason === 'insufficientMaterial' ? '괜찮아요. 급한 편지는 아니니까 천천히 구해 주세요.' : '지금은 재료를 전달할 수 없어요.')
        return
      }
      onReward(previousCoins, rewardRef.current)
      setFlowerTransfer(true)
      setDialoguePage(0)
      setError('')
      return
    }
    if (chapterOne.phase === 'waiting') {
      setOpen(false)
      return
    }
    if (chapterOne.phase === 'delivery') {
      if (!chapterOne.craftedItemId || !chapterItem || !isChapterOneDeliveryStone(chapterItem)
        || (inventory[chapterOne.craftedItemId] ?? 0) < 1
        || (auction.active?.status === 'pending' && auction.active.itemId === chapterOne.craftedItemId)) {
        setError('전달할 마법석이 없거나 경매가 진행 중이에요.')
        return
      }
      setError('')
      setChapterScene({ kind: 'delivery', page: 0 })
      return
    }
    if (chapterOne.phase === 'complete') {
      setOpen(false)
      setScreen('expedition')
    }
  }

  const advanceChapterScene = () => {
    if (!chapterScene) return
    const frames = CHAPTER_ONE_SCENES[chapterScene.kind]
    if (chapterScene.page < frames.length - 1) {
      if (chapterScene.kind === 'delivery' && chapterScene.page === frames.length - 2 && chapterOne.phase !== 'complete') {
        const result = completeChapterOneDelivery()
        if (!result.ok) {
          setError(result.reason === 'storage' ? '마법석 전달을 저장하지 못했어요. 다시 시도해 주세요.' : '전달할 마법석이 없어요.')
          return
        }
        setError('')
      }
      setChapterScene({ ...chapterScene, page: chapterScene.page + 1 })
      return
    }
    if (chapterScene.kind === 'intro') {
      if (transitionTimer.current !== null) return
      const result = acceptChapterOneLetter()
      if (!result.ok) {
        setError(result.reason === 'storage' ? '편지 확인을 저장하지 못했어요. 다시 시도해 주세요.' : '지금은 편지를 확인할 수 없어요.')
        return
      }
      setError('')
      setTransitionPending(true)
      transitionTimer.current = window.setTimeout(() => {
        transitionTimer.current = null
        setTransitionPending(false)
        setChapterScene(null)
        setOpen(false)
        openTrade('sale', 'main')
      }, 2000)
      return
    }
    setError('')
    setChapterScene(null)
    setOpen(false)
    setScreen('expedition')
  }

  const receiveGift = () => {
    if (!rowen.gift) return
    const pendingGift = rowen.gift
    const result = claimGift()
    if (!result.ok) {
      setError(result.reason === 'storage' ? '선물을 저장하지 못했어요. 다시 시도해 주세요.' : '받을 선물이 없어요.')
      return
    }
    setReceivedGift(pendingGift)
    setError('')
  }

  const deliver = (id: string) => {
    const previousCoins = useAppStore.getState().coins
    const result = completeRequest(id)
    if (!result.ok) {
      setError(result.reason === 'storage' ? '의뢰 완료를 저장하지 못했어요. 다시 시도해 주세요.' : '전달할 수 없는 물건이에요.')
      return
    }
    onReward(previousCoins, rewardRef.current)
    setError('')
    setCompletedReward(reward)
    setCompleted(true)
  }

  const showNextArrow = open && !chapterScene && completedDialogue === dialogueKey && (
    (!completed && view === 'dialogue') ||
    (view === 'chapter' && (dialoguePage < chapterLines.length - 1 || ['intro', 'welcome', 'waiting'].includes(chapterOne.phase)))
  )
  const showFlowerButton = open && !chapterScene && view === 'chapter' && chapterOne.phase === 'request' && flowerButtonVisible
  const showDeliveryButton = open && !chapterScene && view === 'chapter' && chapterOne.phase === 'delivery'
    && dialoguePage >= chapterLines.length - 1
  const advanceFromArrow = () => {
    if (view === 'chapter' && dialoguePage >= chapterLines.length - 1 && ['welcome', 'waiting'].includes(chapterOne.phase)) actOnChapterOne()
    else advanceDialogue()
  }

  return <>
    {error && !open && <div role="alert" className="absolute bottom-4 left-4 right-4 z-[25] rounded-lg bg-[#291b25] p-3 text-sm text-[#ffb5a8]">{error}</div>}
    {open && view !== 'menu' && view !== 'chapter' && !request && !completed && !gift && <div className="absolute inset-0 z-[70] flex items-center justify-center bg-black/70 px-6" role="dialog" aria-modal="true" aria-labelledby="request-empty-title">
      <div className="w-full max-w-[320px] rounded-2xl border border-[#d6b77a88] bg-[#23182a] p-5 text-center text-[#ffe4b6]">
        <h2 id="request-empty-title" className="text-lg font-semibold">의뢰 우편</h2>
        <p className="mt-3 text-sm">아직 도착한 의뢰가 없어요.</p>
        <button type="button" onClick={() => setOpen(false)} className="mt-4 rounded-lg border border-[#d6b77a88] px-4 py-2 text-sm">확인</button>
      </div>
    </div>}
    <AnimatePresence>
    {open && (view === 'menu' || view === 'chapter' || request || completed || gift) && <motion.div key="rowen-visit" className={`rowen-visit-overlay${view === 'chapter' && chapterOne.phase === 'intro' ? ' is-chapter-intro' : ''}`} role="dialog" aria-modal="true" aria-labelledby="rowen-visit-title" aria-owns={showNextArrow ? 'rowen-dialogue-next' : showFlowerButton ? 'rowen-flower-deliver' : showDeliveryButton ? 'rowen-stone-deliver' : undefined}
      onClick={event => {
        if (showNextArrow && event.target instanceof Element && !event.target.closest('button')) advanceFromArrow()
      }}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reducedMotion ? 0 : .3 }}>
      <motion.header className="rowen-visit-header"
        initial={{ opacity: 0, scale: reducedMotion ? 1 : .9 }} animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: reducedMotion ? 1 : .9 }} transition={{ duration: reducedMotion ? 0 : .3 }}>
        <h2 id="rowen-visit-title">{view === 'menu' ? '로웬의 우편' : view === 'gift' ? '로웬의 선물'
          : view === 'chapter' && !['welcome', 'request', 'waiting'].includes(chapterOne.phase) ? '제1장 · 오래된 편지' : '로웬의 부탁'}</h2>
        {view === 'gift' && gift && <p className="rowen-visit-reward">
          <img src={`${import.meta.env.BASE_URL}${gift.kind === 'auctionTicket' ? 'assets/particle/ticket.png' : `assets/item/it/it_${gift.materialId}.png`}`} alt="" draggable={false} />
          <span>{giftName}{receivedGift && ' 획득'}</span>
        </p>}
        {view === 'chapter' && chapterOne.phase === 'request' && <p ref={rewardRef} className="rowen-visit-reward is-request">
          <span>보상</span>
          <img src={`${import.meta.env.BASE_URL}assets/particle/money.png`} alt="골드" draggable={false} />
          <span>{ROWEN_MATERIAL_REWARD}</span>
        </p>}
        {view !== 'menu' && view !== 'gift' && view !== 'chapter' && <p ref={rewardRef} className="rowen-visit-reward is-request">
          {!completed && <span>보상</span>}
          <img src={`${import.meta.env.BASE_URL}assets/particle/money.png`} alt="골드" draggable={false} />
          <span>{completed ? completedReward : reward}{completed && ' 획득'}</span>
          {completed && <AppraiserAffinityHearts affinity={affinity} showPercent={false} className="rowen-visit-affinity" />}
        </p>}
      </motion.header>
      <motion.section className="rowen-visit-stage"
        initial={{ opacity: 0, scale: reducedMotion ? 1 : .85, y: reducedMotion ? 0 : 20 }} animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: reducedMotion ? 1 : .85 }} transition={{ duration: reducedMotion ? 0 : .3 }}>
        {!completed && <button type="button" className={`rowen-visit-close${view === 'menu' ? ' is-menu' : ''}`} aria-label="닫기" onClick={event => { event.stopPropagation(); setOpen(false); setError('') }}>×</button>}
        <span role="img" aria-label="로웬" className="rowen-visit-portrait">
          <span className="bidder-idle-sprite h-full w-full" style={{ backgroundImage: `url("${import.meta.env.BASE_URL}${ROWEN.portrait}")` }} />
        </span>
        {flowerTransfer && <img className="rowen-flower-transfer" src={`${import.meta.env.BASE_URL}assets/item/it/it_flower.png`} alt="" aria-hidden="true" />}
        <img src={`${import.meta.env.BASE_URL}assets/background/event_back.png`} alt="" className="rowen-visit-background" draggable={false} />
        <strong className="rowen-visit-name">{ROWEN.name}<span className="rowen-visit-occupation"> · {ROWEN.occupation}</span></strong>
        {view === 'menu' && <div className="rowen-visit-menu">
          {chapterOne.phase !== 'notStarted' && chapterOne.phase !== 'complete' && <button type="button" className="rowen-visit-story" onClick={() => { setView('chapter'); setDialoguePage(0) }}>
            제1장 이어하기
          </button>}
          <button type="button" onClick={() => setView(requestIntroViewed.current ? 'request' : 'dialogue')} disabled={!request}>
            {request && <span className="rowen-visit-menu-badge" role="img" aria-label="새 부탁">!</span>}
            로웬의 부탁{!request && <small>진행 중인 부탁 없음</small>}
          </button>
          {rowen.gift && <button type="button" onClick={() => setView('gift')}>
            <span className="rowen-visit-menu-badge" role="img" aria-label="새 선물">!</span>
            로웬의 선물
          </button>}
          <button type="button" onClick={onOpenMailbox}>
            {hasUnreadMail && <span className="rowen-visit-menu-badge" role="img" aria-label="새 답장">!</span>}
            우편함 확인{!hasArrivedMail && <small>답장 온 편지 없음</small>}
          </button>
        </div>}
        <div className="rowen-visit-dialogue">
          {view === 'menu' ? <RowenDialogueLine key="menu" soundEnabled={open && !chapterScene} text={'안녕하세요!\n무엇을 도와드릴까요?'} />
            : view === 'gift' ? <><RowenDialogueLine key={receivedGift ? 'received-gift' : 'gift'}
              soundEnabled={open && !chapterScene}
              text={receivedGift ? '“마음에 들었으면 좋겠어요. 다음에 또 만나요!”'
                : gift?.kind === 'material' && gift.amount === 1
                  ? `“지나가는 길에 ${giftName}을 발견했어요. 공방에서 써 주세요!”`
                  : `“늘 도와주셔서 고마워요. ${giftName}, 선물로 준비했어요.”`} />
              {error && <p role="alert" className="mt-1 text-xs text-[#8b221d]">{error}</p>}</>
            : completed ? <RowenDialogueLine key="completed" text={COMPLETED_DIALOGUE} soundEnabled={open && !chapterScene} />
            : view === 'chapter' && chapterOne.phase === 'request' ? <ChapterOneRequestDialogue
              materialCount={inventory[CHAPTER_ONE_FIRST_REQUEST.materialId] ?? 0}
              dialogueComplete={flowerDialogueComplete} onComplete={finishFlowerDialogue} soundEnabled={open && !chapterScene} />
            : view === 'chapter' ? <>
              <RowenDialogueLine key={`chapter-${chapterOne.phase}-${dialoguePage}`} onComplete={finishDialogue} soundEnabled={open && !chapterScene}
                text={chapterLines[Math.min(dialoguePage, chapterLines.length - 1)]}
                leading={chapterOne.phase === 'delivery' && dialoguePage === 0 && chapterItem
                  ? <div className="rowen-dialogue-stone"><CraftedItemIcon materialIds={chapterItem.craftedMaterialIds}
                    modifierMaterialId={chapterItem.modifierMaterialId} liquidSnapshot={chapterItem.liquidSnapshot}
                    frame={chapterItem.frame} runeBoard={chapterItem.runeBoard} ornamentPosition={chapterItem.ornamentPosition}
                    glowType={chapterItem.glowType} glowPoints={chapterItem.glowPoints} className="h-full w-full" /></div>
                  : undefined} />
            </>
            : view === 'request' && request ? <div className="rowen-visit-request">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] font-bold">
                {stoneRequest ? <span className="inline-flex items-center gap-1">
                  <span className="h-5 w-5 shrink-0"><FramePreferenceIcon frame={stoneRequest.frame} /></span>
                  {STONE_FRAMES[stoneRequest.frame].name} 마법석 1개
                </span> : materialRequest && <span className="inline-flex items-center gap-1">
                  <img className="h-5 w-5 shrink-0 object-contain" src={`${import.meta.env.BASE_URL}assets/item/it/it_${materialRequest.materialId}.png`} alt="" />
                  {materialName} {materialRequest.amount}개
                </span>}
              </div>
              <div className="rowen-visit-items">
                {materialRequest ? <p className="text-sm">보유 {materialCount}개{materialCount < materialRequest.amount && ' · 재료가 부족해요.'}</p>
                  : matchingItems.length ? matchingItems.map(item => <button key={item.id} type="button" onClick={() => setSelectedItemId(item.id)}
                  aria-pressed={selectedItemId === item.id}
                  className={`flex w-full items-center gap-2 rounded-lg border px-2 py-1 text-left text-sm ${selectedItemId === item.id ? 'border-[#744522] bg-[#f7deb0]' : 'border-[#956b4a] bg-[#f2d3a8]'}`}>
                  <CraftedItemIcon materialIds={item.craftedMaterialIds} modifierMaterialId={item.modifierMaterialId} liquidSnapshot={item.liquidSnapshot}
                    frame={item.frame} runeBoard={item.runeBoard} ornamentPosition={item.ornamentPosition} glowType={item.glowType}
                    glowPoints={item.glowPoints} className="h-8 w-8 shrink-0" />
                  <span>{item.name}<span className="block text-xs text-[#79543d]">{SPIRIT_RARITY_TOKENS[item.rarity ?? 'common'].ko}</span></span>
                </button>) : <p className="text-sm">가방에 맞는 마법석이 없어요. 제작한 뒤 다시 찾아주세요.</p>}
              </div>
              {error && <p role="alert" className="mt-1 text-xs text-[#8b221d]">{error}</p>}
            </div>
              : <RowenDialogueLine key={dialoguePage} text={dialogue[dialoguePage]} onComplete={finishDialogue} soundEnabled={open && !chapterScene}
                highlightedPrefix={dialoguePage === 2 ? (materialRequest ? highlight : dialogue[2].slice(0, dialogue[2].indexOf('’') + 1)) : ''} />}
          {error && view === 'chapter' && <p role="alert" className="mt-1 text-xs text-[#8b221d]">{error}</p>}
        </div>
        <div className="rowen-visit-actions">
          {view === 'chapter' && chapterOne.phase === 'complete' && dialoguePage >= chapterLines.length - 1 ? <button type="button" onClick={event => { event.stopPropagation(); actOnChapterOne() }}>
            바람의 협곡 확인
          </button>
            : view === 'chapter' ? null
            : view === 'gift' ? <button type="button" onClick={receivedGift ? () => setOpen(false) : receiveGift}>{receivedGift ? '확인' : '선물 받기'}</button>
            : completed
            ? <button type="button" onClick={() => setOpen(false)}>확인</button>
            : view === 'request' && materialRequest ? <button type="button" disabled={materialCount < materialRequest.amount}
              onClick={() => deliver(materialRequest.materialId)}>재료 {materialRequest.amount}개 전달</button>
              : view === 'request' && selectedItemId && <button type="button" onClick={() => deliver(selectedItemId)}>선택한 마법석 전달</button>}
        </div>
      </motion.section>
    </motion.div>}
    </AnimatePresence>
    {showNextArrow && createPortal(<button type="button" id="rowen-dialogue-next" className="rowen-visit-next rowen-visit-next-arrow"
      aria-label={view === 'chapter' && chapterOne.phase === 'waiting' && dialoguePage >= chapterLines.length - 1 ? '확인' : '다음 대사'}
      onClick={event => {
        event.stopPropagation()
        advanceFromArrow()
      }}><span aria-hidden="true">&gt;</span></button>, document.body)}
    {showFlowerButton && createPortal(<button type="button" id="rowen-flower-deliver"
      className="rowen-visit-next rowen-visit-next-text rowen-visit-next-arrow"
      onClick={event => { event.stopPropagation(); actOnChapterOne() }}>꽃 건네기</button>, document.body)}
    {showDeliveryButton && createPortal(<button type="button" id="rowen-stone-deliver"
      className="rowen-visit-next rowen-visit-next-text rowen-visit-next-arrow"
      onClick={event => { event.stopPropagation(); actOnChapterOne() }}>마법석을 전달한다</button>, document.body)}
    {open && chapterScene && <ChapterOneScene frame={CHAPTER_ONE_SCENES[chapterScene.kind][chapterScene.page]}
      actionLabel={chapterScene.page < CHAPTER_ONE_SCENES[chapterScene.kind].length - 1 ? '다음'
        : chapterScene.kind === 'intro' ? '감정사에게 가기' : '바람의 협곡 확인'}
      onPrevious={chapterScene.page > 0 ? () => setChapterScene({ ...chapterScene, page: chapterScene.page - 1 }) : undefined}
      advanceDisabled={transitionPending}
      onAdvance={advanceChapterScene} onClose={() => {
        if (transitionTimer.current !== null) {
          window.clearTimeout(transitionTimer.current)
          transitionTimer.current = null
        }
        setTransitionPending(false)
        setChapterScene(null)
        setError('')
      }} error={error} />}
  </>
}
