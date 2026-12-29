import { create } from 'zustand'
import { DUNGEONS, isDungeonUnlocked } from '../data/dungeons'
import { ITEMS, TRACE_ITEM_BY_STAGE } from '../data/items'
import { CRAFTING_MATERIALS } from '../data/items'
import { createCraftedItem, isStoneFrame, isValidCraftRatios, isValidLiquidSnapshot, RUNE_REROLL_UNLOCK_COST } from '../data/itemCrafting'
import { createCrystalSeed, isCrystalSeed } from '../data/crystal'
import { auctionGaugeMaximum, createAuctionState, createCompletedAppraisal, getAuctionParticipants, getOwnedTradeStones, getUpcomingAuctionBid, hasPendingGuaranteedBidders, isDramaticAuctionBid, rollAuctionFinalCall, TRADE_SETTINGS, upgradeAuctionState } from '../data/trade'
import type { AppraisalChoice, AuctionBid, AuctionFinalCallChoiceId, AuctionState, BuyerId, PersonId, StoneAppraisal } from '../data/trade'
import { getRuneConnectionScore } from './runeConnectionScore'
import { getMagicStoneHintMask, getMagicStoneRarity, isMagicStoneTarget, MAGIC_STONE_TARGETS } from '../data/magicStoneBalance'
import type { CraftedItemDef, StoneFrame } from '../data/itemCrafting'
import type { CraftRatios } from '../data/itemCrafting'
import { INITIAL_MANA, LEGACY_ENERGY_STORAGE_KEY, MANA_REGEN_MS, MANA_STORAGE_KEY, MAX_MANA, MANA_PER_EXPLORE } from '../data/constants'
import { EXP_TO_NEXT } from '../data/levels'
import { getLevelUpRewardsForLevel, TUTORIAL_COMPLETION_GOLD_REWARD } from '../data/economy'
import { getLevelTitle } from '../data/levelTitles'
import { REGIONS } from '../data/regions'
import { EXPEDITION_SKIP_TRACE_COST } from '../data/progression'
import { CHAPTER_ONE_FIRST_REQUEST, createChapterOneState, isChapterOneDeliveryStone, isChapterOneStone, parseChapterOneState } from '../data/chapterOne'
import type { ChapterOneState } from '../data/chapterOne'
import { getStoryUnlocks, parseChapterTwoPhase } from '../data/chapterTwo'
import type { ChapterTwoPhase } from '../data/chapterTwo'
import { parseChapterThreePhase } from '../data/chapterThree'
import type { ChapterThreePhase } from '../data/chapterThree'
import { parseChapterFourPhase } from '../data/chapterFour'
import type { ChapterFourPhase } from '../data/chapterFour'
import { SPIRITS } from '../data/spirits'
import { clearSpiritSummonHistory } from './spiritSummonHistory'
import { PROFILE_NICKNAME_STORAGE_KEY } from './profile'
import { evaluateCraftBoard, getSecondPriorityMaterialId, parseCraftRuneBoard, RUNE_PUZZLE_SETTINGS } from './runeBoard'
import type { RuneBoard, RunePoint } from './runeBoard'
import { parseCraftDraft } from './craftDraft'
import type { CraftDraft } from './craftDraft'
import { parseBagLayout } from './stoneBagPhysics'
import type { BagLayout } from './stoneBagPhysics'
import { isOrnamentPosition } from '../data/stoneOrnaments'
import type { OrnamentPosition } from '../data/stoneOrnaments'
import { getGlowPowderPointLimit, isGlowType, LEGACY_GLOW_POINTS, parseGlowPaint } from '../data/glowPowder'
import type { GlowPaint } from '../data/glowPowder'
import { APPRAISER_RELATIONSHIP_SETTINGS, createAppraiserRelationships, discoverAppraiserPreference, discoverBidderPreferences, getAppraiserHeartCount, getRelationshipStage, hasUnreadPreferences, parseAppraiserRelationships } from '../data/appraiserRelationships'
import type { AppraiserRelationships, PreferenceDiscovery } from '../data/appraiserRelationships'
import { APPRAISER_CONVERSATION_COST, APPRAISER_CONVERSATION_DAILY_LIMIT, getPersonConversationLines, emptyAppraiserConversations, parseAppraiserConversations } from '../data/appraiserConversations'
import type { AppraiserConversations } from '../data/appraiserConversations'
import { isBidderId } from '../data/bidderProfiles'
import { parseRowenState, ROWEN_GIFT_CHANCE, ROWEN_MATERIAL_COUNT, ROWEN_MATERIAL_REWARD, ROWEN_REQUEST_AFFINITY, ROWEN_REWARD, ROWEN_VISIT_CHANCE } from '../data/rowen'
import type { RowenState } from '../data/rowen'
import { addCalendarDays, createLetterReply, isDay, localDay, MAIL_AFFINITY, MAIL_MAX_LENGTH, MAIL_POSTAGE, mailSendBlock, parseLetterMaterialRequest, parseMailbox, rollLetterMaterialRequest, rollPersonGift } from '../data/mail'
import type { Mailbox } from '../data/mail'
import { PERSON_IDS } from '../data/appraiserRelationships'
import { getBarterProposal, getBarterSelectionValue, parseBarterState, pickBarterOffer } from '../data/barter'
import type { BarterState } from '../data/barter'
import { initialGameDay, isExplorationResult, nextGameDay, parseGameDay } from '../data/gameDay'
import type { ExplorationResult, GameDay, PendingDayResult } from '../data/gameDay'
import { CONSTELLATION_SIZE, createConstellationBoard, isConstellationPath } from '../data/constellation'
import type { ConstellationEventSnapshot } from '../data/constellation'
import { getRarityByItemId } from '../data/rarity'

type Screen = 'loading' | 'main' | 'expedition' | 'book' | 'craft' | 'craftResult' | 'bag' | 'profile' | 'license' | 'map1' | 'map2' | 'map3' | 'map4' | 'map5' | 'spiritDetail' | 'exchange' | 'sale' | 'auction'
type BookTab = '전체' | '감정사' | '입찰자' | '기타'

let ticketRewardSequence = 0
let constellationRunSequence = 0
const ticketReward = (count: number, title = '경매권 획득') => ({ id: ++ticketRewardSequence, count, title })

export const EXCHANGE_CYCLE_MS = 6 * 60 * 60 * 1000
export const EXCHANGE_REFRESH_COSTS = [100, 200, 300] as const
export const EXCHANGE_MAX_REFRESH_PER_CYCLE = EXCHANGE_REFRESH_COSTS.length
const EXCHANGE_MATERIAL_COSTS = { nature: 60, element: 70, sky: 80, mystic: 90 } as const
export const SPIRIT_COMMUNICATION_DAILY_LIMIT = 3

type ExchangeOfferKind = 'material' | 'auctionTicket'

export type ExchangeOffer = {
  id: string
  kind: ExchangeOfferKind
  receiveItemId: string
  receiveAmount: number
  costCoins: number
  purchased: boolean
}

export type ExchangeState = {
  cycleStartedAt: number
  cycleEndsAt: number
  refreshUsedCount: number
  offers: ExchangeOffer[]
}

export type ExchangeActionResult = {
  ok: boolean
  reason?: 'notFound' | 'alreadyPurchased' | 'insufficientCoins' | 'limitReached' | 'storage'
  cost?: number
}

type SpiritCommunicationRewardState = {
  dayKey: string
  claimedCountBySpiritId: Record<string, number>
  usedTalkLineIndexesBySpiritId: Record<string, number[]>
}

export type SpiritCommunicationRewardResult = {
  granted: boolean
  rewardType: 'gold' | 'mana' | 'exp' | null
  amount: number
  remaining: number
}

type CraftResult = {
  spiritId: string | null
  craftedItemId?: string | null
  randomModifier?: boolean
  requestText: string
  success: boolean
  candidateSpiritIds: string[]
  materialIds: [string, string, string]
  matchRate?: number | null
  resultMode?: 'craft' | 'awakening' | 'itemCraft'
  crystalRevealed?: boolean
  questRewardGold?: number
}

type ItemCraftResult =
  | { ok: true; itemId: string }
  | { ok: false; reason: 'invalidSelection' | 'insufficientMaterials' | 'storage' }

type TradeActionResult = { ok: true; discoveries?: PreferenceDiscovery[]; bidderDiscoveries?: string[] } | { ok: false; reason: 'storage' | 'notOwned' | 'locked' | 'noTicket' | 'noAuction' | 'invalidPhase' | 'notAppraised' | 'alreadyAppraised' | 'invalidFeature' }

type RuneUnlockResult =
  | { ok: true }
  | { ok: false; reason: 'alreadyUnlocked' | 'insufficientCoins' | 'storage' }

type ExpeditionSkipReward = {
  exp: number
  gold: number
  mana: number
  auctionTickets: number
  items: Array<{ id: string; count: number }>
}

type PersistedGameState = {
  level: number
  expInLevel: number
  coins: number
  tutorialCompleted?: boolean
  tutorialRewardClaimed?: boolean
  inventory: Record<string, number>
  mana: number
  manaUpdatedAt: number | null
  craftedItems?: Record<string, CraftedItemDef>
  stoneBagLayout?: BagLayout
  craftDraft?: CraftDraft | null
  magicStoneHints?: Record<string, { targetTenths: number; mask: number }>
  runeRerollUnlocked?: boolean
  auction?: AuctionState
  buyerId?: BuyerId
  stoneAppraisals?: Record<string, StoneAppraisal>
  appraiserRelationships?: AppraiserRelationships
  appraiserRelationshipsVersion?: number
  appraiserConversations?: AppraiserConversations
  pendingLevelUp?: PendingLevelUp | null
  exchange?: ExchangeState
  barter?: BarterState | null
  rowen?: RowenState
  chapterOne?: ChapterOneState
  chapterTwo?: ChapterTwoPhase
  chapterTwoCraftedItemId?: string | null
  chapterThree?: ChapterThreePhase
  chapterThreeCraftedItemId?: string | null
  chapterFour?: ChapterFourPhase
  progressionEnabled?: boolean
  mail?: Mailbox
  seenAuctionItemIds?: string[]
  visitDays?: string[] | null
  gameDay?: GameDay | null
  rowenVisitDay?: string | null
  rowenNoticePending?: boolean
  constellationRun?: ConstellationRun | null
  constellationDiscoveries?: Record<StageId, number>
}

type PersistedNotificationSeenState = {
  seenDiscoveredSpiritCount: number
  seenOwnedItemTypeCount: number
  seenUnlockedStageCount: number
  seenDiscoveredSpiritIds: string[]
  seenOwnedItemIds: string[]
}

type PendingLevelUp = {
  previousLevel: number
  newLevel: number
  title: string
  titleChanged: boolean
  rewards: {
    gold: number
    mana: number
    newTitle?: string
    unlockedRegions: string[]
  }
  popupKey: string
}

type ExplorationProgress = {
  discoveredMaterialIds: string[]
  spiritDiscovered: number
  regionalEventDiscovered: number
  treasureDiscovered: number
  merchantDiscovered: number
}

type ExplorationProgressByStage = Record<1 | 2 | 3 | 4 | 5, ExplorationProgress>
type HiddenStageFirstClearByRegion = Record<string, boolean>
type StageId = 1 | 2 | 3 | 4 | 5
type ConstellationRun = {
  id: string
  stage: StageId
  board: string[]
  result: ExplorationResult | null
  eventSnapshot?: ConstellationEventSnapshot
}

function isConstellationEventSnapshot(value: unknown): value is ConstellationEventSnapshot {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const snapshot = value as Partial<ConstellationEventSnapshot>
  const plan = snapshot.rewardPlan
  const steps = (values: unknown) => Array.isArray(values) && values.length === 6
    && values.every(value => Number.isSafeInteger(value) && value >= 0)
  const spiritPlan = snapshot.spiritPlan
  return Number.isInteger(snapshot.used) && snapshot.used! >= 1 && snapshot.used! <= 6
    && !!plan && isExplorationResult(plan.result) && steps(plan.expByStep) && steps(plan.goldByStep)
    && steps(plan.manaByStep) && Array.isArray(plan.items)
    && isExplorationResult({ ...plan.result, itemRewards: plan.items })
    && plan.items.every(item => item && steps(item.countsByStep))
    && !!spiritPlan && Number.isInteger(spiritPlan.spiritCount) && spiritPlan.spiritCount >= 0
    && !!spiritPlan.spiritStepTemplateByIndex && typeof spiritPlan.spiritStepTemplateByIndex === 'object'
    && Object.values(spiritPlan.spiritStepTemplateByIndex).every(entry => entry
      && typeof entry.templateId === 'string' && typeof entry.gameKey === 'string')
    && Array.isArray(snapshot.eventHistory)
    && snapshot.eventHistory.every(kind => ['spirit', 'regional', 'treasure', 'merchant', 'empty'].includes(kind))
    && typeof snapshot.merchantEncountered === 'boolean'
}

function parseConstellationRun(value: unknown): ConstellationRun | null {
  if (value == null) return null
  if (typeof value !== 'object' || Array.isArray(value)) {
    console.warn('저장된 별자리 탐험이 올바르지 않습니다.')
    return null
  }
  const run = value as Partial<ConstellationRun>
  const region = REGIONS[(run.stage ?? 0) - 1]
  const snapshot = run.eventSnapshot
  if (typeof run.id !== 'string' || !run.id || !region || !Array.isArray(run.board)
    || run.board.length !== CONSTELLATION_SIZE ** 2
    || !run.board.every(id => region.dropTable.some(drop => drop.itemId === id && drop.weight > 0)
      && CRAFTING_MATERIALS.some(item => item.id === id))
    || (run.result !== null && !isExplorationResult(run.result as ExplorationResult))
    || (snapshot !== undefined && !isConstellationEventSnapshot(snapshot))) {
    console.warn('저장된 별자리 탐험이 올바르지 않습니다.')
    return null
  }
  return run as ConstellationRun
}

function parseConstellationDiscoveries(value: unknown): Record<StageId, number> {
  const counts: Record<StageId, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  if (value === undefined) return counts
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    console.warn('저장된 별자리 발견 기록이 올바르지 않습니다.')
    return counts
  }
  for (const stage of [1, 2, 3, 4, 5] as const) {
    const count = (value as Partial<Record<StageId, unknown>>)[stage]
    if (typeof count === 'number' && Number.isSafeInteger(count) && count >= 0) counts[stage] = count
    else console.warn('저장된 별자리 발견 기록이 올바르지 않습니다.', stage)
  }
  return counts
}

type AppState = {
  progress: number
  setProgress: (v: number) => void
  gameDay: GameDay
  gameDayError: boolean
  dayTransition: number | null
  dayNews: { label: string; value: string }[]
  advanceGameDay: (expectedDay: number) => { ok: boolean }
  clearDayTransition: (day: number) => void
  rowenVisitDay: string | null
  rowenNoticePending: boolean
  ensureGameDay: () => { ok: boolean }
  confirmDayResult: () => { ok: boolean }
  restoreDayResult: () => boolean
  completeExploration: (stage: StageId, result: ExplorationResult, hidden: boolean) =>
    { ok: true; result: ExplorationResult } | { ok: false }
  constellationRun: ConstellationRun | null
  constellationDiscoveries: Record<StageId, number>
  startConstellation: (stage: StageId, eventSnapshot?: ConstellationEventSnapshot) => { ok: boolean }
  completeConstellation: (id: string, path: number[], baseResult: ExplorationResult) =>
    { ok: true; result: ExplorationResult; alreadyCompleted: boolean } | { ok: false }
  clearConstellation: (id: string) => { ok: boolean }
  screen: Screen
  setScreen: (s: Screen) => void
  pendingExpeditionSkipStage: StageId | null
  requestExpeditionSkip: (stage: StageId) => void
  clearPendingExpeditionSkip: () => void
  bookTab: BookTab
  setBookTab: (tab: BookTab) => void
  activeHiddenStage: StageId | null
  setActiveHiddenStage: (stage: StageId | null) => void
  pendingHiddenStageJump: StageId | null
  requestHiddenStageJump: (stage: StageId) => void
  clearPendingHiddenStageJump: () => void
  hiddenStageFirstClearByRegion: HiddenStageFirstClearByRegion
  markHiddenStageFirstClear: (regionId: string) => void
  selectedSpiritId: string | null
  openSpiritDetail: (id: string) => void
  selectedAppraiserId: PersonId | null
  openAppraiserDetail: (id: PersonId) => void
  selectedRowen: boolean
  openRowenDetail: () => void
  rowen: RowenState
  tryRowenVisit: () => { ok: true; appeared: boolean } | { ok: false; reason: 'storage' }
  acknowledgeRowenVisit: () => { ok: boolean }
  markRowenMet: () => { ok: boolean }
  completeRowenRequest: (itemId: string) => { ok: true } | { ok: false; reason: 'invalidItem' | 'storage' }
  chapterOne: ChapterOneState
  chapterTwo: ChapterTwoPhase
  chapterTwoCraftedItemId: string | null
  chapterThree: ChapterThreePhase
  chapterThreeCraftedItemId: string | null
  chapterFour: ChapterFourPhase
  progressionEnabled: boolean
  advanceChapterTwo: (phase: ChapterTwoPhase) => { ok: true } | { ok: false; reason: 'invalidPhase' | 'insufficientMaterial' | 'storage' }
  advanceChapterThree: (phase: ChapterThreePhase) => { ok: true } | { ok: false; reason: 'invalidPhase' | 'storage' }
  advanceChapterFour: (phase: ChapterFourPhase) => { ok: true } | { ok: false; reason: 'invalidPhase' | 'storage' }
  startChapterOne: () => { ok: true } | { ok: false; reason: 'storage' }
  beginChapterOneRequest: () => { ok: true } | { ok: false; reason: 'invalidPhase' | 'storage' }
  completeChapterOneIntroRequest: () => { ok: true } | { ok: false; reason: 'invalidPhase' | 'insufficientMaterial' | 'storage' }
  acceptChapterOneLetter: () => { ok: true } | { ok: false; reason: 'invalidPhase' | 'storage' }
  askChapterOneAppraiser: (appraiser: 'serena' | 'edwin') => { ok: true; phase: ChapterOneState['phase'] } | { ok: false; reason: 'invalidPhase' | 'serenaFirst' | 'storage' }
  completeChapterOneDelivery: () => { ok: true } | { ok: false; reason: 'invalidItem' | 'storage' }
  claimRowenGift: () => { ok: true } | { ok: false; reason: 'noGift' | 'storage' }
  mail: Mailbox
  sendLetter: (person: PersonId, text: string, giftId: string | null) =>
    { ok: true } | { ok: false; reason: 'invalid' | 'locked' | 'waiting' | 'cooldown' | 'daily' | 'insufficientCoins' | 'invalidGift' | 'storage' }
  readLetter: (id: string) => { ok: true } | { ok: false; reason: 'invalid' | 'storage' }
  claimLetterMaterial: (id: string) =>
    { ok: true; materialId: string; amount: number } | { ok: false; reason: 'invalid' | 'storage' | 'inventoryFull' }
  claimPersonGift: (id: string) => { ok: true } | { ok: false; reason: 'invalid' | 'manaFull' | 'storage' }
  dismissPersonGiftVisit: (id: string) => { ok: boolean }
  discoveredSpiritIds: string[]
  markSpiritDiscovered: (id: string) => boolean
  seenDiscoveredSpiritCount: number
  seenOwnedItemTypeCount: number
  seenUnlockedStageCount: number
  seenDiscoveredSpiritIds: string[]
  seenOwnedItemIds: string[]
  acknowledgeBookNotifications: () => void
  acknowledgeBagNotifications: () => void
  acknowledgeExpeditionMapUnlockNotifications: () => void
  seenAuctionItemIds: string[]
  acknowledgeAuctionNotifications: () => { ok: true } | { ok: false; reason: 'storage' }
  craftResult: CraftResult | null
  openCraftResult: (payload: CraftResult) => void
  clearCraftResult: () => void
  pendingLevelUp: PendingLevelUp | null
  showLevelUpPopup: boolean
  showPendingLevelUp: () => void
  dismissLevelUpPopup: () => void
  claimPendingLevelUpRewards: () => { ok: boolean }
  level: number
  setLevel: (n: number) => void
  expInLevel: number
  setExpInLevel: (n: number) => void
  gainExp: (delta: number) => PendingLevelUp | null
  explorationProgressByStage: ExplorationProgressByStage
  markExplorationDiscovery: (stage: 1 | 2 | 3 | 4 | 5, kind: 'material' | 'spirit' | 'regional' | 'treasure' | 'merchant', materialId?: string) => void
  completeExpeditionSkip: (stage: 1 | 2 | 3 | 4 | 5, rewards: ExpeditionSkipReward, result?: ExplorationResult) =>
    { ok: true; result?: ExplorationResult } | { ok: false; reason: 'insufficientTraces' | 'invalidPhase' | 'invalidRewards' | 'storage' }
  mana: number
  maxMana: number
  manaRegenMs: number
  manaUpdatedAt: number | null
  addMana: (n?: number) => void
  spendMana: (n?: number) => boolean
  recomputeMana: () => void
  inventory: Record<string, number>
  craftedItems: Record<string, CraftedItemDef>
  stoneBagLayout: BagLayout
  saveStoneBagLayout: (layout: BagLayout) => { ok: boolean }
  craftDraft: CraftDraft | null
  saveCraftDraft: (draft: CraftDraft | null) => { ok: boolean; reason?: 'storage' | 'invalidSelection' }
  removeCraftBlockedCell: (point: RunePoint) => { ok: true } | { ok: false; reason: 'insufficientCoins' | 'storage' | 'invalidSelection' }
  magicStoneHints: Record<string, { targetTenths: number; mask: number }>
  runeRerollUnlocked: boolean
  buyerId: BuyerId
  buyerPersisted: boolean
  selectAppraiser: (buyer: BuyerId) => TradeActionResult
  stoneAppraisals: Record<string, StoneAppraisal>
  appraiserRelationships: AppraiserRelationships
  acknowledgeAppraiserPreferences: (buyer: PersonId) => TradeActionResult
  startStoneAppraisal: (itemId: string) => TradeActionResult
  startStoneAppraisalClock: (itemId: string) => TradeActionResult
  completeStoneAppraisal: (itemId: string, feature: AppraisalChoice | null) => TradeActionResult
  tradeItemId: string | null
  tradeOrigin: 'main' | 'bag'
  bagSelectedItemId: string | null
  openTrade: (mode: 'sale' | 'auction', origin: 'main' | 'bag', itemId?: string) => void
  setTradeItemId: (id: string | null) => void
  returnFromTrade: () => void
  auction: AuctionState
  ticketRewardQueue: Array<{ id: number; count: number; title: string }>
  announceTicketReward: (count: number, title?: string) => void
  dismissTicketReward: () => void
  grantAuctionTicket: () => TradeActionResult
  refillAuctionTickets: () => TradeActionResult
  visitMarket: () => TradeActionResult
  startAuction: (itemId: string) => TradeActionResult
  advanceAuction: (dramaticBid?: AuctionBid) => TradeActionResult
  callAuctionBid: (choice?: AuctionFinalCallChoiceId) => TradeActionResult
  settleAuction: () => TradeActionResult
  dismissAuction: () => TradeActionResult
  unlockRuneReroll: () => RuneUnlockResult
  setItemCount: (id: string, count: number) => void
  addItem: (id: string, delta?: number) => void
  consumeItem: (id: string, delta?: number) => void
  craftItemFromMaterials: (materialIds: [string, string, string], ratios: CraftRatios, liquidSnapshot: string, modifierId: string, mixTenths: number, runeBoard: RuneBoard, targetTenths: number, frame?: StoneFrame, ornamentPosition?: OrnamentPosition, glowPaint?: GlowPaint | null) => ItemCraftResult
  coins: number
  addCoins: (delta?: number) => void
  spendCoins: (delta?: number) => number
  exchange: ExchangeState
  exchangePersisted: boolean
  ensureExchangeCycle: () => ExchangeActionResult
  refreshExchangeOffers: () => ExchangeActionResult
  buyExchangeOffer: (offerId: string) => ExchangeActionResult
  barter: BarterState | null
  ensureBarter: () => { ok: boolean; reason?: 'storage' }
  completeBarter: (offerId: string, selection: Record<string, number>, expectedDay?: string) => { ok: boolean; reason?: 'storage' | 'changed' | 'completed' | 'invalid' | 'insufficient' }
  spiritCommunicationRewards: SpiritCommunicationRewardState
  claimSpiritCommunicationReward: (spiritId: string, talkedLineIndex?: number) => SpiritCommunicationRewardResult
  appraiserConversations: AppraiserConversations
  talkToAppraiser: (buyer: PersonId) =>
    | { ok: true; line: string; cost: number; remaining: number }
    | { ok: false; reason: 'limit' | 'insufficientCoins' | 'storage' }
  tutorialCompleted: boolean
  tutorialRewardClaimed: boolean
  completeTutorial: () => { ok: true; reward: number } | { ok: false; reason: 'storage' }
  resetTutorial: () => void
  resetGameData: () => void
}

const loadMana = () => {
  try {
    const currentRaw = localStorage.getItem(MANA_STORAGE_KEY)
    if (currentRaw) {
      return JSON.parse(currentRaw) as { mana: number; manaUpdatedAt: number | null }
    }

    const legacyRaw = localStorage.getItem(LEGACY_ENERGY_STORAGE_KEY)
    if (!legacyRaw) return null
    const legacy = JSON.parse(legacyRaw) as { energy?: number; nextRegenAt?: number | null }
    const migrated = {
      mana: Math.max(0, Math.floor(legacy.energy ?? INITIAL_MANA)),
      manaUpdatedAt: legacy.nextRegenAt ?? null,
    }
    localStorage.setItem(MANA_STORAGE_KEY, JSON.stringify(migrated))
    return migrated
  } catch {
    return null
  }
}

const saveMana = (mana: number, manaUpdatedAt: number | null) => {
  try {
    localStorage.setItem(MANA_STORAGE_KEY, JSON.stringify({ mana, manaUpdatedAt }))
  } catch {
    // ignore
  }
}

const GAME_STATE_STORAGE_KEY = 'spiria.game-state.v1'
const DISCOVERED_SPIRITS_STORAGE_KEY = 'spiria.discovered-spirits.v1'
const HIDDEN_STAGE_FIRST_CLEAR_STORAGE_KEY = 'spiria.hidden-stage-first-clear.v1'
const NOTIFICATION_SEEN_STORAGE_KEY = 'spiria.notification-seen.v1'
const EXCHANGE_STORAGE_KEY = 'spiria.exchange.v1'
const SPIRIT_COMM_REWARD_STORAGE_KEY = 'spiria.spirit-communication-reward.v1'
const TUTORIAL_COMPLETED_STORAGE_KEY = 'spiria.tutorial-completed.v1'
const INITIAL_LEVEL = 1
const INITIAL_COINS = 0

const countOwnedItemType = (inventory: Record<string, number>, craftedItems: Record<string, CraftedItemDef> = {}) => (
  [...ITEMS, ...Object.values(craftedItems)].reduce((count, item) => count + ((inventory[item.id] ?? 0) > 0 ? 1 : 0), 0)
)

const getOwnedItemIds = (inventory: Record<string, number>, craftedItems: Record<string, CraftedItemDef> = {}) => (
  [...ITEMS, ...Object.values(craftedItems)].filter((item) => (inventory[item.id] ?? 0) > 0).map((item) => item.id)
)

const sanitizeCraftedItems = (value: unknown): Record<string, CraftedItemDef> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return Object.entries(value as Record<string, unknown>).reduce<Record<string, CraftedItemDef>>((items, [id, entry]) => {
    if (!id.startsWith('crafted_') || !entry || typeof entry !== 'object' || Array.isArray(entry)) return items
    const item = entry as Partial<CraftedItemDef>
    if (item.id !== id || typeof item.name !== 'string' || item.category !== '기타') return items
    const idParts = id.slice('crafted_'.length).split('_')
    const inferredMaterialIds = idParts.slice(0, 3)
    const inferredModifierId = idParts[3]
    const craftedMaterialIds = Array.isArray(item.craftedMaterialIds) && item.craftedMaterialIds.length === 3
      ? item.craftedMaterialIds
      : inferredMaterialIds
    const modifierMaterialId = typeof item.modifierMaterialId === 'string' ? item.modifierMaterialId : inferredModifierId
    if (
      craftedMaterialIds.length !== 3
      || new Set(craftedMaterialIds).size !== 3
      || craftedMaterialIds.some((materialId) => !CRAFTING_MATERIALS.some((material) => material.id === materialId))
      || !CRAFTING_MATERIALS.some((material) => material.id === modifierMaterialId)
    ) return items
    const runeBoard = parseCraftRuneBoard(item.runeBoard, craftedMaterialIds, modifierMaterialId)
    const craftedFrame = runeBoard?.frameMark?.frame ?? item.frame
    const glowPaint = isGlowType(item.glowType)
      ? parseGlowPaint({ type: item.glowType, points: item.glowPoints ?? LEGACY_GLOW_POINTS }) : null
    const storedRatios = item.craftRatios
    const craftRatios: CraftRatios | undefined = Array.isArray(storedRatios) && isValidCraftRatios(storedRatios)
      && storedRatios[craftedMaterialIds.indexOf(modifierMaterialId)] === Math.max(...storedRatios)
      ? [storedRatios[0], storedRatios[1], storedRatios[2]] : undefined
    items[id] = {
      id,
      name: item.name,
      category: '기타',
      ...(typeof item.icon === 'string' ? { icon: item.icon } : {}),
      craftedMaterialIds: [craftedMaterialIds[0], craftedMaterialIds[1], craftedMaterialIds[2]],
      modifierMaterialId,
      ...(craftRatios ? { craftRatios } : {}),
      ...((item.rarity === 'common' || item.rarity === 'rare' || item.rarity === 'epic' || item.rarity === 'legendary')
        && Number.isInteger(item.mixTenths) && typeof item.mixTenths === 'number' && item.mixTenths >= 0 && item.mixTenths <= 1000
        && Number.isInteger(item.targetMixTenths) && typeof item.targetMixTenths === 'number' && item.targetMixTenths >= 0 && item.targetMixTenths <= 1000
        ? { rarity: item.rarity, mixTenths: item.mixTenths, targetMixTenths: item.targetMixTenths }
        : {}),
      ...(isValidLiquidSnapshot(item.liquidSnapshot)
        ? { liquidSnapshot: item.liquidSnapshot }
        : {}),
      ...(isStoneFrame(craftedFrame) ? { frame: craftedFrame } : {}),
      ...(isCrystalSeed(item.crystalSeed) ? { crystalSeed: item.crystalSeed } : {}),
      ...(item.connectionScore === 0 || item.connectionScore === 1 || item.connectionScore === 2 ? { connectionScore: item.connectionScore } : {}),
      ...(runeBoard ? { runeBoard } : {}),
      glowType: glowPaint?.type ?? null,
      ...(glowPaint ? { glowPoints: glowPaint.points } : {}),
      ...(runeBoard?.ornament && isOrnamentPosition(item.ornamentPosition) ? { ornamentPosition: item.ornamentPosition } : {}),
    }
    return items
  }, {})
}

const sanitizeStoneAppraisals = (value: unknown, items: Record<string, CraftedItemDef>): Record<string, StoneAppraisal> => {
  const records: Record<string, StoneAppraisal> = {}
  if (!value || typeof value !== 'object' || Array.isArray(value)) return records
  const isAmount = (amount: unknown): amount is number => typeof amount === 'number' && Number.isSafeInteger(amount) && amount >= 0
  for (const [id, entry] of Object.entries(value)) {
    if (!items[id] || !entry || typeof entry !== 'object' || Array.isArray(entry)) continue
    const record = entry as Record<string, unknown>
    const buyerId = record.buyerId
    if (buyerId !== 'serena' && buyerId !== 'edwin') continue
    if (record.status === 'pending' && isAmount(record.durationMs) && record.durationMs > 0
      && (record.deadline === null || isAmount(record.deadline))) {
      records[id] = { status: 'pending', buyerId, durationMs: record.durationMs, deadline: record.deadline }
    } else if (record.status === 'completed' && isAmount(record.basePrice) && record.basePrice > 0
      && isAmount(record.finalPrice) && isAmount(record.bonusAmount)
      && record.finalPrice === record.basePrice + record.bonusAmount
      && (record.bonusFeature === null || record.bonusFeature === 'frame' || record.bonusFeature === 'engraving' || record.bonusFeature === 'ornament' || record.bonusFeature === 'material' || record.bonusFeature === 'powder')
      && (record.bonusFeature !== 'powder' || Boolean(items[id].glowType))
      && (record.bonusFeature !== 'material' || typeof record.bonusMaterialId === 'string'
        && items[id].craftedMaterialIds.includes(record.bonusMaterialId))
      && (record.outcome === 'matched' || record.outcome === 'different' || record.outcome === 'timeout')
      && (record.outcome === 'matched'
        ? record.bonusFeature !== null && record.bonusAmount > 0
        : record.bonusFeature === null && record.bonusAmount === 0)) {
      records[id] = {
        status: 'completed', buyerId, basePrice: record.basePrice, finalPrice: record.finalPrice,
        bonusFeature: record.bonusFeature, bonusAmount: record.bonusAmount, outcome: record.outcome,
        ...(record.bonusFeature === 'material' && typeof record.bonusMaterialId === 'string' ? { bonusMaterialId: record.bonusMaterialId } : {}),
      }
    }
  }
  return records
}

const loadMagicStoneHints = (value: unknown, craftedItems: Record<string, CraftedItemDef>) => {
  const hints: Record<string, { targetTenths: number; mask: number }> = {}
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [id, entry] of Object.entries(value)) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue
      const { targetTenths, mask } = entry as { targetTenths?: unknown; mask?: unknown }
      if (Object.prototype.hasOwnProperty.call(MAGIC_STONE_TARGETS, id)
        && targetTenths === MAGIC_STONE_TARGETS[id]
        && typeof mask === 'number' && Number.isInteger(mask) && mask >= 0 && mask <= 7) {
        hints[id] = { targetTenths, mask }
      }
    }
  }
  for (const item of Object.values(craftedItems)) {
    const targetTenths = MAGIC_STONE_TARGETS[item.modifierMaterialId]
    if (item.mixTenths === undefined || item.targetMixTenths !== targetTenths) continue
    const previousMask = hints[item.modifierMaterialId]?.mask ?? 0
    hints[item.modifierMaterialId] = { targetTenths, mask: previousMask | getMagicStoneHintMask(item.mixTenths, targetTenths) }
  }
  return hints
}

const LEGACY_REMOVED_ITEM_IDS = ['star_footprint', 'star_footprint_bright', 'star_footprint_old', 'star_footprint_deep'] as const

const migrateRemovedItemInventory = (inventory: Record<string, number>) => {
  const next = { ...inventory }
  LEGACY_REMOVED_ITEM_IDS.forEach((id) => { delete next[id] })
  return next
}

const getUnlockedStageCount = (level: number, chapterOneComplete = false) => (
  DUNGEONS.reduce((count, _dungeon, index) => count + (isDungeonUnlocked(index + 1, level, chapterOneComplete) ? 1 : 0), 0)
)

const parsePendingLevelUp = (value: unknown): PendingLevelUp | null => {
  if (value == null) return null
  if (typeof value !== 'object' || Array.isArray(value)) {
    console.warn('저장된 레벨업 보상이 올바르지 않습니다.')
    return null
  }
  const pending = value as Record<string, unknown>
  const rewards = pending.rewards
  if (!rewards || typeof rewards !== 'object' || Array.isArray(rewards)) {
    console.warn('저장된 레벨업 보상이 올바르지 않습니다.')
    return null
  }
  const data = rewards as Record<string, unknown>
  if (typeof pending.previousLevel !== 'number' || !Number.isInteger(pending.previousLevel) || pending.previousLevel < 1
    || typeof pending.newLevel !== 'number' || !Number.isInteger(pending.newLevel) || pending.newLevel > 99
    || pending.newLevel <= pending.previousLevel || typeof pending.title !== 'string'
    || typeof pending.titleChanged !== 'boolean' || typeof pending.popupKey !== 'string'
    || typeof data.gold !== 'number' || !Number.isSafeInteger(data.gold) || data.gold < 0
    || typeof data.mana !== 'number' || !Number.isSafeInteger(data.mana) || data.mana < 0
    || (data.newTitle !== undefined && typeof data.newTitle !== 'string')
    || !Array.isArray(data.unlockedRegions) || !data.unlockedRegions.every(region => typeof region === 'string')) {
    console.warn('저장된 레벨업 보상이 올바르지 않습니다.')
    return null
  }
  return {
    previousLevel: pending.previousLevel, newLevel: pending.newLevel, title: pending.title,
    titleChanged: pending.titleChanged, popupKey: pending.popupKey,
    rewards: { gold: data.gold, mana: data.mana, newTitle: data.newTitle, unlockedRegions: data.unlockedRegions },
  }
}

const loadGameState = (): PersistedGameState | null => {
  try {
    const raw = localStorage.getItem(GAME_STATE_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<PersistedGameState>
    if (!parsed || typeof parsed !== 'object') return null
    if (parsed.appraiserRelationshipsVersion !== 2) {
      parsed.appraiserRelationships = createAppraiserRelationships()
      parsed.appraiserRelationshipsVersion = 2
      try {
        localStorage.setItem(GAME_STATE_STORAGE_KEY, JSON.stringify(parsed))
      } catch (error) {
        console.error('인물 관계 기록 초기화를 저장하지 못했습니다.', error)
      }
    }
    const appraiserRelationships = parseAppraiserRelationships(parsed.appraiserRelationships)
    const craftedItems = sanitizeCraftedItems(parsed.craftedItems)
    const craftDraft = parseCraftDraft(parsed.craftDraft)
    if (parsed.craftDraft != null && !craftDraft) console.warn('저장된 세공판이 올바르지 않아 복원하지 못했습니다.')
    return {
      level: Math.max(1, Math.floor(parsed.level ?? INITIAL_LEVEL)),
      expInLevel: Math.max(0, Math.floor(parsed.expInLevel ?? 0)),
      coins: Math.max(0, Math.floor(parsed.coins ?? INITIAL_COINS)),
      tutorialCompleted: typeof parsed.tutorialCompleted === 'boolean' ? parsed.tutorialCompleted : undefined,
      tutorialRewardClaimed: typeof parsed.tutorialRewardClaimed === 'boolean' ? parsed.tutorialRewardClaimed : undefined,
      inventory: migrateRemovedItemInventory(parsed.inventory ?? {}),
      mana: Math.max(0, Math.floor(parsed.mana ?? INITIAL_MANA)),
      manaUpdatedAt: parsed.manaUpdatedAt ?? null,
      craftedItems,
      stoneBagLayout: parseBagLayout(parsed.stoneBagLayout),
      craftDraft,
      magicStoneHints: loadMagicStoneHints(parsed.magicStoneHints, craftedItems),
      runeRerollUnlocked: parsed.runeRerollUnlocked === true,
      auction: parsed.auction ? upgradeAuctionState(parsed.auction) : createAuctionState(),
      buyerId: parsed.buyerId === 'serena' || parsed.buyerId === 'edwin' ? parsed.buyerId : undefined,
      stoneAppraisals: sanitizeStoneAppraisals(parsed.stoneAppraisals, craftedItems),
      appraiserRelationships,
      appraiserRelationshipsVersion: 2,
      ...(parsed.appraiserConversations !== undefined
        ? { appraiserConversations: parseAppraiserConversations(parsed.appraiserConversations, parseGameDay(parsed.gameDay)?.date ?? localDay()) }
        : {}),
      pendingLevelUp: parsePendingLevelUp(parsed.pendingLevelUp),
      exchange: parseExchangeState(parsed.exchange) ?? undefined,
      barter: parseBarterState(parsed.barter),
      rowen: parseRowenState(parsed.rowen, appraiserRelationships.rowen.affinity),
      chapterOne: parseChapterOneState(parsed.chapterOne),
      chapterTwo: parseChapterTwoPhase(parsed.chapterTwo),
      chapterTwoCraftedItemId: typeof parsed.chapterTwoCraftedItemId === 'string' && craftedItems[parsed.chapterTwoCraftedItemId]
        ? parsed.chapterTwoCraftedItemId : null,
      chapterThree: parseChapterThreePhase(parsed.chapterThree),
      chapterThreeCraftedItemId: typeof parsed.chapterThreeCraftedItemId === 'string' && craftedItems[parsed.chapterThreeCraftedItemId]
        ? parsed.chapterThreeCraftedItemId : null,
      chapterFour: parseChapterFourPhase(parsed.chapterFour),
      progressionEnabled: parsed.progressionEnabled === true,
      mail: parseMailbox(parsed.mail),
      seenAuctionItemIds: Array.isArray(parsed.seenAuctionItemIds)
        ? parsed.seenAuctionItemIds.filter((id): id is string => typeof id === 'string') : [],
      visitDays: parseVisitDays(parsed.visitDays),
      gameDay: parsed.gameDay === undefined ? undefined : parseGameDay(parsed.gameDay),
      rowenVisitDay: typeof parsed.rowenVisitDay === 'string' && isDay(parsed.rowenVisitDay) ? parsed.rowenVisitDay : null,
      rowenNoticePending: parsed.rowenNoticePending === true,
      constellationRun: parseConstellationRun(parsed.constellationRun),
      constellationDiscoveries: parseConstellationDiscoveries(parsed.constellationDiscoveries),
    }
  } catch {
    return null
  }
}

const parseVisitDays = (value: unknown): string[] | null => {
  if (value === undefined) return []
  if (!Array.isArray(value) || !value.every(isDay) || new Set(value).size !== value.length) {
    console.warn('저장된 접속 일차 기록이 올바르지 않습니다.')
    return null
  }
  return value
}

const loadPreviousGameStateForSave = () => {
  const raw = localStorage.getItem(GAME_STATE_STORAGE_KEY)
  const previous = raw ? JSON.parse(raw) as Partial<PersistedGameState> & Record<string, unknown> : {}
  delete previous.preparedScheduleTradeIds
  delete previous.scheduleMarket
  return previous
}

const saveGameState = (state: PersistedGameState) => {
  try {
    const previous = loadPreviousGameStateForSave()
    localStorage.setItem(GAME_STATE_STORAGE_KEY, JSON.stringify({
      ...previous,
      ...state,
      progressionEnabled: state.progressionEnabled ?? previous.progressionEnabled ?? initialProgressionEnabled,
      craftedItems: state.craftedItems ?? previous.craftedItems ?? {},
    }))
  } catch {
    // ignore
  }
}

const saveGameStateStrict = (state: PersistedGameState) => {
  const previous = loadPreviousGameStateForSave()
  localStorage.setItem(GAME_STATE_STORAGE_KEY, JSON.stringify({
    ...previous,
    ...state,
    progressionEnabled: state.progressionEnabled ?? previous.progressionEnabled ?? initialProgressionEnabled,
    craftedItems: state.craftedItems ?? previous.craftedItems ?? {},
  }))
}

const saveTradeState = (state: AppState, auction: AuctionState, coins = state.coins, inventory = state.inventory,
  stoneAppraisals = state.stoneAppraisals, exchange = state.exchange, appraiserConversations?: AppraiserConversations,
  pendingLevelUp?: PendingLevelUp | null) => {
  if (state.gameDayError) throw new Error('게임 일차가 저장되지 않았습니다.')
  saveGameStateStrict({
    level: state.level, expInLevel: state.expInLevel, coins, inventory,
    mana: state.mana, manaUpdatedAt: state.manaUpdatedAt,
    craftedItems: state.craftedItems, magicStoneHints: state.magicStoneHints,
    runeRerollUnlocked: state.runeRerollUnlocked, auction, buyerId: state.buyerId, stoneAppraisals, exchange, barter: state.barter,
    appraiserRelationships: state.appraiserRelationships, appraiserRelationshipsVersion: 2,
    seenAuctionItemIds: state.seenAuctionItemIds,
    gameDay: state.gameDay, rowen: state.rowen, chapterOne: state.chapterOne, chapterTwo: state.chapterTwo,
    chapterTwoCraftedItemId: state.chapterTwoCraftedItemId, chapterThree: state.chapterThree,
    chapterThreeCraftedItemId: state.chapterThreeCraftedItemId, chapterFour: state.chapterFour,
    progressionEnabled: state.progressionEnabled, mail: state.mail, rowenVisitDay: state.rowenVisitDay,
    rowenNoticePending: state.rowenNoticePending,
    constellationRun: state.constellationRun, constellationDiscoveries: state.constellationDiscoveries,
    ...(appraiserConversations ? { appraiserConversations } : {}),
    ...(pendingLevelUp !== undefined ? { pendingLevelUp } : {}),
  })
}

const loadDiscoveredSpiritIds = (): string[] => {
  try {
    const raw = localStorage.getItem(DISCOVERED_SPIRITS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is string => typeof item === 'string')
  } catch {
    return []
  }
}

const saveDiscoveredSpiritIds = (spiritIds: string[]) => {
  try {
    localStorage.setItem(DISCOVERED_SPIRITS_STORAGE_KEY, JSON.stringify(spiritIds))
  } catch {
    // ignore
  }
}

const createInitialInventory = () => Object.fromEntries(ITEMS.map(it => [it.id, 0])) as Record<string, number>

const createFreshGameState = (): PersistedGameState => ({
  appraiserRelationships: createAppraiserRelationships(),
  rowen: { visits: {}, request: null, seenAffinity: 0 },
  chapterOne: createChapterOneState(),
  chapterTwo: 'notStarted',
  chapterTwoCraftedItemId: null,
  chapterThree: 'notStarted',
  chapterThreeCraftedItemId: null,
  chapterFour: 'notStarted',
  progressionEnabled: true,
  mail: { letters: [] },
  craftDraft: null,
  stoneBagLayout: {},
  level: INITIAL_LEVEL,
  expInLevel: 0,
  coins: INITIAL_COINS,
  tutorialCompleted: false,
  tutorialRewardClaimed: false,
  inventory: Object.fromEntries(ITEMS.map((it) => [it.id, 0])) as Record<string, number>,
  mana: INITIAL_MANA,
  manaUpdatedAt: null,
  runeRerollUnlocked: false,
  auction: createAuctionState(),
})

const createEmptyExplorationProgress = (): ExplorationProgress => ({
  discoveredMaterialIds: [],
  spiritDiscovered: 0,
  regionalEventDiscovered: 0,
  treasureDiscovered: 0,
  merchantDiscovered: 0,
})

const recordMaterialDiscoveries = (progress: ExplorationProgress, materialIds: readonly string[]): ExplorationProgress => {
  const discovered = new Set(progress.discoveredMaterialIds)
  const newIds = [...new Set(materialIds)]
    .filter(id => CRAFTING_MATERIALS.some(material => material.id === id) && !discovered.has(id))
  if (newIds.length === 0) return progress
  return { ...progress, discoveredMaterialIds: [...progress.discoveredMaterialIds, ...newIds] }
}

const createInitialExplorationProgressByStage = (): ExplorationProgressByStage => ({
  1: createEmptyExplorationProgress(),
  2: createEmptyExplorationProgress(),
  3: createEmptyExplorationProgress(),
  4: createEmptyExplorationProgress(),
  5: createEmptyExplorationProgress(),
})

const createInitialHiddenStageFirstClearByRegion = (): HiddenStageFirstClearByRegion => (
  REGIONS.reduce<HiddenStageFirstClearByRegion>((acc, region) => {
    acc[region.id] = false
    return acc
  }, {})
)

const loadHiddenStageFirstClearByRegion = (): HiddenStageFirstClearByRegion => {
  const defaults = createInitialHiddenStageFirstClearByRegion()
  try {
    const raw = localStorage.getItem(HIDDEN_STAGE_FIRST_CLEAR_STORAGE_KEY)
    if (!raw) return defaults
    const parsed = JSON.parse(raw) as Record<string, unknown>
    if (!parsed || typeof parsed !== 'object') return defaults
    const next = { ...defaults }
    for (const regionId of Object.keys(defaults)) {
      next[regionId] = parsed[regionId] === true
    }
    return next
  } catch {
    return defaults
  }
}

const saveHiddenStageFirstClearByRegion = (value: HiddenStageFirstClearByRegion) => {
  try {
    localStorage.setItem(HIDDEN_STAGE_FIRST_CLEAR_STORAGE_KEY, JSON.stringify(value))
  } catch {
    // ignore
  }
}

const loadNotificationSeenState = (defaults: PersistedNotificationSeenState): PersistedNotificationSeenState => {
  try {
    const raw = localStorage.getItem(NOTIFICATION_SEEN_STORAGE_KEY)
    if (!raw) return defaults
    const parsed = JSON.parse(raw) as Partial<PersistedNotificationSeenState>
    if (!parsed || typeof parsed !== 'object') return defaults

    const parsedSeenDiscoveredSpiritIds = Array.isArray(parsed.seenDiscoveredSpiritIds)
      ? parsed.seenDiscoveredSpiritIds.filter((value): value is string => typeof value === 'string')
      : defaults.seenDiscoveredSpiritIds

    const parsedSeenOwnedItemIds = Array.isArray(parsed.seenOwnedItemIds)
      ? parsed.seenOwnedItemIds.filter((value): value is string => typeof value === 'string')
      : defaults.seenOwnedItemIds

    return {
      seenDiscoveredSpiritCount: Math.max(0, Math.floor(parsed.seenDiscoveredSpiritCount ?? defaults.seenDiscoveredSpiritCount)),
      seenOwnedItemTypeCount: Math.max(0, Math.floor(parsed.seenOwnedItemTypeCount ?? defaults.seenOwnedItemTypeCount)),
      seenUnlockedStageCount: Math.max(0, Math.floor(parsed.seenUnlockedStageCount ?? defaults.seenUnlockedStageCount)),
      seenDiscoveredSpiritIds: parsedSeenDiscoveredSpiritIds,
      seenOwnedItemIds: parsedSeenOwnedItemIds,
    }
  } catch {
    return defaults
  }
}

const saveNotificationSeenState = (state: PersistedNotificationSeenState) => {
  try {
    localStorage.setItem(NOTIFICATION_SEEN_STORAGE_KEY, JSON.stringify(state))
  } catch (error) {
    console.error('알림 확인 상태를 저장하지 못했습니다.', error)
  }
}

export const getTodayLocalKey = (now = new Date()) => {
  const year = now.getFullYear()
  const month = `${now.getMonth() + 1}`.padStart(2, '0')
  const day = `${now.getDate()}`.padStart(2, '0')
  return `${year}-${month}-${day}`
}

function calculateExperienceGain(state: Pick<AppState, 'level' | 'expInLevel' | 'pendingLevelUp'>, amount: number) {
  const previousLevel = state.level
  if (previousLevel >= 99) return { level: 99, expInLevel: 0, pendingLevelUp: state.pendingLevelUp, leveledUp: false }
  let level = previousLevel
  let expInLevel = state.expInLevel + amount
  while (level < 99 && expInLevel >= (EXP_TO_NEXT[level] ?? 0)) {
    const needed = EXP_TO_NEXT[level] ?? 0
    if (needed <= 0) break
    expInLevel -= needed
    level += 1
  }
  if (level >= 99) expInLevel = 0
  if (level <= previousLevel) return { level, expInLevel, pendingLevelUp: state.pendingLevelUp, leveledUp: false }

  const rewards = Array.from({ length: level - previousLevel }, (_, index) => previousLevel + index + 1)
    .reduce((sum, reachedLevel) => {
      const reward = getLevelUpRewardsForLevel(reachedLevel)
      return { gold: sum.gold + reward.gold, mana: sum.mana + reward.mana }
    }, { gold: 0, mana: 0 })
  const firstLevel = state.pendingLevelUp?.previousLevel ?? previousLevel
  const titleChanged = Boolean(state.pendingLevelUp?.titleChanged) || getLevelTitle(firstLevel) !== getLevelTitle(level)
  const unlockedRegions = [
    ...(state.pendingLevelUp?.rewards.unlockedRegions ?? []),
    ...DUNGEONS.filter(dungeon => previousLevel < dungeon.unlockLv && level >= dungeon.unlockLv).map(dungeon => dungeon.name),
    ...REGIONS.filter(region => previousLevel < region.unlockLevel && level >= region.unlockLevel).map(region => region.name),
  ]
  const pendingLevelUp: PendingLevelUp = {
    previousLevel: firstLevel,
    newLevel: level,
    title: getLevelTitle(level),
    titleChanged,
    rewards: {
      gold: (state.pendingLevelUp?.rewards.gold ?? 0) + rewards.gold,
      mana: (state.pendingLevelUp?.rewards.mana ?? 0) + rewards.mana,
      newTitle: titleChanged ? getLevelTitle(level) : undefined,
      unlockedRegions: [...new Set(unlockedRegions)],
    },
    popupKey: `${firstLevel}-${level}-${Date.now()}`,
  }
  return { level, expInLevel, pendingLevelUp, leveledUp: true }
}

const randomInt = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min

const weightedPickIndex = (weights: readonly number[]) => {
  const total = weights.reduce((sum, weight) => sum + Math.max(0, weight), 0)
  if (total <= 0) return 0
  let cursor = Math.random() * total
  for (let index = 0; index < weights.length; index += 1) {
    cursor -= Math.max(0, weights[index])
    if (cursor <= 0) return index
  }
  return Math.max(0, weights.length - 1)
}

const pickUniqueWeighted = <T,>(entries: readonly T[], weightOf: (entry: T) => number, count: number): T[] => {
  const pool = [...entries]
  const picked: T[] = []
  while (pool.length > 0 && picked.length < count) {
    const index = weightedPickIndex(pool.map(weightOf))
    const [item] = pool.splice(index, 1)
    if (item) picked.push(item)
  }
  return picked
}

const createMaterialOffer = (itemId: string, category: 'nature' | 'element' | 'sky' | 'mystic', slot: number): ExchangeOffer => {
  return {
    id: `material-${slot}`,
    kind: 'material',
    receiveItemId: itemId,
    receiveAmount: 2,
    costCoins: EXCHANGE_MATERIAL_COSTS[category],
    purchased: false,
  }
}

const createTicketOffer = (): ExchangeOffer => ({
  id: 'auction-ticket', kind: 'auctionTicket', receiveItemId: 'auction_ticket',
  receiveAmount: 1, costCoins: 100, purchased: false,
})

const generateExchangeOffers = (): ExchangeOffer[] => {
  const materialWeightsByCategory = {
    nature: 1.8,
    element: 1.3,
    sky: 1.0,
    mystic: 0.55,
  } as const
  const materialPicks = pickUniqueWeighted(
    CRAFTING_MATERIALS,
    (item) => materialWeightsByCategory[item.materialCategory],
    3,
  )
  return [
    ...materialPicks.map((item, index) => createMaterialOffer(item.id, item.materialCategory, index + 1)),
    createTicketOffer(),
  ]
}

const createExchangeState = (startedAt = Date.now()): ExchangeState => ({
  cycleStartedAt: startedAt,
  cycleEndsAt: startedAt + EXCHANGE_CYCLE_MS,
  refreshUsedCount: 0,
  offers: generateExchangeOffers(),
})

const parseExchangeState = (value: unknown): ExchangeState | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const parsed = value as Partial<ExchangeState>
  if (typeof parsed.cycleStartedAt !== 'number' || !Number.isFinite(parsed.cycleStartedAt)
    || typeof parsed.cycleEndsAt !== 'number' || !Number.isFinite(parsed.cycleEndsAt)
    || !Array.isArray(parsed.offers)) return null
  const materialOffers = parsed.offers.flatMap(offer => {
    if (offer?.kind !== 'material') return []
    const material = CRAFTING_MATERIALS.find(item => item.id === offer.receiveItemId)
    return material ? [{ offer, material }] : []
  })
  if (materialOffers.length !== 3) return null
  const ticket = parsed.offers.find(offer => offer?.kind === 'auctionTicket' && offer.receiveItemId === 'auction_ticket')
  return {
    cycleStartedAt: parsed.cycleStartedAt,
    cycleEndsAt: parsed.cycleStartedAt + EXCHANGE_CYCLE_MS,
    refreshUsedCount: typeof parsed.refreshUsedCount === 'number' && Number.isFinite(parsed.refreshUsedCount)
      ? Math.max(0, Math.min(EXCHANGE_MAX_REFRESH_PER_CYCLE, Math.floor(parsed.refreshUsedCount))) : 0,
    offers: [
      ...materialOffers.map(({ offer, material }, index) => {
        return {
          ...createMaterialOffer(material.id, material.materialCategory, index + 1),
          id: typeof offer.id === 'string' ? offer.id : `material-${index + 1}`,
          purchased: offer.purchased === true,
        }
      }),
      { ...createTicketOffer(), purchased: ticket?.purchased === true },
    ],
  }
}

const loadExchangeState = (): ExchangeState | null => {
  try {
    const raw = localStorage.getItem(EXCHANGE_STORAGE_KEY)
    if (!raw) return null
    return parseExchangeState(JSON.parse(raw))
  } catch (error) {
    console.error('기존 교환소 목록을 불러오지 못했습니다.', error)
    return null
  }
}

const ensureExchangeStateFresh = (state: ExchangeState, now = Date.now()): ExchangeState => {
  if (now < state.cycleEndsAt) return state
  return createExchangeState(now)
}

const loadSpiritCommunicationRewardState = (today: string): SpiritCommunicationRewardState => {
  const defaultState: SpiritCommunicationRewardState = {
    dayKey: today,
    claimedCountBySpiritId: {},
    usedTalkLineIndexesBySpiritId: {},
  }
  try {
    const raw = localStorage.getItem(SPIRIT_COMM_REWARD_STORAGE_KEY)
    if (!raw) return defaultState
    const parsed = JSON.parse(raw) as Partial<SpiritCommunicationRewardState & { claimedCount?: number }>
    if (!parsed || typeof parsed !== 'object' || typeof parsed.dayKey !== 'string') return defaultState
    if (parsed.dayKey !== defaultState.dayKey) return defaultState

    const nextClaimedCountBySpiritId: Record<string, number> = {}
    const rawCounts = parsed.claimedCountBySpiritId
    if (rawCounts && typeof rawCounts === 'object') {
      for (const [spiritId, count] of Object.entries(rawCounts)) {
        nextClaimedCountBySpiritId[spiritId] = Math.max(0, Math.min(SPIRIT_COMMUNICATION_DAILY_LIMIT, Math.floor(Number(count) || 0)))
      }
    }

    const nextUsedTalkLineIndexesBySpiritId: Record<string, number[]> = {}
    const rawUsedLineIndexes = parsed.usedTalkLineIndexesBySpiritId
    if (rawUsedLineIndexes && typeof rawUsedLineIndexes === 'object') {
      for (const [spiritId, indexes] of Object.entries(rawUsedLineIndexes)) {
        if (!Array.isArray(indexes)) continue
        const normalized = indexes
          .map((value) => Math.floor(Number(value)))
          .filter((value, idx, arr) => Number.isFinite(value) && value >= 0 && arr.indexOf(value) === idx)
        nextUsedTalkLineIndexesBySpiritId[spiritId] = normalized
      }
    }

    return {
      dayKey: parsed.dayKey,
      claimedCountBySpiritId: nextClaimedCountBySpiritId,
      usedTalkLineIndexesBySpiritId: nextUsedTalkLineIndexesBySpiritId,
    }
  } catch {
    return defaultState
  }
}

const saveSpiritCommunicationRewardState = (state: SpiritCommunicationRewardState) => {
  try {
    localStorage.setItem(SPIRIT_COMM_REWARD_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // ignore
  }
}

const loadTutorialCompleted = (): boolean => {
  try {
    const raw = localStorage.getItem(TUTORIAL_COMPLETED_STORAGE_KEY)
    return raw === 'true'
  } catch {
    return false
  }
}

const saveTutorialCompleted = (value: boolean) => {
  try {
    localStorage.setItem(TUTORIAL_COMPLETED_STORAGE_KEY, String(value))
  } catch {
    // ignore
  }
}

const persistedGameState = loadGameState()
const initialProgressionEnabled = persistedGameState?.progressionEnabled ?? true
const initialDay = persistedGameState?.gameDay ?? initialGameDay(persistedGameState?.visitDays)
if (persistedGameState?.gameDay !== null && persistedGameState?.visitDays !== null
  && persistedGameState?.magicStoneHints && Object.keys(persistedGameState.magicStoneHints).length > 0) {
  try {
    const saved = JSON.parse(localStorage.getItem(GAME_STATE_STORAGE_KEY) ?? '{}') as Partial<PersistedGameState>
    if (JSON.stringify(saved.magicStoneHints ?? {}) !== JSON.stringify(persistedGameState.magicStoneHints)) {
      saveGameStateStrict(persistedGameState)
    }
  } catch (error) {
    console.error('기존 마법석의 목표 혼합률 힌트를 저장하지 못했습니다.', error)
  }
}
const persistedDiscoveredSpiritIds = loadDiscoveredSpiritIds()
const persistedHiddenStageFirstClearByRegion = loadHiddenStageFirstClearByRegion()
const persistedInventory = persistedGameState?.inventory ?? {}
const persistedCraftedItems = persistedGameState?.craftedItems ?? {}
const initialInventory = createInitialInventory()
const initialInventoryWithPersisted = { ...initialInventory, ...persistedInventory }
const initialBuyerId: BuyerId = persistedGameState?.buyerId ?? (Math.random() < 0.5 ? 'serena' : 'edwin')
let initialBuyerPersisted = Boolean(persistedGameState?.buyerId)
if (!initialBuyerPersisted && persistedGameState?.gameDay !== null && persistedGameState?.visitDays !== null && typeof localStorage !== 'undefined') {
  try {
    const savedMana = loadMana()
    saveGameStateStrict({
      ...(persistedGameState ?? { ...createFreshGameState(), inventory: initialInventoryWithPersisted,
        mana: savedMana?.mana ?? INITIAL_MANA, manaUpdatedAt: savedMana?.manaUpdatedAt ?? null }),
      buyerId: initialBuyerId,
    })
    initialBuyerPersisted = true
  } catch (error) {
    console.error('감정사 방문 정보를 저장하지 못했습니다.', error)
  }
}
const loadedExchangeState = persistedGameState?.exchange ?? loadExchangeState()
const initialExchangeState = ensureExchangeStateFresh(loadedExchangeState ?? createExchangeState())
const initialSpiritCommunicationRewards = loadSpiritCommunicationRewardState(initialDay.date)
const initialTutorialCompleted = persistedGameState?.tutorialCompleted ?? loadTutorialCompleted()
const initialTutorialRewardClaimed = persistedGameState?.tutorialRewardClaimed ?? initialTutorialCompleted
const initialNotificationSeenState = loadNotificationSeenState({
  seenDiscoveredSpiritCount: persistedDiscoveredSpiritIds.length,
  seenOwnedItemTypeCount: countOwnedItemType(initialInventoryWithPersisted, persistedCraftedItems),
  seenUnlockedStageCount: getUnlockedStageCount(persistedGameState?.level ?? INITIAL_LEVEL),
  seenDiscoveredSpiritIds: [...persistedDiscoveredSpiritIds],
  seenOwnedItemIds: getOwnedItemIds(initialInventoryWithPersisted, persistedCraftedItems),
})

function rollDailyRowen(state: AppState): RowenState {
  if ((state.chapterOne.phase !== 'notStarted' && state.chapterOne.phase !== 'complete')
    || state.rowen.request || state.rowen.gift) return state.rowen
  const region = [...REGIONS].reverse().find(entry => entry.unlockLevel <= state.level)
  if (!region || Math.random() >= ROWEN_VISIT_CHANCE) return state.rowen
  const materials = region.dropTable.filter(drop => drop.weight >= 10 && CRAFTING_MATERIALS.some(item => item.id === drop.itemId))
  const visits = { ...state.rowen.visits, [region.id]: Math.min((state.rowen.visits[region.id] ?? 0) + 1, Number.MAX_SAFE_INTEGER) }
  if (getAppraiserHeartCount(state.appraiserRelationships.rowen.affinity) >= 1 && Math.random() < ROWEN_GIFT_CHANCE) {
    if (!materials.length) throw new Error(`로웬이 선물할 수 있는 재료가 없습니다: ${region.id}`)
    const gift = Math.random() < 0.5
      ? { kind: 'auctionTicket' as const, amount: 1 as const }
      : { kind: 'material' as const, materialId: materials[Math.floor(Math.random() * materials.length)].itemId, amount: 3 as const }
    return { ...state.rowen, visits, request: null, gift }
  }
  const visitType = Math.random()
  if (visitType >= 1 / 3 && visitType < 2 / 3) {
    if (!materials.length) throw new Error(`로웬이 선물할 수 있는 재료가 없습니다: ${region.id}`)
    const materialId = materials[Math.floor(Math.random() * materials.length)].itemId
    return { ...state.rowen, visits, request: null, gift: { kind: 'material', materialId, amount: 1 } }
  }
  if (!materials.length) throw new Error(`로웬이 요청할 수 있는 재료가 없습니다: ${region.id}`)
  const request = { regionId: region.id, materialId: materials[Math.floor(Math.random() * materials.length)].itemId, amount: ROWEN_MATERIAL_COUNT }
  return {
    ...state.rowen,
    visits,
    request,
  }
}

function advanceDay(state: AppState) {
  const gameDay = nextGameDay(state.gameDay)
  const chapterOne = state.chapterOne.phase === 'waiting'
    && state.chapterOne.waitUntilDay !== null && gameDay.day >= state.chapterOne.waitUntilDay
    ? { ...state.chapterOne, phase: 'intro' as const, waitUntilDay: null }
    : state.chapterOne
  const barter: BarterState = {
    day: gameDay.date, offer: pickBarterOffer(), completed: false,
    refreshTickets: state.barter?.refreshTickets ?? 0,
  }
  const rowen = rollDailyRowen(state)
  const gift = rollPersonGift(gameDay.date, state.level, state.appraiserRelationships)
  const mail = gift ? { ...state.mail, gifts: [...(state.mail.gifts ?? []), gift] } : state.mail
  const dayNews = [{ label: '날씨', value: gameDay.weather === 'clear' ? '맑음' : gameDay.weather === 'rain' ? '비' : '눈&바람' }]
  if (state.chapterOne.phase === 'waiting' && chapterOne.phase === 'intro') dayNews.push({ label: '제 1장', value: '오래된 편지 확인 가능' })
  if (!state.rowen.request && rowen.request) dayNews.push({ label: '로웬', value: '새 부탁 도착' })
  if (!state.rowen.gift && rowen.gift) dayNews.push({ label: '로웬', value: '선물 도착' })
  if (state.mail.letters.some(letter => !letter.read && letter.arrivalDay === gameDay.date)) dayNews.push({ label: '우편', value: '새 답장 도착' })
  if (gift) dayNews.push({ label: gift.delivery === 'mail' ? '우편' : '방문', value: '선물 도착' })
  if (state.barter?.completed) dayNews.push({ label: '교환소', value: '이용 가능' })
  return { gameDay, barter, rowen, chapterOne, mail, rowenVisitDay: gameDay.date, dayTransition: gameDay.day, dayNews,
    rowenNoticePending: state.rowenNoticePending || (!state.rowen.request && Boolean(rowen.request)) || (!state.rowen.gift && Boolean(rowen.gift)) }
}

function completeActivity(state: AppState, pending: PendingDayResult | null) {
  if (state.gameDayError || state.gameDay.pending || state.gameDay.activities >= 3) return null
  if (state.gameDay.activities < 2) {
    return { gameDay: { ...state.gameDay, activities: state.gameDay.activities + 1 } }
  }
  return pending
    ? { gameDay: { ...state.gameDay, activities: 3, pending } }
    : advanceDay(state)
}

function addChapterExplorationReward(state: AppState, inventory: Record<string, number>, result: ExplorationResult) {
  if (!state.progressionEnabled || !state.tutorialCompleted || state.gameDay.day !== 2 || state.chapterOne.phase === 'complete') {
    return { inventory, result, bonusId: null }
  }
  const bonusId = (['star', 'wind'] as const).find(id => (inventory[id] ?? 0) < 1)
  if (!bonusId) return { inventory, result, bonusId: null }
  const material = CRAFTING_MATERIALS.find(item => item.id === bonusId)
  if (!material) throw new Error(`제1장 탐험 재료를 찾을 수 없습니다: ${bonusId}`)
  const existing = result.itemRewards.find(item => item.id === bonusId && item.category === '재료')
  const itemRewards = existing
    ? result.itemRewards.map(item => item === existing ? { ...item, count: item.count + 1 } : item)
    : [...result.itemRewards, { id: bonusId, name: material.name, count: 1,
      iconSrc: `${import.meta.env.BASE_URL}assets/item/it/it_${bonusId}.png`,
      category: '재료' as const, rarity: getRarityByItemId(bonusId, '재료') }]
  return { inventory: { ...inventory, [bonusId]: (inventory[bonusId] ?? 0) + 1 },
    result: { ...result, materials: result.materials + 1, itemRewards }, bonusId }
}

const useAppStore = create<AppState>((set, get) => ({
  progress: 0,
  setProgress: (v) => set({ progress: v }),
  gameDay: initialDay,
  gameDayError: persistedGameState?.gameDay === null
    || (persistedGameState?.gameDay === undefined && persistedGameState?.visitDays === null),
  dayTransition: null,
  dayNews: [],
  advanceGameDay: (expectedDay) => {
    const state = get()
    if (state.gameDayError || state.gameDay.pending || state.dayTransition !== null || state.gameDay.day !== expectedDay) return { ok: false }
    const next = advanceDay(state)
    try { saveTradeState({ ...state, ...next }, state.auction) } catch (error) {
      console.error('다음 날을 저장하지 못했습니다.', error)
      return { ok: false }
    }
    set(next)
    return { ok: true }
  },
  clearDayTransition: (day) => set(state => state.dayTransition === day ? { dayTransition: null, dayNews: [] } : state),
  rowenVisitDay: persistedGameState?.rowenVisitDay ?? null,
  rowenNoticePending: persistedGameState?.rowenNoticePending ?? false,
  ensureGameDay: () => {
    const state = get()
    try {
      const saved = loadPreviousGameStateForSave()
      if (saved.gameDay !== undefined && !parseGameDay(saved.gameDay)) throw new Error('Invalid saved game day')
      if (saved.gameDay === undefined && !parseVisitDays(saved.visitDays)) throw new Error('Invalid saved visit days')
      saveTradeState({ ...state, gameDayError: false }, state.auction)
      set({ gameDayError: false })
    } catch (error) {
      console.error('게임 일차를 저장하지 못했습니다.', error)
      set({ gameDayError: true })
      return { ok: false }
    }
    return { ok: true }
  },
  confirmDayResult: () => {
    const state = get()
    if (state.gameDayError || !state.gameDay.pending) return { ok: false }
    const next = { ...advanceDay(state),
      constellationRun: state.gameDay.pending.kind === 'exploration' && state.constellationRun?.result
        && state.constellationRun.stage === state.gameDay.pending.stage ? null : state.constellationRun }
    try { saveTradeState({ ...state, ...next }, state.auction) } catch (error) {
      console.error('다음 날을 저장하지 못했습니다.', error)
      return { ok: false }
    }
    set(next)
    return { ok: true }
  },
  restoreDayResult: () => {
    const pending = get().gameDay.pending
    if (!pending) {
      const run = get().constellationRun
      if (!run) return false
      set({ screen: `map${run.stage}`, activeHiddenStage: null })
      return true
    }
    if (pending.kind === 'exploration') set({ screen: `map${pending.stage}`, activeHiddenStage: null })
    else if (pending.kind === 'craft') set({
      craftResult: { spiritId: null, craftedItemId: pending.itemId, requestText: '', success: true,
        candidateSpiritIds: [], materialIds: pending.materialIds, resultMode: 'itemCraft' },
      screen: 'craftResult',
    })
    else set({ screen: pending.kind === 'appraisal' ? 'sale' : 'auction', tradeItemId: pending.itemId, tradeOrigin: 'main' })
    return true
  },
  completeExploration: (stage, result, hidden) => {
    const state = get()
    const inventory = { ...state.inventory }
    for (const item of result.itemRewards) {
      if (hidden || item.category === '기타') inventory[item.id] = (inventory[item.id] ?? 0) + item.count
    }
    const reward = addChapterExplorationReward(state, inventory, result)
    const nextDay = completeActivity(state, { kind: 'exploration', stage, result: reward.result })
    if (!nextDay) return { ok: false }
    const experience = calculateExperienceGain(state, hidden ? result.exp : 0)
    const mana = Math.min(state.maxMana, state.mana + (hidden ? result.mana : 0))
    const auction = { ...state.auction, tickets: state.auction.tickets + result.auctionTickets }
    const next = { ...nextDay, inventory: reward.inventory, coins: state.coins + (hidden ? result.gold : 0), mana,
      manaUpdatedAt: mana >= state.maxMana ? null : state.manaUpdatedAt,
      level: experience.level, expInLevel: experience.expInLevel, pendingLevelUp: experience.pendingLevelUp, auction }
    try { saveTradeState({ ...state, ...next }, auction, next.coins, reward.inventory, state.stoneAppraisals, state.exchange,
      state.appraiserConversations, next.pendingLevelUp) } catch (error) {
      console.error('탐험 결과를 저장하지 못했습니다.', error)
      return { ok: false }
    }
    set(next)
    return { ok: true, result: reward.result }
  },
  constellationRun: persistedGameState?.constellationRun ?? null,
  constellationDiscoveries: persistedGameState?.constellationDiscoveries ?? parseConstellationDiscoveries(undefined),
  startConstellation: (stage, eventSnapshot) => {
    const state = get()
    if ((state.constellationRun && !state.constellationRun.result) || state.screen !== `map${stage}` || state.activeHiddenStage !== null
      || state.gameDayError || state.gameDay.pending || state.dayTransition !== null) return { ok: false }
    const region = REGIONS[stage - 1]
    if (!region) return { ok: false }
    try {
      const drops = region.dropTable.filter(drop => CRAFTING_MATERIALS.some(item => item.id === drop.itemId))
      const id = globalThis.crypto?.randomUUID?.()
        ?? `constellation-${Date.now()}-${++constellationRunSequence}-${Math.random().toString(36).slice(2)}`
      const run: ConstellationRun = { id, stage, board: createConstellationBoard(drops), result: null, ...(eventSnapshot && { eventSnapshot }) }
      saveTradeState({ ...state, constellationRun: run }, state.auction)
      set({ constellationRun: run })
      return { ok: true }
    } catch (error) {
      console.error('별자리 탐험을 시작하지 못했습니다.', error)
      return { ok: false }
    }
  },
  completeConstellation: (id, path, baseResult) => {
    const state = get()
    const run = state.constellationRun
    if (!run || run.id !== id) return { ok: false }
    if (run.result) return { ok: true, result: run.result, alreadyCompleted: true }
    if (state.screen !== `map${run.stage}` || state.activeHiddenStage !== null
      || state.dayTransition !== null || !isConstellationPath(path, run.eventSnapshot ? run.board : undefined) || !isExplorationResult(baseResult)
      || baseResult.auctionTickets > 1 || baseResult.mana > 1) return { ok: false }
    const counts = new Map<string, number>()
    for (const cell of path) {
      const material = run.board[cell]
      counts.set(material, (counts.get(material) ?? 0) + 1)
    }
    const materials: ExplorationResult['itemRewards'] = []
    for (const [materialId, count] of counts) {
      const material = CRAFTING_MATERIALS.find(item => item.id === materialId)
      if (!material) return { ok: false }
      materials.push({ id: materialId, name: material.name, count,
        iconSrc: `${import.meta.env.BASE_URL}assets/item/it/it_${materialId}.png`,
        category: '재료', rarity: getRarityByItemId(materialId, '재료') })
    }
    if (run.eventSnapshot) {
      const result: ExplorationResult = { exp: 0, gold: 0, mana: 0, auctionTickets: 0,
        materials: path.length, itemRewards: materials, etcRewards: [] }
      const inventory = { ...state.inventory }
      for (const item of materials) inventory[item.id] = (inventory[item.id] ?? 0) + item.count
      const constellationRun = { ...run, result }
      const constellationDiscoveries = { ...state.constellationDiscoveries, [run.stage]: 1 }
      const explorationProgressByStage = {
        ...state.explorationProgressByStage,
        [run.stage]: recordMaterialDiscoveries(state.explorationProgressByStage[run.stage], materials.map(item => item.id)),
      }
      try {
        saveTradeState({ ...state, inventory, constellationRun, constellationDiscoveries }, state.auction)
      } catch (error) {
        console.error('재료 잇기 보상을 저장하지 못했습니다.', error)
        return { ok: false }
      }
      set({ inventory, constellationRun, constellationDiscoveries, explorationProgressByStage })
      return { ok: true, result, alreadyCompleted: false }
    }
    const baseExplorationResult: ExplorationResult = { ...baseResult, materials: path.length,
      itemRewards: [...materials, ...baseResult.itemRewards.filter(item => item.category === '기타')] }
    const inventory = { ...state.inventory }
    for (const item of baseExplorationResult.itemRewards) inventory[item.id] = (inventory[item.id] ?? 0) + item.count
    const reward = addChapterExplorationReward(state, inventory, baseExplorationResult)
    const result = reward.result
    const nextDay = completeActivity(state, { kind: 'exploration', stage: run.stage, result })
    if (!nextDay) return { ok: false }
    const experience = calculateExperienceGain(state, result.exp)
    const mana = Math.min(state.maxMana, state.mana + result.mana)
    const auction = { ...state.auction, tickets: state.auction.tickets + result.auctionTickets }
    const constellationRun = { ...run, result }
    const constellationDiscoveries = { ...state.constellationDiscoveries,
      [run.stage]: Math.min(REGIONS[run.stage - 1].discoveryTotals.spirit, state.constellationDiscoveries[run.stage] + 1) }
    const explorationProgressByStage = {
      ...state.explorationProgressByStage,
      [run.stage]: recordMaterialDiscoveries(state.explorationProgressByStage[run.stage], result.itemRewards.filter(item => item.category === '재료').map(item => item.id)),
    }
    const next = { ...nextDay, inventory: reward.inventory, coins: state.coins + result.gold, mana,
      manaUpdatedAt: mana >= state.maxMana ? null : state.manaUpdatedAt,
      level: experience.level, expInLevel: experience.expInLevel, pendingLevelUp: experience.pendingLevelUp,
      auction, constellationRun, constellationDiscoveries, explorationProgressByStage }
    try {
      saveTradeState({ ...state, ...next }, auction, next.coins, reward.inventory, state.stoneAppraisals, state.exchange,
        state.appraiserConversations, next.pendingLevelUp)
    } catch (error) {
      console.error('별자리 탐험 보상을 저장하지 못했습니다.', error)
      return { ok: false }
    }
    set(next)
    return { ok: true, result, alreadyCompleted: false }
  },
  clearConstellation: id => {
    const state = get()
    if (!state.constellationRun || state.constellationRun.id !== id || state.gameDay.pending) return { ok: false }
    try { saveTradeState({ ...state, constellationRun: null }, state.auction) } catch (error) {
      console.error('별자리 탐험을 닫지 못했습니다.', error)
      return { ok: false }
    }
    set({ constellationRun: null })
    return { ok: true }
  },
  screen: 'loading',
  bookTab: '전체',
  setBookTab: (tab) => set({ bookTab: tab }),
  setScreen: (s) => set((state) => {
    const unlocks = getStoryUnlocks(state.chapterOne.phase, state.chapterTwo, state.progressionEnabled, state.gameDay.day, state.chapterThree)
    if ((s === 'book' && !unlocks.book) || (s === 'exchange' && !unlocks.exchange)
      || (s === 'sale' && !unlocks.sale) || (s === 'auction' && !unlocks.auction)) {
      console.warn('아직 열리지 않은 화면입니다.', s)
      return state
    }
    return {
      screen: s,
      bookTab: s === 'book' && state.screen !== 'book' && state.screen !== 'spiritDetail' ? '전체' : state.bookTab,
      bagSelectedItemId: s === 'bag' && state.screen !== 'bag' ? null : state.bagSelectedItemId,
      activeHiddenStage: s === 'expedition' ? null : state.activeHiddenStage,
      showLevelUpPopup: state.pendingLevelUp !== null && s !== state.screen && !state.showLevelUpPopup ? true : state.showLevelUpPopup,
    }
  }),
  pendingExpeditionSkipStage: null,
  requestExpeditionSkip: stage => set({ pendingExpeditionSkipStage: stage }),
  clearPendingExpeditionSkip: () => set({ pendingExpeditionSkipStage: null }),
  activeHiddenStage: null,
  setActiveHiddenStage: (stage) => set({ activeHiddenStage: stage }),
  pendingHiddenStageJump: null,
  requestHiddenStageJump: (stage) => set({ pendingHiddenStageJump: stage }),
  clearPendingHiddenStageJump: () => set({ pendingHiddenStageJump: null }),
  hiddenStageFirstClearByRegion: persistedHiddenStageFirstClearByRegion,
  markHiddenStageFirstClear: (regionId) => set((state) => {
    if (!regionId || state.hiddenStageFirstClearByRegion[regionId]) return state
    const next = {
      ...state.hiddenStageFirstClearByRegion,
      [regionId]: true,
    }
    saveHiddenStageFirstClearByRegion(next)
    return { hiddenStageFirstClearByRegion: next }
  }),
  selectedAppraiserId: null,
  selectedRowen: false,
  openAppraiserDetail: (id) => set({ selectedAppraiserId: id, selectedRowen: false, selectedSpiritId: null, screen: 'spiritDetail' }),
  openRowenDetail: () => set({ selectedAppraiserId: null, selectedRowen: true, selectedSpiritId: null, screen: 'spiritDetail' }),
  rowen: persistedGameState?.rowen ?? { visits: {}, request: null, seenAffinity: 0 },
  chapterOne: persistedGameState?.chapterOne ?? createChapterOneState(),
  chapterTwo: persistedGameState?.chapterTwo ?? 'notStarted',
  chapterTwoCraftedItemId: persistedGameState?.chapterTwoCraftedItemId ?? null,
  chapterThree: persistedGameState?.chapterThree ?? 'notStarted',
  chapterThreeCraftedItemId: persistedGameState?.chapterThreeCraftedItemId ?? null,
  chapterFour: persistedGameState?.chapterFour ?? 'notStarted',
  progressionEnabled: initialProgressionEnabled,
  advanceChapterTwo: (phase) => {
    const state = get()
    if (state.chapterOne.phase !== 'complete' || state.chapterTwo !== phase
      || phase === 'complete' || phase === 'craft' || phase === 'exchange') {
      return { ok: false, reason: 'invalidPhase' }
    }
    const next: Record<'notStarted' | 'serena' | 'appraisal' | 'exchangeBriefing', ChapterTwoPhase> = {
      notStarted: 'serena', serena: 'craft', appraisal: 'exchangeBriefing', exchangeBriefing: 'exchange',
    }
    const chapterTwo = next[phase]
    try {
      saveTradeState({ ...state, chapterTwo }, state.auction)
    } catch (error) {
      console.error('제2장 진행 상황을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ chapterTwo })
    return { ok: true }
  },
  advanceChapterThree: (phase) => {
    const state = get()
    if (state.chapterTwo !== 'complete' || state.chapterThree !== phase || phase === 'complete' || phase === 'craft') {
      return { ok: false, reason: 'invalidPhase' }
    }
    const next: Record<'notStarted' | 'edwin' | 'appraisal' | 'auction', ChapterThreePhase> = {
      notStarted: 'edwin', edwin: 'craft', appraisal: 'auction', auction: 'complete',
    }
    const chapterThree = next[phase]
    try {
      saveTradeState({ ...state, chapterThree }, state.auction)
    } catch (error) {
      console.error('제3장 진행 상황을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ chapterThree })
    return { ok: true }
  },
  advanceChapterFour: (phase) => {
    const state = get()
    if (state.chapterThree !== 'complete' || state.chapterFour !== phase || phase === 'complete') {
      return { ok: false, reason: 'invalidPhase' }
    }
    const next: Record<'notStarted' | 'mira' | 'codex', ChapterFourPhase> = {
      notStarted: 'mira', mira: 'codex', codex: 'complete',
    }
    const chapterFour = next[phase]
    try {
      saveTradeState({ ...state, chapterFour }, state.auction)
    } catch (error) {
      console.error('제4장 진행 상황을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ chapterFour })
    return { ok: true }
  },
  mail: persistedGameState?.mail ?? { letters: [] },
  sendLetter: (person, text, giftId) => {
    const state = get()
    const message = text.trim()
    if (!PERSON_IDS.includes(person) || !message || message.length > MAIL_MAX_LENGTH) return { ok: false, reason: 'invalid' }
    if (getAppraiserHeartCount(state.appraiserRelationships[person].affinity) < 1) return { ok: false, reason: 'locked' }
    const today = state.gameDay.date
    const block = mailSendBlock(state.mail, today)
    if (block) return { ok: false, reason: block }
    if (state.coins < MAIL_POSTAGE) return { ok: false, reason: 'insufficientCoins' }
    const gift = giftId ? state.craftedItems[giftId] : undefined
    if (giftId && (!gift || (state.inventory[giftId] ?? 0) < 1
      || (state.auction.active?.status === 'pending' && state.auction.active.itemId === giftId))) return { ok: false, reason: 'invalidGift' }
    const request = parseLetterMaterialRequest(message)
    const materialRequest = request
      ? rollLetterMaterialRequest(request, state.appraiserRelationships[person].affinity)
      : undefined
    const letter = {
      id: `${Date.now()}-${state.mail.letters.length}`, person, text: message, giftName: gift?.name ?? null,
      sentDay: today, arrivalDay: addCalendarDays(today, Math.random() < .5 ? 1 : 2),
      reply: createLetterReply(person, state.appraiserRelationships[person].affinity, message, gift?.name ?? null, materialRequest),
      read: false, ...(materialRequest ? { materialRequest } : {}),
    }
    const mail = { ...state.mail, letters: [...state.mail.letters, letter] }
    const coins = state.coins - MAIL_POSTAGE
    const inventory = giftId ? { ...state.inventory, [giftId]: state.inventory[giftId] - 1 } : state.inventory
    try {
      saveGameStateStrict({ level: state.level, expInLevel: state.expInLevel, coins, inventory,
        mana: state.mana, manaUpdatedAt: state.manaUpdatedAt, mail })
    } catch (error) {
      console.error('편지를 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ coins, inventory, mail })
    return { ok: true }
  },
  readLetter: (id) => {
    const state = get()
    const letter = state.mail.letters.find(entry => entry.id === id)
    if (!letter || letter.arrivalDay > state.gameDay.date) return { ok: false, reason: 'invalid' }
    if (letter.read) return { ok: true }
    const mail = { ...state.mail, letters: state.mail.letters.map(entry => entry.id === id ? { ...entry, read: true } : entry) }
    const relationship = state.appraiserRelationships[letter.person]
    const affinity = Math.min(Number.MAX_SAFE_INTEGER, Number((relationship.affinity + MAIL_AFFINITY).toFixed(2)))
    const appraiserRelationships = { ...state.appraiserRelationships,
      [letter.person]: { ...relationship, affinity, stage: getRelationshipStage(affinity).id } }
    try {
      saveGameStateStrict({ level: state.level, expInLevel: state.expInLevel, coins: state.coins,
        inventory: state.inventory, mana: state.mana, manaUpdatedAt: state.manaUpdatedAt,
        mail, appraiserRelationships, appraiserRelationshipsVersion: 2 })
    } catch (error) {
      console.error('답장을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ mail, appraiserRelationships })
    return { ok: true }
  },
  claimLetterMaterial: (id) => {
    const state = get()
    const letter = state.mail.letters.find(entry => entry.id === id)
    const request = letter?.materialRequest
    if (!letter || letter.arrivalDay > state.gameDay.date || !letter.read || !request || !request.accepted || request.claimed) {
      return { ok: false, reason: 'invalid' }
    }
    const count = (state.inventory[request.materialId] ?? 0) + request.amount
    if (!Number.isSafeInteger(count)) return { ok: false, reason: 'inventoryFull' }
    const inventory = { ...state.inventory, [request.materialId]: count }
    const mail = { ...state.mail, letters: state.mail.letters.map(entry => entry.id === id
      ? { ...entry, materialRequest: { ...request, claimed: true } } : entry) }
    try {
      saveGameStateStrict({ level: state.level, expInLevel: state.expInLevel, coins: state.coins,
        inventory, mana: state.mana, manaUpdatedAt: state.manaUpdatedAt, mail })
    } catch (error) {
      console.error('편지에 동봉된 재료를 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ inventory, mail })
    return { ok: true, materialId: request.materialId, amount: request.amount }
  },
  claimPersonGift: (id) => {
    const state = get()
    const gift = state.mail.gifts?.find(entry => entry.id === id)
    if (!gift || gift.claimed || gift.date > state.gameDay.date) return { ok: false, reason: 'invalid' }
    if (gift.reward.kind === 'mana' && state.mana >= state.maxMana) return { ok: false, reason: 'manaFull' }
    const reward = gift.reward
    const mail = { ...state.mail, gifts: state.mail.gifts?.map(entry => entry.id === id
      ? { ...entry, claimed: true, visitPending: false } : entry) }
    const inventory = reward.kind === 'material'
      ? { ...state.inventory, [reward.materialId]: (state.inventory[reward.materialId] ?? 0) + reward.amount } : state.inventory
    const coins = state.coins + (reward.kind === 'gold' ? reward.amount : 0)
    const mana = state.mana + (reward.kind === 'mana' ? reward.amount : 0)
    const manaUpdatedAt = mana >= state.maxMana ? null : state.manaUpdatedAt
    const auction = reward.kind === 'auctionTicket'
      ? { ...state.auction, tickets: state.auction.tickets + reward.amount } : state.auction
    try {
      saveTradeState({ ...state, mail, inventory, coins, mana, manaUpdatedAt }, auction, coins, inventory,
        state.stoneAppraisals, state.exchange, state.appraiserConversations)
    } catch (error) {
      console.error('인물 선물을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    if (reward.kind === 'mana') saveMana(mana, manaUpdatedAt)
    set({ mail, inventory, coins, mana, manaUpdatedAt, auction })
    return { ok: true }
  },
  dismissPersonGiftVisit: (id) => {
    const state = get()
    const gift = state.mail.gifts?.find(entry => entry.id === id)
    if (!gift || !gift.visitPending) return { ok: true }
    const mail = { ...state.mail, gifts: state.mail.gifts?.map(entry => entry.id === id ? { ...entry, visitPending: false } : entry) }
    try { saveTradeState({ ...state, mail }, state.auction) } catch (error) {
      console.error('인물 방문을 저장하지 못했습니다.', error)
      return { ok: false }
    }
    set({ mail })
    return { ok: true }
  },
  tryRowenVisit: () => {
    const state = get()
    if (state.rowenVisitDay === state.gameDay.date) return { ok: true, appeared: false }
    const rowen = rollDailyRowen(state)
    const rowenVisitDay = state.gameDay.date
    const appeared = (!state.rowen.request && Boolean(rowen.request)) || (!state.rowen.gift && Boolean(rowen.gift))
    const rowenNoticePending = state.rowenNoticePending || appeared
    try {
      saveTradeState({ ...state, rowen, rowenVisitDay, rowenNoticePending }, state.auction)
    } catch (error) {
      console.error('로웬 방문을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ rowen, rowenVisitDay, rowenNoticePending })
    return { ok: true, appeared }
  },
  acknowledgeRowenVisit: () => {
    const state = get()
    if (!state.rowenNoticePending) return { ok: true }
    try { saveTradeState({ ...state, rowenNoticePending: false }, state.auction) } catch (error) {
      console.error('로웬 방문 알림을 저장하지 못했습니다.', error)
      return { ok: false }
    }
    set({ rowenNoticePending: false })
    return { ok: true }
  },
  markRowenMet: () => {
    const state = get()
    if (state.rowen.met) return { ok: true }
    const rowen = { ...state.rowen, met: true }
    try { saveTradeState({ ...state, rowen }, state.auction) } catch (error) {
      console.error('로웬과의 만남을 저장하지 못했습니다.', error)
      return { ok: false }
    }
    set({ rowen })
    return { ok: true }
  },
  startChapterOne: () => {
    const state = get()
    if (state.chapterOne.phase !== 'notStarted') return { ok: true }
    const chapterOne = { ...state.chapterOne, phase: 'welcome' as const }
    const rowen = { ...state.rowen, met: true }
    try {
      saveTradeState({ ...state, chapterOne, rowen }, state.auction)
    } catch (error) {
      console.error('제1장 시작을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ chapterOne, rowen })
    return { ok: true }
  },
  beginChapterOneRequest: () => {
    const state = get()
    if (state.chapterOne.phase !== 'welcome') return { ok: false, reason: 'invalidPhase' }
    const chapterOne = { ...state.chapterOne, phase: 'request' as const }
    try {
      saveTradeState({ ...state, chapterOne }, state.auction)
    } catch (error) {
      console.error('제1장 재료 부탁을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ chapterOne })
    return { ok: true }
  },
  completeChapterOneIntroRequest: () => {
    const state = get()
    if (state.chapterOne.phase !== 'request') return { ok: false, reason: 'invalidPhase' }
    const { materialId, amount } = CHAPTER_ONE_FIRST_REQUEST
    if ((state.inventory[materialId] ?? 0) < amount) return { ok: false, reason: 'insufficientMaterial' }
    const waitUntilDay = state.gameDay.day + 1
    if (!Number.isSafeInteger(waitUntilDay)) return { ok: false, reason: 'invalidPhase' }
    const inventory = { ...state.inventory, [materialId]: state.inventory[materialId] - amount }
    const coins = state.coins + ROWEN_MATERIAL_REWARD
    const chapterOne = { ...state.chapterOne, phase: 'waiting' as const, waitUntilDay }
    const relationship = state.appraiserRelationships.rowen
    const affinity = Math.min(Number.MAX_SAFE_INTEGER, Number((relationship.affinity + ROWEN_REQUEST_AFFINITY).toFixed(2)))
    const appraiserRelationships = {
      ...state.appraiserRelationships,
      rowen: { ...relationship, affinity, stage: getRelationshipStage(affinity).id },
    }
    try {
      saveTradeState({ ...state, inventory, coins, chapterOne, appraiserRelationships }, state.auction)
    } catch (error) {
      console.error('제1장 재료 전달을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ inventory, coins, chapterOne, appraiserRelationships })
    return { ok: true }
  },
  acceptChapterOneLetter: () => {
    const state = get()
    if (state.chapterOne.phase !== 'intro') return { ok: false, reason: 'invalidPhase' }
    const chapterOne = { ...state.chapterOne, phase: 'clues' as const }
    try {
      saveTradeState({ ...state, chapterOne }, state.auction)
    } catch (error) {
      console.error('제1장 편지 확인을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ chapterOne })
    return { ok: true }
  },
  askChapterOneAppraiser: (appraiser) => {
    const state = get()
    if (state.chapterOne.phase !== 'clues') return { ok: false, reason: 'invalidPhase' }
    if (appraiser === 'edwin' && !state.chapterOne.serenaClue && !state.chapterOne.edwinClue) return { ok: false, reason: 'serenaFirst' }
    const chapterOne = {
      ...state.chapterOne,
      ...(appraiser === 'serena' ? { serenaClue: true } : { edwinClue: true }),
    }
    if (chapterOne.serenaClue && chapterOne.edwinClue) chapterOne.phase = 'craft'
    try {
      saveTradeState({ ...state, chapterOne }, state.auction)
    } catch (error) {
      console.error('제1장 감정사 단서를 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ chapterOne })
    return { ok: true, phase: chapterOne.phase }
  },
  completeRowenRequest: (itemId) => {
    const state = get()
    const request = state.rowen.request
    if (!request) return { ok: false, reason: 'invalidItem' }
    const materialRequest = 'materialId' in request
    const item = state.craftedItems[itemId]
    const amount = materialRequest ? request.amount : 1
    if ((state.inventory[itemId] ?? 0) < amount || (materialRequest
      ? itemId !== request.materialId
      : !item || (item.frame ?? 'classic') !== request.frame
        || (state.auction.active?.status === 'pending' && state.auction.active.itemId === itemId))) {
      return { ok: false, reason: 'invalidItem' }
    }
    const inventory = { ...state.inventory, [itemId]: state.inventory[itemId] - amount }
    const coins = state.coins + (materialRequest ? ROWEN_MATERIAL_REWARD : ROWEN_REWARD)
    const rowen: RowenState = { ...state.rowen, request: null }
    const relationship = state.appraiserRelationships.rowen
    const affinity = Math.min(Number.MAX_SAFE_INTEGER, Number((relationship.affinity + ROWEN_REQUEST_AFFINITY).toFixed(2)))
    const appraiserRelationships = { ...state.appraiserRelationships,
      rowen: { ...relationship, affinity, stage: getRelationshipStage(affinity).id } }
    try {
      saveGameStateStrict({ level: state.level, expInLevel: state.expInLevel, coins,
        inventory, mana: state.mana, manaUpdatedAt: state.manaUpdatedAt, rowen,
        appraiserRelationships, appraiserRelationshipsVersion: 2 })
    } catch (error) {
      console.error('로웬 의뢰 완료를 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ inventory, coins, rowen, appraiserRelationships })
    return { ok: true }
  },
  completeChapterOneDelivery: () => {
    const state = get()
    const itemId = state.chapterOne.craftedItemId
    const item = itemId ? state.craftedItems[itemId] : undefined
    if (state.chapterOne.phase !== 'delivery' || !itemId || !item || !isChapterOneDeliveryStone(item)
      || (state.inventory[itemId] ?? 0) < 1
      || (state.auction.active?.status === 'pending' && state.auction.active.itemId === itemId)) {
      return { ok: false, reason: 'invalidItem' }
    }
    const inventory = { ...state.inventory, [itemId]: state.inventory[itemId] - 1 }
    const chapterOne = { ...state.chapterOne, phase: 'complete' as const }
    const rowen = { ...state.rowen, met: true }
    const relationship = state.appraiserRelationships.rowen
    const affinity = Math.min(Number.MAX_SAFE_INTEGER, Number((relationship.affinity + ROWEN_REQUEST_AFFINITY).toFixed(2)))
    const appraiserRelationships = {
      ...state.appraiserRelationships,
      rowen: { ...relationship, affinity, stage: getRelationshipStage(affinity).id },
    }
    try {
      saveTradeState({ ...state, inventory, chapterOne, rowen, appraiserRelationships }, state.auction)
    } catch (error) {
      console.error('제1장 마법석 전달을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ inventory, chapterOne, rowen, appraiserRelationships })
    return { ok: true }
  },
  claimRowenGift: () => {
    const state = get()
    const gift = state.rowen.gift
    if (!gift) return { ok: false, reason: 'noGift' }
    const { gift: _gift, ...rowen } = state.rowen
    const inventory = gift.kind === 'material'
      ? { ...state.inventory, [gift.materialId]: (state.inventory[gift.materialId] ?? 0) + gift.amount }
      : state.inventory
    const auction = gift.kind === 'auctionTicket'
      ? { ...state.auction, tickets: state.auction.tickets + gift.amount } : state.auction
    try {
      saveTradeState({ ...state, rowen, inventory, rowenNoticePending: false }, auction)
    } catch (error) {
      console.error('로웬의 선물을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ rowen, inventory, auction, rowenNoticePending: false })
    return { ok: true }
  },
  selectedSpiritId: null,
  openSpiritDetail: (id) => set({ selectedSpiritId: id, selectedAppraiserId: null, selectedRowen: false, screen: 'spiritDetail' }),
  discoveredSpiritIds: persistedDiscoveredSpiritIds,
  markSpiritDiscovered: (id) => {
    const current = get().discoveredSpiritIds
    if (current.includes(id)) return false
    const next = [...current, id]
    saveDiscoveredSpiritIds(next)
    set({ discoveredSpiritIds: next })
    return true
  },
  seenDiscoveredSpiritCount: initialNotificationSeenState.seenDiscoveredSpiritCount,
  seenOwnedItemTypeCount: initialNotificationSeenState.seenOwnedItemTypeCount,
  seenUnlockedStageCount: initialNotificationSeenState.seenUnlockedStageCount,
  seenDiscoveredSpiritIds: initialNotificationSeenState.seenDiscoveredSpiritIds,
  seenOwnedItemIds: initialNotificationSeenState.seenOwnedItemIds,
  seenAuctionItemIds: persistedGameState?.seenAuctionItemIds ?? [],
  acknowledgeAuctionNotifications: () => {
    const state = get()
    const seenAuctionItemIds = getOwnedTradeStones(state.craftedItems, state.inventory).map(([id]) => id)
    if (seenAuctionItemIds.length === state.seenAuctionItemIds.length
      && seenAuctionItemIds.every(id => state.seenAuctionItemIds.includes(id))) return { ok: true }
    try { saveTradeState({ ...state, seenAuctionItemIds }, state.auction) } catch (error) {
      console.error('경매 알림 확인을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ seenAuctionItemIds })
    return { ok: true }
  },
  acknowledgeBookNotifications: () => set((state) => {
    const nextSeenDiscoveredSpiritCount = state.discoveredSpiritIds.length
    const nextSeenDiscoveredSpiritIds = [...state.discoveredSpiritIds]
    if (
      nextSeenDiscoveredSpiritCount === state.seenDiscoveredSpiritCount
      && nextSeenDiscoveredSpiritIds.length === state.seenDiscoveredSpiritIds.length
    ) return state
    const nextSeenState = {
      seenDiscoveredSpiritCount: nextSeenDiscoveredSpiritCount,
      seenOwnedItemTypeCount: state.seenOwnedItemTypeCount,
      seenUnlockedStageCount: state.seenUnlockedStageCount,
      seenDiscoveredSpiritIds: nextSeenDiscoveredSpiritIds,
      seenOwnedItemIds: state.seenOwnedItemIds,
    }
    saveNotificationSeenState(nextSeenState)
    return nextSeenState
  }),
  acknowledgeBagNotifications: () => set((state) => {
    const nextSeenOwnedItemTypeCount = countOwnedItemType(state.inventory, state.craftedItems)
    const nextSeenOwnedItemIds = getOwnedItemIds(state.inventory, state.craftedItems)
    if (
      nextSeenOwnedItemTypeCount === state.seenOwnedItemTypeCount
      && nextSeenOwnedItemIds.length === state.seenOwnedItemIds.length
    ) return state
    const nextSeenState = {
      seenDiscoveredSpiritCount: state.seenDiscoveredSpiritCount,
      seenOwnedItemTypeCount: nextSeenOwnedItemTypeCount,
      seenUnlockedStageCount: state.seenUnlockedStageCount,
      seenDiscoveredSpiritIds: state.seenDiscoveredSpiritIds,
      seenOwnedItemIds: nextSeenOwnedItemIds,
    }
    saveNotificationSeenState(nextSeenState)
    return nextSeenState
  }),
  acknowledgeExpeditionMapUnlockNotifications: () => set((state) => {
    const nextSeenUnlockedStageCount = getUnlockedStageCount(state.level, state.chapterOne.phase === 'complete')
    if (nextSeenUnlockedStageCount === state.seenUnlockedStageCount) return state
    const nextSeenState = {
      seenDiscoveredSpiritCount: state.seenDiscoveredSpiritCount,
      seenOwnedItemTypeCount: state.seenOwnedItemTypeCount,
      seenUnlockedStageCount: nextSeenUnlockedStageCount,
      seenDiscoveredSpiritIds: state.seenDiscoveredSpiritIds,
      seenOwnedItemIds: state.seenOwnedItemIds,
    }
    saveNotificationSeenState(nextSeenState)
    return nextSeenState
  }),
  craftResult: null,
  openCraftResult: (payload) => set({ craftResult: payload, screen: 'craftResult' }),
  clearCraftResult: () => set({ craftResult: null }),
  pendingLevelUp: persistedGameState?.pendingLevelUp ?? null,
  showLevelUpPopup: false,
  showPendingLevelUp: () => set(state => state.pendingLevelUp ? { showLevelUpPopup: true } : state),
  dismissLevelUpPopup: () => {
    const state = get()
    try { saveTradeState(state, state.auction, state.coins, state.inventory, state.stoneAppraisals, state.exchange, undefined, null) } catch (error) {
      console.error('레벨업 알림을 저장하지 못했습니다.', error)
      return
    }
    set({ pendingLevelUp: null, showLevelUpPopup: false })
  },
  claimPendingLevelUpRewards: () => {
    const state = get()
    const pending = state.pendingLevelUp
    if (!pending) return { ok: true }
    const coins = state.coins + pending.rewards.gold
    const mana = Math.min(MAX_MANA, state.mana + pending.rewards.mana)
    const manaUpdatedAt = mana >= MAX_MANA ? null : state.manaUpdatedAt
    try {
      saveTradeState({ ...state, mana, manaUpdatedAt }, state.auction, coins, state.inventory, state.stoneAppraisals, state.exchange, undefined, null)
    } catch (error) {
      console.error('레벨업 보상을 저장하지 못했습니다.', error)
      return { ok: false }
    }
    saveMana(mana, manaUpdatedAt)
    set({ coins, mana, manaUpdatedAt, pendingLevelUp: null, showLevelUpPopup: false })
    return { ok: true }
  },
  level: persistedGameState?.level ?? INITIAL_LEVEL,
  setLevel: (n) => {
    const nextLevel = Math.max(1, Math.floor(n))
    set((state) => ({
      level: nextLevel,
      expInLevel: state.level === nextLevel ? state.expInLevel : 0,
    }))
    saveGameState({
      level: get().level,
      expInLevel: get().expInLevel,
      coins: get().coins,
      inventory: get().inventory,
      mana: get().mana,
      manaUpdatedAt: get().manaUpdatedAt,
    })
  },
  expInLevel: persistedGameState?.expInLevel ?? 0,
  setExpInLevel: (n) => {
    set({ expInLevel: Math.max(0, Math.floor(n)) })
    saveGameState({
      level: get().level,
      expInLevel: get().expInLevel,
      coins: get().coins,
      inventory: get().inventory,
      mana: get().mana,
      manaUpdatedAt: get().manaUpdatedAt,
    })
  },
  explorationProgressByStage: createInitialExplorationProgressByStage(),
  markExplorationDiscovery: (stage, kind, materialId) => set((state) => {
    const currentStage = state.explorationProgressByStage[stage]
    if (kind === 'material') {
      if (!materialId || !CRAFTING_MATERIALS.some(material => material.id === materialId)) {
        console.warn('탐색 재료 발견 기록이 올바르지 않습니다.', materialId)
        return state
      }
      const nextStage = recordMaterialDiscoveries(currentStage, [materialId])
      if (nextStage === currentStage) return state
      return {
        explorationProgressByStage: { ...state.explorationProgressByStage, [stage]: nextStage },
      }
    }
    const key = kind === 'spirit'
      ? 'spiritDiscovered'
      : kind === 'regional'
        ? 'regionalEventDiscovered'
        : kind === 'treasure'
          ? 'treasureDiscovered'
          : 'merchantDiscovered'
    return {
      explorationProgressByStage: {
        ...state.explorationProgressByStage,
        [stage]: {
          ...currentStage,
          [key]: currentStage[key] + 1,
        },
      },
    }
  }),
  completeExpeditionSkip: (stage, rewards, result) => {
    const state = get()
    const displayResult: ExplorationResult = result ?? {
      ...rewards, materials: 0, etcRewards: [], itemRewards: [],
    }
    const trace = TRACE_ITEM_BY_STAGE[stage]
    if (state.screen !== `map${stage}` || state.activeHiddenStage !== null) return { ok: false, reason: 'invalidPhase' }
    if ((state.inventory[trace] ?? 0) < EXPEDITION_SKIP_TRACE_COST) return { ok: false, reason: 'insufficientTraces' }
    const isAmount = (value: number) => Number.isSafeInteger(value) && value >= 0
    if (![rewards.exp, rewards.gold, rewards.mana, rewards.auctionTickets].every(isAmount)
      || rewards.auctionTickets > 1 || rewards.mana > 1
      || rewards.items.some(item => !isAmount(item.count) || !ITEMS.some(def => def.id === item.id))) {
      return { ok: false, reason: 'invalidRewards' }
    }
    const inventory = { ...state.inventory, [trace]: state.inventory[trace] - EXPEDITION_SKIP_TRACE_COST }
    for (const item of rewards.items) inventory[item.id] = (inventory[item.id] ?? 0) + item.count
    const reward = addChapterExplorationReward(state, inventory, displayResult)
    const dayUpdate = completeActivity(state, { kind: 'exploration', stage, result: reward.result })
    if (!dayUpdate) return { ok: false, reason: 'invalidPhase' }
    const experience = calculateExperienceGain(state, rewards.exp)
    const mana = Math.min(state.maxMana, state.mana + rewards.mana)
    const manaUpdatedAt = mana >= state.maxMana ? null : state.manaUpdatedAt
    const auction = { ...state.auction, tickets: state.auction.tickets + rewards.auctionTickets }
    const next = { ...dayUpdate, inventory: reward.inventory, coins: state.coins + rewards.gold, mana, manaUpdatedAt,
      level: experience.level, expInLevel: experience.expInLevel, pendingLevelUp: experience.pendingLevelUp, auction }
    try {
      saveTradeState({ ...state, ...next }, auction, next.coins, reward.inventory, state.stoneAppraisals, state.exchange,
        state.appraiserConversations, next.pendingLevelUp)
    } catch (error) {
      console.error('탐험 스킵 보상을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set(next)
    return reward.bonusId ? { ok: true, result: reward.result } : { ok: true }
  },
  gainExp: (delta) => {
    const amount = Math.max(0, Math.floor(delta))
    if (amount <= 0) return null
    let levelUpInfo: PendingLevelUp | null = null
    set((state) => {
      const { level, expInLevel, pendingLevelUp, leveledUp } = calculateExperienceGain(state, amount)
      if (!leveledUp) return { level, expInLevel }
      levelUpInfo = pendingLevelUp
      const nextState = {
        level, expInLevel, pendingLevelUp,
      }
      saveGameState({
        level: nextState.level,
        expInLevel: nextState.expInLevel,
        pendingLevelUp: nextState.pendingLevelUp,
        coins: state.coins,
        inventory: state.inventory,
        mana: state.mana,
        manaUpdatedAt: state.manaUpdatedAt,
      })
      return nextState
    })
    return levelUpInfo
  },
  mana: (() => {
    const loaded = loadMana()
    // Conversation rewards and their daily limit are saved together in the game state.
    return persistedGameState?.appraiserConversations
      ? persistedGameState.mana : loaded?.mana ?? (persistedGameState?.mana ?? INITIAL_MANA)
  })(),
  maxMana: MAX_MANA,
  manaRegenMs: MANA_REGEN_MS,
  manaUpdatedAt: (() => {
    const loaded = loadMana()
    return persistedGameState?.appraiserConversations
      ? persistedGameState.manaUpdatedAt : loaded?.manaUpdatedAt ?? (persistedGameState?.manaUpdatedAt ?? null)
  })(),
  addMana: (n = 0) => {
    const amount = Math.max(0, Math.floor(n))
    if (amount <= 0) return
    const st = get()
    const nextMana = Math.min(st.maxMana, st.mana + amount)
    const nextManaUpdatedAt = nextMana >= st.maxMana ? null : st.manaUpdatedAt
    saveMana(nextMana, nextManaUpdatedAt)
    set({ mana: nextMana, manaUpdatedAt: nextManaUpdatedAt })
    saveGameState({
      level: get().level,
      expInLevel: get().expInLevel,
      coins: get().coins,
      inventory: get().inventory,
      mana: get().mana,
      manaUpdatedAt: get().manaUpdatedAt,
    })
  },
  spendMana: (n = MANA_PER_EXPLORE) => {
    const st = get()
    if (st.mana < n) return false
    const now = Date.now()
    const wasMax = st.mana === st.maxMana
    const mana = st.mana - n
    const manaUpdatedAt = wasMax ? now + st.manaRegenMs : st.manaUpdatedAt
    saveMana(mana, manaUpdatedAt ?? null)
    set({ mana, manaUpdatedAt: manaUpdatedAt ?? null })
    saveGameState({
      level: get().level,
      expInLevel: get().expInLevel,
      coins: get().coins,
      inventory: get().inventory,
      mana: get().mana,
      manaUpdatedAt: get().manaUpdatedAt,
    })
    return true
  },
  recomputeMana: () => {
    const st = get()
    if (st.mana >= st.maxMana || !st.manaUpdatedAt) return
    const now = Date.now()
    if (now < st.manaUpdatedAt) return
    const elapsed = now - st.manaUpdatedAt
    const gained = Math.floor(elapsed / st.manaRegenMs) + 1
    const nextMana = Math.min(st.maxMana, st.mana + gained)
    const stillMissing = st.maxMana - nextMana
    const manaUpdatedAt = stillMissing > 0 ? st.manaUpdatedAt + gained * st.manaRegenMs : null
    saveMana(nextMana, manaUpdatedAt)
    set({ mana: nextMana, manaUpdatedAt })
    saveGameState({
      level: get().level,
      expInLevel: get().expInLevel,
      coins: get().coins,
      inventory: get().inventory,
      mana: get().mana,
      manaUpdatedAt: get().manaUpdatedAt,
    })
  },
  coins: persistedGameState?.coins ?? INITIAL_COINS,
  addCoins: (delta = 0) => {
    set((st) => ({ coins: Math.max(0, st.coins + Math.max(0, Math.floor(delta))) }))
    saveGameState({
      level: get().level,
      expInLevel: get().expInLevel,
      coins: get().coins,
      inventory: get().inventory,
      mana: get().mana,
      manaUpdatedAt: get().manaUpdatedAt,
    })
  },
  spendCoins: (delta = 0) => {
    const amount = Math.max(0, Math.floor(delta))
    const current = get().coins
    const spent = Math.min(current, amount)
    set({ coins: current - spent })
    saveGameState({
      level: get().level,
      expInLevel: get().expInLevel,
      coins: get().coins,
      inventory: get().inventory,
      mana: get().mana,
      manaUpdatedAt: get().manaUpdatedAt,
    })
    return spent
  },
  exchange: initialExchangeState,
  exchangePersisted: persistedGameState?.exchange === initialExchangeState,
  ensureExchangeCycle: () => {
    const state = get()
    const next = ensureExchangeStateFresh(state.exchange)
    if (next === state.exchange && state.exchangePersisted) return { ok: true }
    try { saveTradeState(state, state.auction, state.coins, state.inventory, state.stoneAppraisals, next) } catch (error) {
      console.error('교환소 목록을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ exchange: next, exchangePersisted: true })
    return { ok: true }
  },
  refreshExchangeOffers: () => {
    const previousCycle = get().exchange.cycleStartedAt
    const ready = get().ensureExchangeCycle()
    if (!ready.ok) return ready
    const state = get()
    const { exchange: current, coins } = state
    if (current.cycleStartedAt !== previousCycle) return { ok: true, cost: 0 }
    if (current.refreshUsedCount >= EXCHANGE_MAX_REFRESH_PER_CYCLE) {
      return { ok: false, reason: 'limitReached' }
    }
    const refreshCost = EXCHANGE_REFRESH_COSTS[current.refreshUsedCount]
    if (coins < refreshCost) {
      return { ok: false, reason: 'insufficientCoins', cost: refreshCost }
    }
    const next: ExchangeState = {
      ...current,
      refreshUsedCount: current.refreshUsedCount + 1,
      offers: generateExchangeOffers(),
    }
    try { saveTradeState(state, state.auction, coins - refreshCost, state.inventory, state.stoneAppraisals, next) } catch (error) {
      console.error('교환소 새로고침을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ exchange: next, coins: coins - refreshCost, exchangePersisted: true })
    return { ok: true, cost: refreshCost }
  },
  buyExchangeOffer: (offerId) => {
    const previousCycle = get().exchange.cycleStartedAt
    const ready = get().ensureExchangeCycle()
    if (!ready.ok) return ready
    const state = get()
    const { exchange: current, coins } = state
    if (current.cycleStartedAt !== previousCycle) return { ok: false, reason: 'notFound' }
    const target = current.offers.find((offer) => offer.id === offerId)
    if (!target) return { ok: false, reason: 'notFound' }
    if (target.purchased) return { ok: false, reason: 'alreadyPurchased' }
    if (coins < target.costCoins) return { ok: false, reason: 'insufficientCoins' }

    const inventory = target.kind === 'material'
      ? { ...state.inventory, [target.receiveItemId]: (state.inventory[target.receiveItemId] ?? 0) + target.receiveAmount }
      : state.inventory
    const auction = target.kind === 'auctionTicket'
      ? { ...state.auction, tickets: state.auction.tickets + target.receiveAmount }
      : state.auction

    const next: ExchangeState = {
      ...current,
      offers: current.offers.map((offer) => (
        offer.id === offerId
          ? { ...offer, purchased: true }
          : offer
      )),
    }
    try { saveTradeState(state, auction, coins - target.costCoins, inventory, state.stoneAppraisals, next) } catch (error) {
      console.error('교환소 구매를 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ exchange: next, coins: coins - target.costCoins, inventory, auction, exchangePersisted: true,
      ticketRewardQueue: target.kind === 'auctionTicket'
        ? [...state.ticketRewardQueue, ticketReward(target.receiveAmount)] : state.ticketRewardQueue })
    return { ok: true }
  },
  barter: persistedGameState?.barter ?? null,
  ensureBarter: () => {
    const state = get()
    const today = state.gameDay.date
    if (state.barter?.day === today) return { ok: true }
    const barter: BarterState = {
      day: today, offer: pickBarterOffer(), completed: false,
      refreshTickets: state.barter?.refreshTickets ?? 0,
    }
    try { saveTradeState({ ...state, barter }, state.auction) } catch (error) {
      console.error('교환소 제안을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ barter })
    return { ok: true }
  },
  completeBarter: (offerId, selection, expectedDay) => {
    const before = get().barter
    const ready = get().ensureBarter()
    if (!ready.ok) return ready
    const state = get()
    const current = state.barter
    if (!current || current !== before || (expectedDay !== undefined && current.day !== expectedDay)) return { ok: false, reason: 'changed' }
    if (current.completed) return { ok: false, reason: 'completed' }
    const total = getBarterSelectionValue(selection, state.inventory, state.craftedItems, state.stoneAppraisals, state.auction)
    if (total === null) return { ok: false, reason: 'invalid' }
    const randomProposal = getBarterProposal(current.offer, total, selection)
    const proposal = randomProposal?.id === offerId ? randomProposal : null
    if (!proposal) return { ok: false, reason: randomProposal ? 'changed' : 'insufficient' }
    const inventory = { ...state.inventory }
    for (const [id, count] of Object.entries(selection)) {
      inventory[id] -= count
    }
    const auction = proposal.kind === 'auctionTicket'
      ? { ...state.auction, tickets: state.auction.tickets + proposal.amount } : state.auction
    if (proposal.kind === 'material' && proposal.itemId) {
      inventory[proposal.itemId] = (inventory[proposal.itemId] ?? 0) + proposal.amount
      if (!Number.isSafeInteger(inventory[proposal.itemId])) return { ok: false, reason: 'invalid' }
    }
    const completedBarter: BarterState = { ...current, completed: true }
    const storyStoneId = state.chapterTwoCraftedItemId
    const chapterTwo = state.chapterTwo === 'exchange' && storyStoneId
      && selection[storyStoneId] > 0 && state.stoneAppraisals[storyStoneId]?.status === 'completed'
      ? 'complete' : state.chapterTwo
    if (!Number.isSafeInteger(auction.tickets)) return { ok: false, reason: 'invalid' }
    const dayUpdate = completeActivity({ ...state, barter: completedBarter }, null)
    if (!dayUpdate) return { ok: false, reason: 'changed' }
    const barter = 'barter' in dayUpdate ? dayUpdate.barter : completedBarter
    try { saveTradeState({ ...state, ...dayUpdate, barter, chapterTwo }, auction, state.coins, inventory) } catch (error) {
      console.error('물물교환을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ ...dayUpdate, inventory, auction, barter, chapterTwo,
      ticketRewardQueue: proposal.kind === 'auctionTicket'
        ? [...state.ticketRewardQueue, ticketReward(proposal.amount)] : state.ticketRewardQueue })
    return { ok: true }
  },
  appraiserConversations: persistedGameState?.appraiserConversations ?? emptyAppraiserConversations(initialDay.date),
  talkToAppraiser: (buyer) => {
    const state = get()
    const today = state.gameDay.date
    const current = state.appraiserConversations.dayKey === today
      ? state.appraiserConversations : emptyAppraiserConversations(today)
    const count = current.counts[buyer] ?? 0
    if (count >= APPRAISER_CONVERSATION_DAILY_LIMIT) return { ok: false, reason: 'limit' }
    if (state.coins < APPRAISER_CONVERSATION_COST) return { ok: false, reason: 'insufficientCoins' }

    const lines = getPersonConversationLines(buyer, getRelationshipStage(state.appraiserRelationships[buyer].affinity).id)
    const used = current.usedLines[buyer] ?? []
    const available = lines.map((_, index) => index).filter(index => !used.includes(index))
    const pool = available.length ? available : lines.map((_, index) => index)
    const lineIndex = pool[Math.floor(Math.random() * pool.length)]
    const appraiserConversations: AppraiserConversations = {
      dayKey: today,
      counts: { ...current.counts, [buyer]: count + 1 },
      usedLines: { ...current.usedLines, [buyer]: [...new Set([...used, lineIndex])] },
    }
    const relationship = state.appraiserRelationships[buyer]
    const increase = APPRAISER_RELATIONSHIP_SETTINGS.conversationAffinity
    const affinity = Math.min(Number.MAX_SAFE_INTEGER, Number((relationship.affinity + increase).toFixed(2)))
    const appraiserRelationships = {
      ...state.appraiserRelationships,
      [buyer]: { ...relationship, affinity, stage: getRelationshipStage(affinity).id },
    }
    const next = {
      coins: state.coins - APPRAISER_CONVERSATION_COST,
      appraiserConversations, appraiserRelationships,
    }
    try {
      saveTradeState({ ...state, ...next }, state.auction, next.coins, state.inventory, state.stoneAppraisals, state.exchange, appraiserConversations, state.pendingLevelUp)
    } catch (error) {
      console.error('인물 대화를 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set(next)
    return { ok: true, line: lines[lineIndex], cost: APPRAISER_CONVERSATION_COST, remaining: APPRAISER_CONVERSATION_DAILY_LIMIT - count - 1 }
  },
  spiritCommunicationRewards: initialSpiritCommunicationRewards,
  claimSpiritCommunicationReward: (spiritId, talkedLineIndex) => {
    const normalizedSpiritId = String(spiritId ?? '').trim()
    if (!normalizedSpiritId) {
      return {
        granted: false,
        rewardType: null,
        amount: 0,
        remaining: 0,
      }
    }

    const today = get().gameDay.date
    const current = get().spiritCommunicationRewards
    const normalized = current.dayKey === today
      ? current
      : {
        dayKey: today,
        claimedCountBySpiritId: {},
        usedTalkLineIndexesBySpiritId: {},
      }

    const claimedCountForSpirit = normalized.claimedCountBySpiritId[normalizedSpiritId] ?? 0

    if (claimedCountForSpirit >= SPIRIT_COMMUNICATION_DAILY_LIMIT) {
      if (normalized !== current) {
        saveSpiritCommunicationRewardState(normalized)
        set({ spiritCommunicationRewards: normalized })
      }
      return {
        granted: false,
        rewardType: null,
        amount: 0,
        remaining: 0,
      }
    }

    const rewardRoll = Math.random()
    const rewardType: 'gold' | 'mana' | 'exp' = rewardRoll < (1 / 3)
      ? 'gold'
      : rewardRoll < (2 / 3)
        ? 'mana'
        : 'exp'
    const amount = rewardType === 'gold'
      ? randomInt(40, 120)
      : rewardType === 'mana'
        ? randomInt(1, 3)
        : randomInt(10, 50)

    if (rewardType === 'gold') {
      get().addCoins(amount)
    } else if (rewardType === 'mana') {
      get().addMana(amount)
    } else {
      get().gainExp(amount)
    }

    const nextCount = claimedCountForSpirit + 1
    const next = {
      dayKey: today,
      claimedCountBySpiritId: {
        ...normalized.claimedCountBySpiritId,
        [normalizedSpiritId]: nextCount,
      },
      usedTalkLineIndexesBySpiritId: {
        ...normalized.usedTalkLineIndexesBySpiritId,
        [normalizedSpiritId]: (() => {
          const currentIndexes = normalized.usedTalkLineIndexesBySpiritId[normalizedSpiritId] ?? []
          if (typeof talkedLineIndex !== 'number' || Number.isNaN(talkedLineIndex) || talkedLineIndex < 0) {
            return currentIndexes
          }
          const normalizedIndex = Math.floor(talkedLineIndex)
          if (currentIndexes.includes(normalizedIndex)) return currentIndexes
          return [...currentIndexes, normalizedIndex]
        })(),
      },
    }
    saveSpiritCommunicationRewardState(next)
    set({ spiritCommunicationRewards: next })
    return {
      granted: true,
      rewardType,
      amount,
      remaining: Math.max(0, SPIRIT_COMMUNICATION_DAILY_LIMIT - nextCount),
    }
  },
  tutorialCompleted: initialTutorialCompleted,
  tutorialRewardClaimed: initialTutorialRewardClaimed,
  completeTutorial: () => {
    const state = get()
    if (state.tutorialCompleted) return { ok: true, reward: 0 }
    const reward = state.tutorialRewardClaimed ? 0 : TUTORIAL_COMPLETION_GOLD_REWARD
    const coins = state.coins + reward
    const { materialId, amount } = CHAPTER_ONE_FIRST_REQUEST
    const inventory = state.tutorialRewardClaimed ? state.inventory
      : { ...state.inventory, [materialId]: (state.inventory[materialId] ?? 0) + amount }
    try {
      saveGameStateStrict({
        level: state.level, expInLevel: state.expInLevel, coins,
        inventory, mana: state.mana, manaUpdatedAt: state.manaUpdatedAt,
        tutorialCompleted: true, tutorialRewardClaimed: true,
      })
    } catch (error) {
      console.error('튜토리얼 완료 보상을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    saveTutorialCompleted(true)
    set({ coins, inventory, tutorialCompleted: true, tutorialRewardClaimed: true })
    return { ok: true, reward }
  },
  resetTutorial: () => {
    const state = get()
    try {
      saveGameStateStrict({
        level: state.level, expInLevel: state.expInLevel, coins: state.coins,
        inventory: state.inventory, mana: state.mana, manaUpdatedAt: state.manaUpdatedAt,
        tutorialCompleted: false, tutorialRewardClaimed: state.tutorialRewardClaimed,
      })
    } catch (error) {
      console.error('튜토리얼 상태를 저장하지 못했습니다.', error)
      return
    }
    saveTutorialCompleted(false)
    set({ tutorialCompleted: false })
  },
  resetGameData: () => {
    const fresh = createFreshGameState()
    fresh.visitDays = [localDay()]
    fresh.gameDay = initialGameDay([])
    fresh.rowenVisitDay = null
    fresh.rowenNoticePending = false
    fresh.buyerId = Math.random() < 0.5 ? 'serena' : 'edwin'
    fresh.stoneAppraisals = {}
    fresh.seenAuctionItemIds = []
    try {
      localStorage.removeItem(GAME_STATE_STORAGE_KEY)
      localStorage.removeItem(MANA_STORAGE_KEY)
      localStorage.removeItem(LEGACY_ENERGY_STORAGE_KEY)
      localStorage.removeItem(DISCOVERED_SPIRITS_STORAGE_KEY)
      localStorage.removeItem(HIDDEN_STAGE_FIRST_CLEAR_STORAGE_KEY)
      localStorage.removeItem(NOTIFICATION_SEEN_STORAGE_KEY)
      localStorage.removeItem('spiria.craft-hint-state.v1')
      localStorage.removeItem('spiria.craft-board-state.v1')
      localStorage.removeItem(EXCHANGE_STORAGE_KEY)
      localStorage.removeItem(SPIRIT_COMM_REWARD_STORAGE_KEY)
      localStorage.removeItem(TUTORIAL_COMPLETED_STORAGE_KEY)
      localStorage.removeItem(PROFILE_NICKNAME_STORAGE_KEY)
    } catch {
      // ignore storage errors
    }
    clearSpiritSummonHistory()
    const refreshedExchange = createExchangeState()
    fresh.exchange = refreshedExchange
    fresh.barter = null
    const refreshedCommunicationRewards = {
      dayKey: fresh.gameDay.date,
      claimedCountBySpiritId: {},
      usedTalkLineIndexesBySpiritId: {},
    }
    saveMana(fresh.mana, fresh.manaUpdatedAt)
    let buyerPersisted = false
    try {
      saveGameStateStrict(fresh)
      buyerPersisted = true
    } catch (error) {
      console.error('감정사 방문 정보를 저장하지 못했습니다.', error)
    }
    saveSpiritCommunicationRewardState(refreshedCommunicationRewards)
    const freshNotificationSeenState = {
      seenDiscoveredSpiritCount: 0,
      seenOwnedItemTypeCount: countOwnedItemType(fresh.inventory),
      seenUnlockedStageCount: getUnlockedStageCount(fresh.level),
      seenDiscoveredSpiritIds: [] as string[],
      seenOwnedItemIds: getOwnedItemIds(fresh.inventory),
    }
    saveNotificationSeenState(freshNotificationSeenState)
    set({
      progress: 0,
      gameDay: fresh.gameDay,
      gameDayError: !buyerPersisted,
      dayTransition: null,
      dayNews: [],
      rowenVisitDay: null,
      rowenNoticePending: false,
      screen: 'loading',
      tradeItemId: null,
      tradeOrigin: 'main',
      bagSelectedItemId: null,
      auction: fresh.auction ?? createAuctionState(),
      ticketRewardQueue: [],
      craftResult: null,
      pendingLevelUp: null,
      showLevelUpPopup: false,
      pendingHiddenStageJump: null,
      level: fresh.level,
      expInLevel: fresh.expInLevel,
      coins: fresh.coins,
      exchange: refreshedExchange,
      exchangePersisted: buyerPersisted,
      barter: null,
      spiritCommunicationRewards: refreshedCommunicationRewards,
      appraiserConversations: emptyAppraiserConversations(fresh.gameDay.date),
      inventory: fresh.inventory,
      craftedItems: {},
      craftDraft: null,
      stoneBagLayout: {},
      magicStoneHints: {},
      runeRerollUnlocked: false,
      buyerId: fresh.buyerId,
      buyerPersisted,
      stoneAppraisals: {},
      appraiserRelationships: createAppraiserRelationships(),
      rowen: { visits: {}, request: null, seenAffinity: 0 },
      chapterOne: createChapterOneState(),
      chapterTwo: 'notStarted',
      chapterTwoCraftedItemId: null,
      chapterThree: 'notStarted',
      chapterThreeCraftedItemId: null,
      chapterFour: 'notStarted',
      progressionEnabled: true,
      mail: { letters: [] },
      selectedRowen: false,
      mana: fresh.mana,
      manaUpdatedAt: fresh.manaUpdatedAt,
      discoveredSpiritIds: [],
      seenDiscoveredSpiritCount: freshNotificationSeenState.seenDiscoveredSpiritCount,
      seenOwnedItemTypeCount: freshNotificationSeenState.seenOwnedItemTypeCount,
      seenUnlockedStageCount: freshNotificationSeenState.seenUnlockedStageCount,
      seenDiscoveredSpiritIds: freshNotificationSeenState.seenDiscoveredSpiritIds,
      seenOwnedItemIds: freshNotificationSeenState.seenOwnedItemIds,
      seenAuctionItemIds: [],
      hiddenStageFirstClearByRegion: createInitialHiddenStageFirstClearByRegion(),
      explorationProgressByStage: createInitialExplorationProgressByStage(),
      constellationRun: null,
      constellationDiscoveries: parseConstellationDiscoveries(undefined),
      tutorialCompleted: false,
      tutorialRewardClaimed: false,
    })
  },
  inventory: initialInventoryWithPersisted,
  craftedItems: persistedCraftedItems,
  stoneBagLayout: persistedGameState?.stoneBagLayout ?? {},
  saveStoneBagLayout: (layout) => {
    const parsed = parseBagLayout(layout)
    if (Object.keys(parsed).length !== Object.keys(layout).length) {
      console.error('마법석 배치 정보가 올바르지 않습니다.')
      return { ok: false }
    }
    const state = get()
    try {
      saveGameStateStrict({
        level: state.level, expInLevel: state.expInLevel, coins: state.coins, inventory: state.inventory,
        mana: state.mana, manaUpdatedAt: state.manaUpdatedAt, stoneBagLayout: parsed,
      })
    } catch (error) {
      console.error('마법석 배치를 저장하지 못했습니다.', error)
      return { ok: false }
    }
    set({ stoneBagLayout: parsed })
    return { ok: true }
  },
  craftDraft: persistedGameState?.craftDraft ?? null,
  saveCraftDraft: (draft) => {
    const parsed = draft === null ? null : parseCraftDraft(draft)
    if (draft !== null && !parsed) {
      console.error('저장할 세공판이 올바르지 않습니다.')
      return { ok: false, reason: 'invalidSelection' }
    }
    const state = get()
    const previousReveal = state.craftDraft?.puzzle.connections && state.craftDraft.crystalReveal
    if (parsed && previousReveal && (
      parsed.crystalReveal?.rarity !== previousReveal.rarity
      || parsed.crystalReveal?.mixTenths !== previousReveal.mixTenths
      || parsed.crystalReveal?.liquidSnapshot !== previousReveal.liquidSnapshot
    )) {
      console.error('이미 공개한 마법석의 결과는 변경할 수 없습니다.')
      return { ok: false, reason: 'invalidSelection' }
    }
    const previousPuzzle = state.craftDraft?.puzzle
    if (parsed && previousPuzzle && parsed.puzzle.openCells.some(point =>
      !previousPuzzle.openCells.some(open => open[0] === point[0] && open[1] === point[1]))) {
      return { ok: false, reason: 'invalidSelection' }
    }
    if (parsed === null && state.craftDraft === null) return { ok: true }
    try {
      saveGameStateStrict({
        level: state.level, expInLevel: state.expInLevel, coins: state.coins, inventory: state.inventory,
        mana: state.mana, manaUpdatedAt: state.manaUpdatedAt, craftDraft: parsed,
      })
    } catch (error) {
      console.error('진행 중인 세공판을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ craftDraft: parsed })
    return { ok: true }
  },
  removeCraftBlockedCell: (point) => {
    const state = get()
    const draft = state.craftDraft
    if (!draft || !Array.isArray(point) || point.length !== 2
      || point.some(n => !Number.isInteger(n) || n < 0 || n >= draft.puzzle.size)
      || draft.puzzle.openCells.some(open => open[0] === point[0] && open[1] === point[1])) return { ok: false, reason: 'invalidSelection' }
    if (state.coins < RUNE_PUZZLE_SETTINGS.blockedCellCost) return { ok: false, reason: 'insufficientCoins' }
    const coins = state.coins - RUNE_PUZZLE_SETTINGS.blockedCellCost
    const craftDraft = { ...draft, puzzle: { ...draft.puzzle, openCells: [...draft.puzzle.openCells, [...point] as RunePoint] } }
    try {
      saveGameStateStrict({
        level: state.level, expInLevel: state.expInLevel, coins, inventory: state.inventory,
        mana: state.mana, manaUpdatedAt: state.manaUpdatedAt, craftDraft,
      })
    } catch (error) {
      console.error('막힌 칸 제거를 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ coins, craftDraft })
    return { ok: true }
  },
  magicStoneHints: persistedGameState?.magicStoneHints ?? {},
  runeRerollUnlocked: persistedGameState?.runeRerollUnlocked ?? false,
  buyerId: initialBuyerId,
  buyerPersisted: initialBuyerPersisted,
  selectAppraiser: (buyer) => {
    const state = get()
    const selectedId = state.tradeItemId
    const selectedIsAvailable = selectedId && getOwnedTradeStones(state.craftedItems, state.inventory).some(([id]) => id === selectedId)
      && !(state.auction.active?.status === 'pending' && state.auction.active.itemId === selectedId)
    const selectedRecord = selectedId && selectedIsAvailable ? state.stoneAppraisals[selectedId] : undefined
    if (selectedRecord?.status === 'pending') return { ok: false, reason: 'locked' }
    try { saveTradeState({ ...state, buyerId: buyer }, state.auction) } catch (error) {
      console.error('감정사 선택을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ buyerId: buyer, buyerPersisted: true, ...(selectedRecord?.status === 'completed' ? { tradeItemId: null } : {}) })
    return { ok: true }
  },
  stoneAppraisals: persistedGameState?.stoneAppraisals ?? {},
  appraiserRelationships: persistedGameState?.appraiserRelationships ?? createAppraiserRelationships(),
  acknowledgeAppraiserPreferences: (buyer) => {
    const state = get()
    const record = state.appraiserRelationships[buyer]
    if (buyer === 'rowen') {
      if (state.rowen.seenAffinity === record.affinity) return { ok: true }
      const rowen = { ...state.rowen, seenAffinity: record.affinity }
      try { saveTradeState({ ...state, rowen }, state.auction) } catch (error) {
        console.error('로웬의 새 호감도 기록을 저장하지 못했습니다.', error)
        return { ok: false, reason: 'storage' }
      }
      set({ rowen })
      return { ok: true }
    }
    if (!hasUnreadPreferences(record)) return { ok: true }
    const appraiserRelationships = { ...state.appraiserRelationships, [buyer]: {
      ...record, seenPreferenceIds: [...record.discoveredPreferenceIds],
    } }
    try { saveTradeState({ ...state, appraiserRelationships }, state.auction) } catch (error) {
      console.error('인물 도감의 새 기록 확인을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ appraiserRelationships })
    return { ok: true }
  },
  startStoneAppraisal: (itemId) => {
    const state = get()
    if (!state.craftedItems[itemId]?.liquidSnapshot || (state.inventory[itemId] ?? 0) < 1) return { ok: false, reason: 'notOwned' }
    if (state.auction.active?.status === 'pending' && state.auction.active.itemId === itemId) return { ok: false, reason: 'locked' }
    if (state.stoneAppraisals[itemId]?.status === 'completed') return { ok: false, reason: 'alreadyAppraised' }
    if (state.stoneAppraisals[itemId]?.status === 'pending') return { ok: true }
    const stoneAppraisals: Record<string, StoneAppraisal> = {
      ...state.stoneAppraisals,
      [itemId]: { status: 'pending', buyerId: state.buyerId, durationMs: TRADE_SETTINGS.appraisalDurationMs, deadline: null },
    }
    try { saveTradeState(state, state.auction, state.coins, state.inventory, stoneAppraisals) } catch (error) {
      console.error('감정 시작을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ stoneAppraisals })
    return { ok: true }
  },
  startStoneAppraisalClock: (itemId) => {
    const state = get()
    const record = state.stoneAppraisals[itemId]
    if (!state.craftedItems[itemId]?.liquidSnapshot || (state.inventory[itemId] ?? 0) < 1) return { ok: false, reason: 'notOwned' }
    if (state.auction.active?.status === 'pending' && state.auction.active.itemId === itemId) return { ok: false, reason: 'locked' }
    if (!record || record.status !== 'pending') return { ok: false, reason: 'invalidPhase' }
    if (record.deadline !== null) return { ok: true }
    const stoneAppraisals = { ...state.stoneAppraisals, [itemId]: { ...record, deadline: Date.now() + record.durationMs } }
    try { saveTradeState(state, state.auction, state.coins, state.inventory, stoneAppraisals) } catch (error) {
      console.error('감정 제한 시간을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ stoneAppraisals })
    return { ok: true }
  },
  completeStoneAppraisal: (itemId, feature) => {
    const state = get()
    const item = state.craftedItems[itemId]
    const record = state.stoneAppraisals[itemId]
    if (!item?.liquidSnapshot || (state.inventory[itemId] ?? 0) < 1) return { ok: false, reason: 'notOwned' }
    if (state.auction.active?.status === 'pending' && state.auction.active.itemId === itemId) return { ok: false, reason: 'locked' }
    if (record?.status === 'completed') return { ok: false, reason: 'alreadyAppraised' }
    if (!record || record.deadline === null) return { ok: false, reason: 'invalidPhase' }
    if ((feature !== null && feature !== 'ornament' && feature !== 'powder'
      && (typeof feature !== 'object' || feature.feature !== 'material' || typeof feature.materialId !== 'string'
        || !item.craftedMaterialIds.includes(feature.materialId)))
      || (feature === 'ornament' && !item.runeBoard?.ornament)
      || (feature === 'powder' && !item.glowType)) return { ok: false, reason: 'invalidFeature' }
    const timedOut = Date.now() >= record.deadline
    if (!timedOut && feature === null) return { ok: false, reason: 'invalidPhase' }
    const completed = createCompletedAppraisal(item, record.buyerId, timedOut ? null : feature)
    const stoneAppraisals = { ...state.stoneAppraisals, [itemId]: completed }
    const discovered = completed.outcome === 'matched'
      ? discoverAppraiserPreference(state.appraiserRelationships, record.buyerId, item, feature)
      : { records: state.appraiserRelationships, discoveries: [] }
    const appraiserRelationships = discovered.records
    const dayUpdate = completeActivity(state, state.screen === 'sale' && state.tradeItemId === itemId
      ? { kind: 'appraisal', itemId } : null)
    if (!dayUpdate) return { ok: false, reason: 'invalidPhase' }
    try { saveTradeState({ ...state, ...dayUpdate, appraiserRelationships }, state.auction, state.coins, state.inventory, stoneAppraisals) } catch (error) {
      console.error('감정 가격표를 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ ...dayUpdate, stoneAppraisals, appraiserRelationships })
    return discovered.discoveries.length ? { ok: true, discoveries: discovered.discoveries } : { ok: true }
  },
  tradeItemId: null,
  tradeOrigin: 'main',
  bagSelectedItemId: null,
  openTrade: (mode, origin, itemId) => set(state => {
    const unlocks = getStoryUnlocks(state.chapterOne.phase, state.chapterTwo, state.progressionEnabled, state.gameDay.day, state.chapterThree)
    if (!unlocks[mode]) {
      console.warn('아직 열리지 않은 거래 화면입니다.', mode)
      return state
    }
    return { screen: mode, tradeOrigin: origin, tradeItemId: itemId ?? null, bagSelectedItemId: origin === 'bag' ? itemId ?? null : null }
  }),
  setTradeItemId: (id) => set({ tradeItemId: id }),
  returnFromTrade: () => set(state => ({ screen: state.tradeOrigin === 'bag' ? 'bag' : 'main', bagSelectedItemId: state.tradeOrigin === 'bag' ? state.bagSelectedItemId : null })),
  auction: persistedGameState?.auction ?? createAuctionState(),
  ticketRewardQueue: [],
  announceTicketReward: (count, title) => set(state => ({ ticketRewardQueue: [...state.ticketRewardQueue, ticketReward(count, title)] })),
  dismissTicketReward: () => set(state => ({ ticketRewardQueue: state.ticketRewardQueue.slice(1) })),
  grantAuctionTicket: () => {
    const state = get()
    const auction: AuctionState = { ...state.auction, tickets: state.auction.tickets + 1 }
    try { saveTradeState(state, auction) } catch (error) {
      console.error('경매권 보상을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ auction })
    return { ok: true }
  },
  refillAuctionTickets: () => {
    const state = get()
    if (state.auction.tickets === 10) return { ok: true }
    const auction: AuctionState = { ...state.auction, tickets: 10 }
    try { saveTradeState(state, auction) } catch (error) {
      console.error('테스트 경매권을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ auction })
    return { ok: true }
  },
  visitMarket: () => {
    const state = get()
    const previous = state.auction
    const firstExperience = !previous.experienceGranted
    const firstVisit = !previous.visitedMarketIds.includes(TRADE_SETTINGS.defaultMarket.id)
    if (!firstExperience && !firstVisit && state.buyerPersisted) return { ok: true }
    const auction: AuctionState = {
      ...previous,
      tickets: previous.tickets + (firstExperience ? TRADE_SETTINGS.experienceTickets : 0),
      experienceGranted: true,
      visitedMarketIds: firstVisit ? [...previous.visitedMarketIds, TRADE_SETTINGS.defaultMarket.id] : previous.visitedMarketIds,
    }
    try { saveTradeState(state, auction) } catch (error) {
      console.error('장터 보상을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    const awarded = auction.tickets - previous.tickets
    set({ auction, buyerPersisted: true,
      ticketRewardQueue: awarded > 0 ? [...state.ticketRewardQueue, ticketReward(awarded, '경매장 첫 방문 보상')] : state.ticketRewardQueue })
    return { ok: true }
  },
  startAuction: (itemId) => {
    const state = get()
    const item = state.craftedItems[itemId]
    if (state.auction.active) return { ok: false, reason: 'locked' }
    if (!item?.liquidSnapshot || (state.inventory[itemId] ?? 0) < 1) return { ok: false, reason: 'notOwned' }
    const record = state.stoneAppraisals[itemId]
    if (record?.status !== 'completed') return { ok: false, reason: 'notAppraised' }
    if (state.auction.tickets < 1) return { ok: false, reason: 'noTicket' }
    const appraisal = record.finalPrice
    const participants = getAuctionParticipants(item)
    const auction: AuctionState = {
      ...state.auction,
      tickets: state.auction.tickets - 1,
      active: {
        version: 4, itemId, minimum: appraisal, appraisal, participants,
        opening: appraisal,
        gaugeMaximum: auctionGaugeMaximum(appraisal, appraisal, participants),
        bids: [], phase: 'live', extraBidOutcome: null,
        result: { winnerId: null, price: 0 }, status: 'pending', ticketUsed: true,
      },
    }
    try { saveTradeState(state, auction) } catch (error) {
      console.error('경매 시작을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ auction })
    return { ok: true }
  },
  advanceAuction: (dramaticBid) => {
    const state = get()
    const active = state.auction.active
    if (!active || active.status !== 'pending') return { ok: false, reason: 'noAuction' }
    if (active.phase !== 'live') return { ok: false, reason: 'invalidPhase' }
    const item = state.craftedItems[active.itemId]
    if (!item?.liquidSnapshot || (state.inventory[active.itemId] ?? 0) < 1) return { ok: false, reason: 'notOwned' }
    const bid = getUpcomingAuctionBid(item, active, 'automatic')
    if (dramaticBid && (!bid || bid.participantId !== dramaticBid.participantId || bid.amount !== dramaticBid.amount
      || !isDramaticAuctionBid(active, bid, 'automatic'))) return { ok: false, reason: 'invalidPhase' }
    const auction: AuctionState = {
      ...state.auction,
      active: bid ? { ...active, bids: [...active.bids, bid], ...(dramaticBid ? { dramaticBidIndex: active.bids.length } : {}) } : { ...active, phase: 'waiting' },
    }
    try { saveTradeState(state, auction) } catch (error) {
      console.error('경매 입찰을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ auction })
    return { ok: true }
  },
  callAuctionBid: (choice = 'reassure') => {
    const state = get()
    const active = state.auction.active
    if (!active || active.status !== 'pending') return { ok: false, reason: 'noAuction' }
    if (active.phase !== 'waiting' || active.extraBidOutcome !== null) return { ok: false, reason: 'invalidPhase' }
    const item = state.craftedItems[active.itemId]
    if (!item?.liquidSnapshot || (state.inventory[active.itemId] ?? 0) < 1) return { ok: false, reason: 'notOwned' }
    const { outcome, bid } = rollAuctionFinalCall(item, active)
    const dramatic = bid && isDramaticAuctionBid(active, bid, 'extra')
    const auction: AuctionState = {
      ...state.auction,
      active: { ...active, bids: bid ? [...active.bids, bid] : active.bids,
        extraBidOutcome: outcome, extraBidChoice: choice, extraBidAccepted: Boolean(bid),
        ...(dramatic ? { dramaticBidIndex: active.bids.length } : {}) },
    }
    try { saveTradeState(state, auction) } catch (error) {
      console.error('추가 호가를 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ auction })
    return { ok: true }
  },
  settleAuction: () => {
    const state = get()
    const active = state.auction.active
    if (!active) return { ok: false, reason: 'noAuction' }
    if (active.status === 'settled') return { ok: true }
    if (hasPendingGuaranteedBidders(active)) return { ok: false, reason: 'invalidPhase' }
    if (!state.craftedItems[active.itemId]?.liquidSnapshot || (state.inventory[active.itemId] ?? 0) < 1) return { ok: false, reason: 'notOwned' }
    const lastBid = active.bids[active.bids.length - 1]
    const result = active.legacyResult ?? {
      winnerId: lastBid && lastBid.amount >= active.minimum ? lastBid.participantId : null,
      price: lastBid?.amount ?? 0,
    }
    const sold = result.winnerId !== null
    const newRecord = sold && (state.auction.highestSalePrice === null || result.price > state.auction.highestSalePrice)
    const inventory = sold ? { ...state.inventory, [active.itemId]: state.inventory[active.itemId] - 1 } : state.inventory
    const coins = state.coins + (sold ? result.price : 0)
    const auction: AuctionState = { ...state.auction,
      tickets: state.auction.tickets + (newRecord ? 1 : 0),
      highestSalePrice: sold ? Math.max(state.auction.highestSalePrice ?? 0, result.price) : state.auction.highestSalePrice,
      active: { ...active, result, status: 'settled' } }
    const discovery = result.winnerId && isBidderId(result.winnerId)
      ? discoverBidderPreferences(state.appraiserRelationships, result.winnerId, state.craftedItems[active.itemId])
      : { records: state.appraiserRelationships, discoveries: [] }
    const appraiserRelationships = discovery.records
    const dayUpdate = completeActivity(state, { kind: 'auction', itemId: active.itemId })
    if (!dayUpdate) return { ok: false, reason: 'invalidPhase' }
    try { saveTradeState({ ...state, ...dayUpdate, appraiserRelationships }, auction, coins, inventory) } catch (error) {
      console.error('경매 결과를 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ ...dayUpdate, auction, coins, inventory, appraiserRelationships,
      ticketRewardQueue: newRecord ? [...state.ticketRewardQueue, ticketReward(1, '최고 낙찰가 갱신 보상')] : state.ticketRewardQueue })
    return { ok: true, bidderDiscoveries: discovery.discoveries.map(preference => preference.label) }
  },
  dismissAuction: () => {
    const state = get()
    if (!state.auction.active || state.auction.active.status !== 'settled') return { ok: false, reason: 'noAuction' }
    const auction: AuctionState = { ...state.auction, active: null }
    const dayUpdate = state.gameDay.pending?.kind === 'auction' ? advanceDay(state) : {}
    try { saveTradeState({ ...state, ...dayUpdate }, auction) } catch (error) {
      console.error('경매 결과를 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ ...dayUpdate, auction })
    return { ok: true }
  },
  unlockRuneReroll: () => {
    const state = get()
    if (state.runeRerollUnlocked) return { ok: false, reason: 'alreadyUnlocked' }
    if (state.coins < RUNE_REROLL_UNLOCK_COST) return { ok: false, reason: 'insufficientCoins' }
    const coins = state.coins - RUNE_REROLL_UNLOCK_COST
    try {
      saveGameStateStrict({
        level: state.level, expInLevel: state.expInLevel, coins, inventory: state.inventory,
        mana: state.mana, manaUpdatedAt: state.manaUpdatedAt,
        craftedItems: state.craftedItems, magicStoneHints: state.magicStoneHints,
        runeRerollUnlocked: true,
      })
    } catch (error) {
      console.error('세공법 해금을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ coins, runeRerollUnlocked: true })
    return { ok: true }
  },
  setItemCount: (id, count) => {
    set((st) => ({ inventory: { ...st.inventory, [id]: Math.max(0, Math.floor(count)) } }))
    saveGameState({
      level: get().level,
      expInLevel: get().expInLevel,
      coins: get().coins,
      inventory: get().inventory,
      mana: get().mana,
      manaUpdatedAt: get().manaUpdatedAt,
    })
  },
  addItem: (id, delta = 1) => {
    set((st) => ({ inventory: { ...st.inventory, [id]: Math.max(0, (st.inventory[id] ?? 0) + delta) } }))
    saveGameState({
      level: get().level,
      expInLevel: get().expInLevel,
      coins: get().coins,
      inventory: get().inventory,
      mana: get().mana,
      manaUpdatedAt: get().manaUpdatedAt,
    })
  },
  consumeItem: (id, delta = 1) => {
    set((st) => ({ inventory: { ...st.inventory, [id]: Math.max(0, (st.inventory[id] ?? 0) - delta) } }))
    saveGameState({
      level: get().level,
      expInLevel: get().expInLevel,
      coins: get().coins,
      inventory: get().inventory,
      mana: get().mana,
      manaUpdatedAt: get().manaUpdatedAt,
    })
  },
  craftItemFromMaterials: (materialIds, ratios, liquidSnapshot, modifierId, mixTenths, runeBoard, targetTenths, frame = 'classic', ornamentPosition, glowPaint = null) => {
    const distinctMaterials = new Set(materialIds)
    const parsedBoard = runeBoard ? parseCraftRuneBoard(runeBoard, materialIds, modifierId) : null
    if (materialIds.length !== 3 || distinctMaterials.size !== 3 || !isValidCraftRatios(ratios) || materialIds.some((id) => !CRAFTING_MATERIALS.some((material) => material.id === id))
      || !isValidLiquidSnapshot(liquidSnapshot) || !isStoneFrame(frame) || !Number.isInteger(mixTenths) || mixTenths < 0 || mixTenths > 1000 || !isMagicStoneTarget(targetTenths)
      || (parsedBoard?.version !== 3 && parsedBoard?.version !== 4 && parsedBoard?.version !== 5 && parsedBoard?.version !== 6 && parsedBoard?.version !== 7 && parsedBoard?.version !== 8 && parsedBoard?.version !== 9)
      || (parsedBoard?.version === 7 && parsedBoard.frameMark?.frame !== frame)
      || (ornamentPosition !== undefined && (!isOrnamentPosition(ornamentPosition) || !parsedBoard?.ornament))
      || (glowPaint !== null && !parseGlowPaint(glowPaint))
      || (glowPaint !== null && parsedBoard?.version === 9 && glowPaint.points.length > getGlowPowderPointLimit(parsedBoard.powderAmount ?? 0))
      || (glowPaint !== null && parsedBoard?.version !== 9 && parsedBoard?.powderMark && glowPaint.points.length > (parsedBoard.powderAmount ?? 0))
      || !Object.prototype.hasOwnProperty.call(MAGIC_STONE_TARGETS, modifierId)) {
      return { ok: false, reason: 'invalidSelection' }
    }

    const state = get()
    const draft = state.craftDraft
    if (parsedBoard?.version === 9 && !draft?.crystalReveal?.rarity) return { ok: false, reason: 'invalidSelection' }
    const secondaryId = draft ? getSecondPriorityMaterialId(draft.materialIds, draft.ratios, draft.modifierId) : undefined
    if (draft && (materialIds.some((id, index) => id !== draft.materialIds[index])
      || ratios.some((ratio, index) => ratio !== draft.ratios[index]) || targetTenths !== draft.targetTenths || (draft.puzzle.frameMark && draft.puzzle.frameMark.frame !== frame)
      || (draft.crystalReveal && (draft.crystalReveal.liquidSnapshot !== liquidSnapshot || draft.crystalReveal.mixTenths !== mixTenths))
      || JSON.stringify(parsedBoard) !== JSON.stringify(evaluateCraftBoard(draft.placements, draft.modifierId, draft.leaderShape, draft.puzzle, secondaryId, draft.selectedOrnament))
      || JSON.stringify(draft.glowPaint ?? null) !== JSON.stringify(glowPaint))) {
      return { ok: false, reason: 'invalidSelection' }
    }
    if (!draft && glowPaint !== null) return { ok: false, reason: 'invalidSelection' }
    if (materialIds.some((id) => (state.inventory[id] ?? 0) < 1)) {
      return { ok: false, reason: 'insufficientMaterials' }
    }

    const recipeItem = createCraftedItem(materialIds, ratios, Math.random, modifierId)
    if (!recipeItem) return { ok: false, reason: 'invalidSelection' }
    let sequence = 1
    while (state.craftedItems[`${recipeItem.id}_${sequence}`] || state.inventory[`${recipeItem.id}_${sequence}`]) sequence += 1
    const targetMixTenths = targetTenths
    const rarity = draft?.crystalReveal?.rarity ?? getMagicStoneRarity(mixTenths, targetMixTenths, state.level)
    const craftedItem = { ...recipeItem, id: `${recipeItem.id}_${sequence}`, liquidSnapshot, frame, crystalSeed: draft?.crystalSeed ?? createCrystalSeed(), mixTenths, targetMixTenths, rarity,
      glowType: glowPaint?.type ?? null, ...(glowPaint ? { glowPoints: glowPaint.points } : {}),
      connectionScore: getRuneConnectionScore(parsedBoard), ...(parsedBoard ? { runeBoard: parsedBoard.version === 8 && parsedBoard.ornament ? { ...parsedBoard, ornamentStyle: 'light' as const } : parsedBoard } : {}), ...(ornamentPosition ? { ornamentPosition } : {}) }
    const nextCraftedItems = { ...state.craftedItems, [craftedItem.id]: craftedItem }
    const chapterOne: ChapterOneState = state.chapterOne.phase === 'craft' && isChapterOneStone(craftedItem.craftedMaterialIds)
      ? { ...state.chapterOne, phase: 'delivery', craftedItemId: craftedItem.id }
      : state.chapterOne
    const chapterTwo = state.chapterTwo === 'craft' ? 'appraisal' : state.chapterTwo
    const chapterTwoCraftedItemId = state.chapterTwo === 'craft' ? craftedItem.id : state.chapterTwoCraftedItemId
    const chapterThree = state.chapterThree === 'craft' ? 'appraisal' : state.chapterThree
    const chapterThreeCraftedItemId = state.chapterThree === 'craft' ? craftedItem.id : state.chapterThreeCraftedItemId
    const previousHint = state.magicStoneHints[modifierId]
    const nextHints = targetMixTenths === MAGIC_STONE_TARGETS[modifierId] ? {
      ...state.magicStoneHints,
      [modifierId]: {
        targetTenths: targetMixTenths,
        mask: (previousHint?.targetTenths === targetMixTenths ? previousHint.mask : 0) | getMagicStoneHintMask(mixTenths, targetMixTenths),
      },
    } : state.magicStoneHints
    const nextInventory = { ...state.inventory }
    for (const id of materialIds) nextInventory[id] -= 1
    nextInventory[craftedItem.id] = (nextInventory[craftedItem.id] ?? 0) + 1
    const nextBuyerId: BuyerId = state.buyerId === 'serena' ? 'edwin' : 'serena'
    const dayUpdate = completeActivity(state, { kind: 'craft', itemId: craftedItem.id, materialIds })
    if (!dayUpdate) return { ok: false, reason: 'invalidSelection' }

    try {
      saveGameStateStrict({
        level: state.level,
        expInLevel: state.expInLevel,
        coins: state.coins,
        inventory: nextInventory,
        mana: state.mana,
        manaUpdatedAt: state.manaUpdatedAt,
        craftedItems: nextCraftedItems,
        craftDraft: null,
        magicStoneHints: nextHints,
        buyerId: nextBuyerId,
        stoneAppraisals: state.stoneAppraisals,
        gameDay: dayUpdate.gameDay,
        chapterOne,
        chapterTwo,
        chapterTwoCraftedItemId,
        chapterThree,
        chapterThreeCraftedItemId,
      })
    } catch (error) {
      console.error('마법석을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }

    set({ ...dayUpdate, inventory: nextInventory, craftedItems: nextCraftedItems, craftDraft: null,
      magicStoneHints: nextHints, buyerId: nextBuyerId, buyerPersisted: true, chapterOne,
      chapterTwo, chapterTwoCraftedItemId, chapterThree, chapterThreeCraftedItemId })
    return { ok: true, itemId: craftedItem.id }
  },
}))

export default useAppStore
