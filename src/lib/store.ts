import { create } from 'zustand'
import { DUNGEONS } from '../data/dungeons'
import { ITEMS } from '../data/items'
import { CRAFTING_MATERIALS } from '../data/items'
import { createCraftedItem, getMagicStoneSalePrice, isValidCraftRatios, isValidLiquidSnapshot, RUNE_REROLL_UNLOCK_COST } from '../data/itemCrafting'
import { getMagicStoneHintMask, getMagicStoneRarity, isMagicStoneTarget, MAGIC_STONE_TARGETS } from '../data/magicStoneBalance'
import type { CraftedItemDef } from '../data/itemCrafting'
import type { CraftRatios } from '../data/itemCrafting'
import { INITIAL_MANA, LEGACY_ENERGY_STORAGE_KEY, MANA_REGEN_MS, MANA_STORAGE_KEY, MAX_MANA, MANA_PER_EXPLORE } from '../data/constants'
import { EXP_TO_NEXT } from '../data/levels'
import { getLevelUpRewardsForLevel } from '../data/economy'
import { getLevelTitle } from '../data/levelTitles'
import { REGIONS } from '../data/regions'
import { SPIRITS } from '../data/spirits'
import {
  createEmptyScheduleState,
  createEmptyScheduleMarketState,
  getLocalDateKey,
  getScheduleActivityCost,
  SCHEDULE_WEEKDAYS,
  sanitizeScheduleMarketState,
  SCHEDULE_ACTION_SETTINGS,
  sanitizeScheduleState,
  validateScheduleAssignment,
} from '../data/schedule'
import type { ScheduleAssignment, ScheduleMarketState, ScheduleState, ScheduleValidationError, ScheduleWeekday } from '../data/schedule'
import { clearSpiritSummonHistory } from './spiritSummonHistory'
import { PROFILE_NICKNAME_STORAGE_KEY } from './profile'
import { parseCraftRuneBoard } from './runeBoard'
import type { RuneBoard } from './runeBoard'

type Screen = 'loading' | 'main' | 'expedition' | 'book' | 'craft' | 'craftResult' | 'bag' | 'profile' | 'license' | 'map1' | 'map2' | 'map3' | 'map4' | 'map5' | 'spiritDetail' | 'exchange' | 'wagon' | 'schedule'

export const EXCHANGE_CYCLE_MS = 20 * 60 * 1000
export const EXCHANGE_REFRESH_COSTS = [30, 60, 90] as const
export const EXCHANGE_MAX_REFRESH_PER_CYCLE = EXCHANGE_REFRESH_COSTS.length
export const SPIRIT_COMMUNICATION_DAILY_LIMIT = 3

type ExchangeOfferKind = 'material'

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
  reason?: 'notFound' | 'alreadyPurchased' | 'insufficientCoins' | 'limitReached'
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
  questRewardGold?: number
}

type ItemCraftResult =
  | { ok: true; itemId: string }
  | { ok: false; reason: 'invalidSelection' | 'insufficientMaterials' | 'storage' }

type StoneSaleResult =
  | { ok: true; price: number }
  | { ok: false; reason: 'notOwned' | 'storage' }

type RuneUnlockResult =
  | { ok: true }
  | { ok: false; reason: 'alreadyUnlocked' | 'insufficientCoins' | 'storage' }

type PersistedGameState = {
  level: number
  expInLevel: number
  coins: number
  inventory: Record<string, number>
  mana: number
  manaUpdatedAt: number | null
  preparedScheduleTradeIds?: string[]
  scheduleMarket?: ScheduleMarketState
  craftedItems?: Record<string, CraftedItemDef>
  magicStoneHints?: Record<string, { targetTenths: number; mask: number }>
  runeRerollUnlocked?: boolean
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
  materialDiscovered: number
  spiritDiscovered: number
  regionalEventDiscovered: number
  treasureDiscovered: number
  merchantDiscovered: number
}

type ExplorationProgressByStage = Record<1 | 2 | 3 | 4 | 5, ExplorationProgress>
type HiddenStageFirstClearByRegion = Record<string, boolean>
type StageId = 1 | 2 | 3 | 4 | 5

type AppState = {
  progress: number
  setProgress: (v: number) => void
  screen: Screen
  setScreen: (s: Screen) => void
  activeHiddenStage: StageId | null
  setActiveHiddenStage: (stage: StageId | null) => void
  pendingHiddenStageJump: StageId | null
  requestHiddenStageJump: (stage: StageId) => void
  clearPendingHiddenStageJump: () => void
  hiddenStageFirstClearByRegion: HiddenStageFirstClearByRegion
  markHiddenStageFirstClear: (regionId: string) => void
  selectedSpiritId: string | null
  openSpiritDetail: (id: string) => void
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
  craftResult: CraftResult | null
  openCraftResult: (payload: CraftResult) => void
  clearCraftResult: () => void
  pendingLevelUp: PendingLevelUp | null
  showLevelUpPopup: boolean
  dismissLevelUpPopup: () => void
  claimPendingLevelUpRewards: () => void
  level: number
  setLevel: (n: number) => void
  expInLevel: number
  setExpInLevel: (n: number) => void
  gainExp: (delta: number) => PendingLevelUp | null
  explorationProgressByStage: ExplorationProgressByStage
  markExplorationDiscovery: (stage: 1 | 2 | 3 | 4 | 5, kind: 'material' | 'spirit' | 'regional' | 'treasure' | 'merchant') => void
  mana: number
  maxMana: number
  manaRegenMs: number
  manaUpdatedAt: number | null
  addMana: (n?: number) => void
  spendMana: (n?: number) => boolean
  recomputeMana: () => void
  inventory: Record<string, number>
  craftedItems: Record<string, CraftedItemDef>
  magicStoneHints: Record<string, { targetTenths: number; mask: number }>
  runeRerollUnlocked: boolean
  sellMagicStone: (itemId: string) => StoneSaleResult
  unlockRuneReroll: () => RuneUnlockResult
  setItemCount: (id: string, count: number) => void
  addItem: (id: string, delta?: number) => void
  consumeItem: (id: string, delta?: number) => void
  craftItemFromMaterials: (materialIds: [string, string, string], ratios: CraftRatios, liquidSnapshot: string, modifierId: string, mixTenths: number, runeBoard: RuneBoard, targetTenths: number) => ItemCraftResult
  coins: number
  addCoins: (delta?: number) => void
  spendCoins: (delta?: number) => number
  exchange: ExchangeState
  ensureExchangeCycle: () => void
  refreshExchangeOffers: () => ExchangeActionResult
  buyExchangeOffer: (offerId: string) => ExchangeActionResult
  spiritCommunicationRewards: SpiritCommunicationRewardState
  claimSpiritCommunicationReward: (spiritId: string, talkedLineIndex?: number) => SpiritCommunicationRewardResult
  tutorialCompleted: boolean
  completeTutorial: () => void
  resetTutorial: () => void
  scheduleState: ScheduleState
  scheduleMarket: ScheduleMarketState
  preparedScheduleTradeIds: string[]
  saveScheduleAssignment: (day: ScheduleWeekday, assignment: ScheduleAssignment | null) => ScheduleValidationError | null
  confirmScheduleTrip: () => ScheduleValidationError | null
  startScheduleActivity: (day: ScheduleWeekday) => ScheduleValidationError | null
  closeScheduleMarket: () => boolean
  finishScheduleDay: (day: ScheduleWeekday) => boolean
  clearActiveScheduleActivity: () => void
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
const SCHEDULE_STORAGE_KEY = 'spiria.schedule.v1'
const INITIAL_LEVEL = 1
const INITIAL_COINS = 1250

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
    items[id] = {
      id,
      name: item.name,
      category: '기타',
      ...(typeof item.icon === 'string' ? { icon: item.icon } : {}),
      craftedMaterialIds: [craftedMaterialIds[0], craftedMaterialIds[1], craftedMaterialIds[2]],
      modifierMaterialId,
      ...((item.rarity === 'common' || item.rarity === 'rare' || item.rarity === 'epic' || item.rarity === 'legendary')
        && Number.isInteger(item.mixTenths) && typeof item.mixTenths === 'number' && item.mixTenths >= 0 && item.mixTenths <= 1000
        && Number.isInteger(item.targetMixTenths) && typeof item.targetMixTenths === 'number' && item.targetMixTenths >= 0 && item.targetMixTenths <= 1000
        ? { rarity: item.rarity, mixTenths: item.mixTenths, targetMixTenths: item.targetMixTenths }
        : {}),
      ...(isValidLiquidSnapshot(item.liquidSnapshot)
        ? { liquidSnapshot: item.liquidSnapshot }
        : {}),
      ...(parseCraftRuneBoard(item.runeBoard, craftedMaterialIds, modifierMaterialId)
        ? { runeBoard: parseCraftRuneBoard(item.runeBoard, craftedMaterialIds, modifierMaterialId) ?? undefined }
        : {}),
    }
    return items
  }, {})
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

const getUnlockedStageCount = (level: number) => (
  DUNGEONS.reduce((count, dungeon) => count + (level >= dungeon.unlockLv ? 1 : 0), 0)
)

const loadGameState = (): PersistedGameState | null => {
  try {
    const raw = localStorage.getItem(GAME_STATE_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<PersistedGameState>
    if (!parsed || typeof parsed !== 'object') return null
    const craftedItems = sanitizeCraftedItems(parsed.craftedItems)
    return {
      level: Math.max(1, Math.floor(parsed.level ?? INITIAL_LEVEL)),
      expInLevel: Math.max(0, Math.floor(parsed.expInLevel ?? 0)),
      coins: Math.max(0, Math.floor(parsed.coins ?? INITIAL_COINS)),
      inventory: migrateRemovedItemInventory(parsed.inventory ?? {}),
      mana: Math.max(0, Math.floor(parsed.mana ?? INITIAL_MANA)),
      manaUpdatedAt: parsed.manaUpdatedAt ?? null,
      preparedScheduleTradeIds: Array.isArray(parsed.preparedScheduleTradeIds)
        ? parsed.preparedScheduleTradeIds.filter((value): value is string => typeof value === 'string')
        : [],
      scheduleMarket: sanitizeScheduleMarketState(parsed.scheduleMarket),
      craftedItems,
      magicStoneHints: loadMagicStoneHints(parsed.magicStoneHints, craftedItems),
      runeRerollUnlocked: parsed.runeRerollUnlocked === true,
    }
  } catch {
    return null
  }
}

const saveGameState = (state: PersistedGameState) => {
  try {
    const raw = localStorage.getItem(GAME_STATE_STORAGE_KEY)
    const previous = raw ? JSON.parse(raw) as Partial<PersistedGameState> : {}
    localStorage.setItem(GAME_STATE_STORAGE_KEY, JSON.stringify({
      ...previous,
      ...state,
      preparedScheduleTradeIds: state.preparedScheduleTradeIds ?? previous.preparedScheduleTradeIds ?? [],
      scheduleMarket: state.scheduleMarket ?? sanitizeScheduleMarketState(previous.scheduleMarket),
      craftedItems: state.craftedItems ?? previous.craftedItems ?? {},
    }))
  } catch {
    // ignore
  }
}

const saveGameStateStrict = (state: PersistedGameState) => {
  const raw = localStorage.getItem(GAME_STATE_STORAGE_KEY)
  const previous = raw ? JSON.parse(raw) as Partial<PersistedGameState> : {}
  localStorage.setItem(GAME_STATE_STORAGE_KEY, JSON.stringify({
    ...previous,
    ...state,
    preparedScheduleTradeIds: state.preparedScheduleTradeIds ?? previous.preparedScheduleTradeIds ?? [],
    scheduleMarket: state.scheduleMarket ?? sanitizeScheduleMarketState(previous.scheduleMarket),
    craftedItems: state.craftedItems ?? previous.craftedItems ?? {},
  }))
}

const loadScheduleState = (): ScheduleState => {
  try {
    const raw = localStorage.getItem(SCHEDULE_STORAGE_KEY)
    return raw ? sanitizeScheduleState(JSON.parse(raw)) : createEmptyScheduleState()
  } catch {
    return createEmptyScheduleState()
  }
}

const saveScheduleState = (state: ScheduleState) => {
  localStorage.setItem(SCHEDULE_STORAGE_KEY, JSON.stringify(state))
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

const createInitialInventory = () => {
  const base = Object.fromEntries(ITEMS.map(it => [it.id, 0])) as Record<string, number>

  // Keep a richer local test state so bag UI/filters can be verified quickly.
  if (import.meta.env.DEV) {
    Object.assign(base, {
      flower: 5,
      leaf: 3,
      water: 4,
      fire: 2,
      gem: 1,
      forest_trace: 2,
      wind_trace: 1,
    })
  }

  return base
}

const createFreshGameState = (): PersistedGameState => ({
  level: INITIAL_LEVEL,
  expInLevel: 0,
  coins: INITIAL_COINS,
  inventory: Object.fromEntries(ITEMS.map((it) => [it.id, 0])) as Record<string, number>,
  mana: INITIAL_MANA,
  manaUpdatedAt: null,
  preparedScheduleTradeIds: [],
  scheduleMarket: createEmptyScheduleMarketState(),
  runeRerollUnlocked: false,
})

const createEmptyExplorationProgress = (): ExplorationProgress => ({
  materialDiscovered: 0,
  spiritDiscovered: 0,
  regionalEventDiscovered: 0,
  treasureDiscovered: 0,
  merchantDiscovered: 0,
})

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
  } catch {
    // ignore
  }
}

const getTodayLocalKey = (now = new Date()) => {
  const year = now.getFullYear()
  const month = `${now.getMonth() + 1}`.padStart(2, '0')
  const day = `${now.getDate()}`.padStart(2, '0')
  return `${year}-${month}-${day}`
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
  const amountRangeByCategory = {
    nature: { min: 4, max: 7 },
    element: { min: 3, max: 6 },
    sky: { min: 3, max: 5 },
    mystic: { min: 2, max: 4 },
  } as const
  const costMultiplierByCategory = {
    nature: 1,
    element: 1.15,
    sky: 1.35,
    mystic: 1.8,
  } as const
  const range = amountRangeByCategory[category]
  const amount = randomInt(range.min, range.max)
  const cost = Math.max(20, Math.round(amount * 9 * costMultiplierByCategory[category]))
  return {
    id: `material-${slot}`,
    kind: 'material',
    receiveItemId: itemId,
    receiveAmount: amount,
    costCoins: cost,
    purchased: false,
  }
}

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
  return materialPicks.map((item, index) => createMaterialOffer(item.id, item.materialCategory, index + 1))
}

const createExchangeState = (startedAt = Date.now()): ExchangeState => ({
  cycleStartedAt: startedAt,
  cycleEndsAt: startedAt + EXCHANGE_CYCLE_MS,
  refreshUsedCount: 0,
  offers: generateExchangeOffers(),
})

const loadExchangeState = (): ExchangeState | null => {
  try {
    const raw = localStorage.getItem(EXCHANGE_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<ExchangeState>
    if (!parsed || typeof parsed !== 'object') return null
    if (typeof parsed.cycleStartedAt !== 'number' || typeof parsed.cycleEndsAt !== 'number') return null
    if (!Array.isArray(parsed.offers)) return null
    const materialOffers = parsed.offers.filter((offer) => (
      offer?.kind === 'material'
      && CRAFTING_MATERIALS.some((item) => item.id === offer.receiveItemId)
    ))
    if (materialOffers.length !== 3) return null
    return {
      cycleStartedAt: parsed.cycleStartedAt,
      cycleEndsAt: parsed.cycleEndsAt,
      refreshUsedCount: Math.max(0, Math.min(EXCHANGE_MAX_REFRESH_PER_CYCLE, Math.floor(parsed.refreshUsedCount ?? 0))),
      offers: materialOffers.map((offer, index) => ({
        id: typeof offer.id === 'string' ? offer.id : `offer-${index + 1}`,
        kind: 'material',
        receiveItemId: offer.receiveItemId,
        receiveAmount: Math.max(1, Math.floor(offer.receiveAmount ?? 1)),
        costCoins: Math.max(1, Math.floor(offer.costCoins ?? 1)),
        purchased: offer.purchased === true,
      })),
    }
  } catch {
    return null
  }
}

const saveExchangeState = (state: ExchangeState) => {
  try {
    localStorage.setItem(EXCHANGE_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // ignore
  }
}

const ensureExchangeStateFresh = (state: ExchangeState, now = Date.now()): ExchangeState => {
  if (now < state.cycleEndsAt) return state
  return createExchangeState(now)
}

const loadSpiritCommunicationRewardState = (): SpiritCommunicationRewardState => {
  const defaultState: SpiritCommunicationRewardState = {
    dayKey: getTodayLocalKey(),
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
if (persistedGameState?.magicStoneHints && Object.keys(persistedGameState.magicStoneHints).length > 0) {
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
const loadedExchangeState = loadExchangeState()
const initialExchangeState = ensureExchangeStateFresh(loadedExchangeState ?? createExchangeState())
const initialSpiritCommunicationRewards = loadSpiritCommunicationRewardState()
const initialTutorialCompleted = loadTutorialCompleted()
const initialScheduleState = loadScheduleState()
const initialScheduleMarket = persistedGameState?.scheduleMarket ?? createEmptyScheduleMarketState()
const initialPreparedScheduleTradeIds = persistedGameState?.preparedScheduleTradeIds ?? []
const initialNotificationSeenState = loadNotificationSeenState({
  seenDiscoveredSpiritCount: persistedDiscoveredSpiritIds.length,
  seenOwnedItemTypeCount: countOwnedItemType(initialInventoryWithPersisted, persistedCraftedItems),
  seenUnlockedStageCount: getUnlockedStageCount(persistedGameState?.level ?? INITIAL_LEVEL),
  seenDiscoveredSpiritIds: [...persistedDiscoveredSpiritIds],
  seenOwnedItemIds: getOwnedItemIds(initialInventoryWithPersisted, persistedCraftedItems),
})

const useAppStore = create<AppState>((set, get) => ({
  progress: 0,
  setProgress: (v) => set({ progress: v }),
  screen: 'loading',
  setScreen: (s) => set((state) => ({
    screen: s,
    activeHiddenStage: s === 'expedition' ? null : state.activeHiddenStage,
    showLevelUpPopup: state.pendingLevelUp !== null && s !== state.screen && !state.showLevelUpPopup ? true : state.showLevelUpPopup,
  })),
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
  selectedSpiritId: null,
  openSpiritDetail: (id) => set({ selectedSpiritId: id, screen: 'spiritDetail' }),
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
    const nextSeenUnlockedStageCount = getUnlockedStageCount(state.level)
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
  pendingLevelUp: null,
  showLevelUpPopup: false,
  dismissLevelUpPopup: () => set({ pendingLevelUp: null, showLevelUpPopup: false }),
  claimPendingLevelUpRewards: () => {
    const pending = get().pendingLevelUp
    if (!pending) return

    set((state) => {
      const nextCoins = state.coins + pending.rewards.gold
      const nextMana = Math.min(MAX_MANA, state.mana + pending.rewards.mana)
      const nextManaUpdatedAt = nextMana >= MAX_MANA ? null : state.manaUpdatedAt
      saveMana(nextMana, nextManaUpdatedAt)
      saveGameState({
        level: state.level,
        expInLevel: state.expInLevel,
        coins: nextCoins,
        inventory: state.inventory,
        mana: nextMana,
        manaUpdatedAt: nextManaUpdatedAt,
      })
      return {
        coins: nextCoins,
        mana: nextMana,
        manaUpdatedAt: nextManaUpdatedAt,
        pendingLevelUp: null,
        showLevelUpPopup: false,
      }
    })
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
  markExplorationDiscovery: (stage, kind) => set((state) => {
    const key = kind === 'material'
      ? 'materialDiscovered'
      : kind === 'spirit'
        ? 'spiritDiscovered'
        : kind === 'regional'
          ? 'regionalEventDiscovered'
          : kind === 'treasure'
            ? 'treasureDiscovered'
            : 'merchantDiscovered'
    const currentStage = state.explorationProgressByStage[stage]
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
  gainExp: (delta) => {
    const amount = Math.max(0, Math.floor(delta))
    if (amount <= 0) return null
    let levelUpInfo: PendingLevelUp | null = null
    set((state) => {
      const nextLevel = state.level
      const nextExp = state.expInLevel + amount
      if (nextLevel >= 99) {
        return { level: 99, expInLevel: 0 }
      }

      let currentLevel = nextLevel
      let currentExp = nextExp
      while (currentExp >= (EXP_TO_NEXT[currentLevel] ?? 0) && currentLevel < 99) {
        const needed = EXP_TO_NEXT[currentLevel] ?? 0
        if (needed <= 0) break
        currentExp -= needed
        currentLevel += 1
      }

      const leveledUp = currentLevel > nextLevel
      if (!leveledUp) {
        return {
          level: currentLevel,
          expInLevel: currentLevel >= 99 ? 0 : currentExp,
        }
      }

      const crossedLevels = Array.from({ length: currentLevel - nextLevel }, (_, idx) => nextLevel + idx + 1)
      const rewardSummary = crossedLevels.reduce(
        (sum, reachedLevel) => {
          const reward = getLevelUpRewardsForLevel(reachedLevel)
          return {
            gold: sum.gold + reward.gold,
            mana: sum.mana + reward.mana,
          }
        },
        { gold: 0, mana: 0 },
      )
      const rewardGold = rewardSummary.gold
      const rewardMana = rewardSummary.mana
      const titleChanged = getLevelTitle(nextLevel) !== getLevelTitle(currentLevel)
      const unlockedRegions = [
        ...DUNGEONS.filter((dungeon) => nextLevel < dungeon.unlockLv && currentLevel >= dungeon.unlockLv).map((dungeon) => dungeon.name),
        ...REGIONS.filter((region) => nextLevel < region.unlockLevel && currentLevel >= region.unlockLevel).map((region) => region.name),
      ]
      const uniqueUnlockedRegions = Array.from(new Set(unlockedRegions))
      const newTitle = titleChanged ? getLevelTitle(currentLevel) : undefined
      levelUpInfo = {
        previousLevel: nextLevel,
        newLevel: currentLevel,
        title: getLevelTitle(currentLevel),
        titleChanged,
        rewards: {
          gold: rewardGold,
          mana: rewardMana,
          newTitle,
          unlockedRegions: uniqueUnlockedRegions,
        },
        popupKey: `${nextLevel}-${currentLevel}-${Date.now()}`,
      }

      const nextPendingLevelUp = state.pendingLevelUp
        ? {
            previousLevel: state.pendingLevelUp.previousLevel,
            newLevel: levelUpInfo.newLevel,
            title: getLevelTitle(levelUpInfo.newLevel),
            titleChanged:
              state.pendingLevelUp.titleChanged
              || getLevelTitle(state.pendingLevelUp.previousLevel) !== getLevelTitle(levelUpInfo.newLevel),
            rewards: {
              gold: state.pendingLevelUp.rewards.gold + levelUpInfo.rewards.gold,
              mana: state.pendingLevelUp.rewards.mana + levelUpInfo.rewards.mana,
              newTitle:
                (state.pendingLevelUp.titleChanged
                  || getLevelTitle(state.pendingLevelUp.previousLevel) !== getLevelTitle(levelUpInfo.newLevel))
                  ? getLevelTitle(levelUpInfo.newLevel)
                  : undefined,
              unlockedRegions: Array.from(new Set([
                ...state.pendingLevelUp.rewards.unlockedRegions,
                ...levelUpInfo.rewards.unlockedRegions,
              ])),
            },
            popupKey: `${state.pendingLevelUp.previousLevel}-${levelUpInfo.newLevel}-${Date.now()}`,
          }
        : levelUpInfo

      levelUpInfo = nextPendingLevelUp

      const nextState = {
        level: currentLevel,
        expInLevel: currentLevel >= 99 ? 0 : currentExp,
        pendingLevelUp: nextPendingLevelUp,
      }
      saveGameState({
        level: nextState.level,
        expInLevel: nextState.expInLevel,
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
    return loaded?.mana ?? (persistedGameState?.mana ?? INITIAL_MANA)
  })(),
  maxMana: MAX_MANA,
  manaRegenMs: MANA_REGEN_MS,
  manaUpdatedAt: (() => {
    const loaded = loadMana()
    return loaded?.manaUpdatedAt ?? (persistedGameState?.manaUpdatedAt ?? null)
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
  ensureExchangeCycle: () => set((state) => {
    const next = ensureExchangeStateFresh(state.exchange)
    if (next === state.exchange) return state
    saveExchangeState(next)
    return { exchange: next }
  }),
  refreshExchangeOffers: () => {
    const { exchange, coins } = get()
    const current = ensureExchangeStateFresh(exchange)
    if (current !== exchange) {
      saveExchangeState(current)
      set({ exchange: current })
    }
    if (current.refreshUsedCount >= EXCHANGE_MAX_REFRESH_PER_CYCLE) {
      return { ok: false, reason: 'limitReached' }
    }
    const refreshCost = EXCHANGE_REFRESH_COSTS[current.refreshUsedCount]
    if (coins < refreshCost) {
      return { ok: false, reason: 'insufficientCoins', cost: refreshCost }
    }
    get().spendCoins(refreshCost)
    const next: ExchangeState = {
      ...current,
      refreshUsedCount: current.refreshUsedCount + 1,
      offers: generateExchangeOffers(),
    }
    saveExchangeState(next)
    set({ exchange: next })
    return { ok: true, cost: refreshCost }
  },
  buyExchangeOffer: (offerId) => {
    const { exchange, coins } = get()
    const current = ensureExchangeStateFresh(exchange)
    if (current !== exchange) {
      saveExchangeState(current)
      set({ exchange: current })
    }
    const target = current.offers.find((offer) => offer.id === offerId)
    if (!target) return { ok: false, reason: 'notFound' }
    if (target.purchased) return { ok: false, reason: 'alreadyPurchased' }
    if (coins < target.costCoins) return { ok: false, reason: 'insufficientCoins' }

    get().spendCoins(target.costCoins)
    get().addItem(target.receiveItemId, target.receiveAmount)

    const next: ExchangeState = {
      ...current,
      offers: current.offers.map((offer) => (
        offer.id === offerId
          ? { ...offer, purchased: true }
          : offer
      )),
    }
    saveExchangeState(next)
    set({ exchange: next })
    return { ok: true }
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

    const today = getTodayLocalKey()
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
  completeTutorial: () => {
    saveTutorialCompleted(true)
    set({ tutorialCompleted: true })
  },
  resetTutorial: () => {
    saveTutorialCompleted(false)
    set({ tutorialCompleted: false })
  },
  scheduleState: initialScheduleState,
  scheduleMarket: initialScheduleMarket,
  preparedScheduleTradeIds: initialPreparedScheduleTradeIds,
  saveScheduleAssignment: (day, assignment) => {
    const current = get().scheduleState
    if (current.trip.status === 'inProgress' || current.trip.status === 'completed') return 'tripInProgress'
    if (assignment) {
      const error = validateScheduleAssignment(assignment, get().level)
      if (error) return error
    }
    const trip = {
      ...current.trip,
      status: current.trip.status === 'confirmed' ? 'draft' as const : current.trip.status,
      assignments: { ...current.trip.assignments, [day]: assignment },
      confirmedAt: current.trip.status === 'confirmed' ? null : current.trip.confirmedAt,
    }
    const next = { ...current, trip }
    try {
      saveScheduleState(next)
    } catch {
      return 'storage'
    }
    set({ scheduleState: next })
    return null
  },
  confirmScheduleTrip: () => {
    const current = get().scheduleState
    if (current.trip.status === 'inProgress' || current.trip.status === 'completed') return 'tripInProgress'
    for (const assignment of Object.values(current.trip.assignments)) {
      if (!assignment) return 'missingDays'
      const error = validateScheduleAssignment(assignment, get().level)
      if (error) return error
    }
    const next = {
      ...current,
      trip: { ...current.trip, status: 'confirmed' as const, confirmedAt: Date.now() },
    }
    try {
      saveScheduleState(next)
    } catch {
      return 'storage'
    }
    set({ scheduleState: next })
    return null
  },
  startScheduleActivity: (day) => {
    const current = get().scheduleState
    if (current.trip.status !== 'confirmed' && current.trip.status !== 'inProgress') return 'notConfirmed'
    if (current.trip.activeDay === day) return null
    if (current.trip.startedDays.includes(day)) return 'alreadyStarted'
    const currentDay = current.trip.currentDay ?? (current.trip.status === 'confirmed' ? SCHEDULE_WEEKDAYS[0].id : null)
    if (currentDay !== day) return 'notConfirmed'
    for (const assignment of Object.values(current.trip.assignments)) {
      if (!assignment) return 'missingDays'
      const error = validateScheduleAssignment(assignment, get().level)
      if (error) return error
    }
    const assignment = current.trip.assignments[day]
    if (!assignment) return 'missingDays'
    const validationError = validateScheduleAssignment(assignment, get().level)
    if (validationError) return validationError

    const actionDateKey = `${getLocalDateKey()}:${day}`
    const usage = current.actionUsage.dateKey === actionDateKey
      ? current.actionUsage
      : { dateKey: actionDateKey, used: 0 }
    const cost = getScheduleActivityCost(assignment.activity)
    if (usage.used + cost > SCHEDULE_ACTION_SETTINGS.dailyLimit) return 'dailyLimit'

    let nextMarket = get().scheduleMarket
    if (assignment.activity === 'trade') {
      if (nextMarket.tripId !== current.trip.id || nextMarket.day !== day) {
        nextMarket = {
          tripId: current.trip.id,
          day,
          phase: 'stocking',
          displayedProductId: null,
          salesCount: 0,
          revenue: 0,
          returnedCount: 0,
        }
      }
      const state = get()
      try {
        saveGameStateStrict({
          level: state.level,
          expInLevel: state.expInLevel,
          coins: state.coins,
          inventory: state.inventory,
          mana: state.mana,
          manaUpdatedAt: state.manaUpdatedAt,
          preparedScheduleTradeIds: state.preparedScheduleTradeIds,
          scheduleMarket: nextMarket,
        })
      } catch {
        return 'storage'
      }
      set({ scheduleMarket: nextMarket })
    }

    const next: ScheduleState = {
      actionUsage: { ...usage, used: usage.used + cost },
      trip: {
        ...current.trip,
        status: 'inProgress',
        startedDays: [...current.trip.startedDays, day],
        currentDay,
        activeDay: day,
      },
    }
    try {
      saveScheduleState(next)
    } catch {
      return 'storage'
    }
    set({
      scheduleState: next,
      ...(assignment.activity === 'trade'
        ? { scheduleMarket: nextMarket }
        : {}),
    })
    return null
  },
  closeScheduleMarket: () => {
    const state = get()
    const market = state.scheduleMarket
    const trip = state.scheduleState.trip
    const activeDay = trip.activeDay
    if (!activeDay || market.tripId !== trip.id || market.day !== activeDay) return false
    if (market.phase === 'settlement') return true
    if (market.phase !== 'stocking' && market.phase !== 'selling') return false
    const nextMarket: ScheduleMarketState = {
      ...market,
      phase: 'settlement',
      displayedProductId: null,
    }
    try {
      saveGameStateStrict({
        level: state.level,
        expInLevel: state.expInLevel,
        coins: state.coins,
        inventory: state.inventory,
        mana: state.mana,
        manaUpdatedAt: state.manaUpdatedAt,
        preparedScheduleTradeIds: state.preparedScheduleTradeIds,
        scheduleMarket: nextMarket,
      })
    } catch {
      return false
    }
    set({ scheduleMarket: nextMarket })
    return true
  },
  finishScheduleDay: (day) => {
    const current = get().scheduleState
    if (current.trip.status !== 'inProgress' || current.trip.currentDay !== day || current.trip.activeDay !== day) return false
    const assignment = current.trip.assignments[day]
    if (!assignment) return false
    if (assignment.activity === 'trade') {
      const market = get().scheduleMarket
      if (market.tripId !== current.trip.id || market.day !== day || market.phase !== 'settlement') return false
    }
    const currentIndex = SCHEDULE_WEEKDAYS.findIndex(item => item.id === day)
    const nextDay = SCHEDULE_WEEKDAYS[currentIndex + 1]?.id ?? null
    const next: ScheduleState = {
      ...current,
      actionUsage: nextDay
        ? { dateKey: `${getLocalDateKey()}:${nextDay}`, used: 0 }
        : current.actionUsage,
      trip: {
        ...current.trip,
        status: nextDay ? 'inProgress' : 'completed',
        completedDays: [...current.trip.completedDays, day],
        currentDay: nextDay,
        activeDay: null,
      },
    }
    try {
      saveScheduleState(next)
    } catch {
      return false
    }
    set({ scheduleState: next })
    return true
  },
  clearActiveScheduleActivity: () => {
    const current = get().scheduleState
    if (current.trip.activeDay === null) return
    const next = { ...current, trip: { ...current.trip, activeDay: null } }
    try {
      saveScheduleState(next)
    } catch {
      return
    }
    set({ scheduleState: next })
  },
  resetGameData: () => {
    const fresh = createFreshGameState()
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
      localStorage.removeItem(SCHEDULE_STORAGE_KEY)
    } catch {
      // ignore storage errors
    }
    clearSpiritSummonHistory()
    const refreshedExchange = createExchangeState()
    const refreshedCommunicationRewards = {
      dayKey: getTodayLocalKey(),
      claimedCountBySpiritId: {},
      usedTalkLineIndexesBySpiritId: {},
    }
    saveMana(fresh.mana, fresh.manaUpdatedAt)
    saveGameState(fresh)
    saveExchangeState(refreshedExchange)
    saveSpiritCommunicationRewardState(refreshedCommunicationRewards)
    const freshScheduleState = createEmptyScheduleState()
    saveScheduleState(freshScheduleState)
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
      screen: 'loading',
      scheduleState: freshScheduleState,
      scheduleMarket: fresh.scheduleMarket ?? createEmptyScheduleMarketState(),
      preparedScheduleTradeIds: fresh.preparedScheduleTradeIds ?? [],
      craftResult: null,
      pendingLevelUp: null,
      showLevelUpPopup: false,
      pendingHiddenStageJump: null,
      level: fresh.level,
      expInLevel: fresh.expInLevel,
      coins: fresh.coins,
      exchange: refreshedExchange,
      spiritCommunicationRewards: refreshedCommunicationRewards,
      inventory: fresh.inventory,
      craftedItems: {},
      magicStoneHints: {},
      runeRerollUnlocked: false,
      mana: fresh.mana,
      manaUpdatedAt: fresh.manaUpdatedAt,
      discoveredSpiritIds: [],
      seenDiscoveredSpiritCount: freshNotificationSeenState.seenDiscoveredSpiritCount,
      seenOwnedItemTypeCount: freshNotificationSeenState.seenOwnedItemTypeCount,
      seenUnlockedStageCount: freshNotificationSeenState.seenUnlockedStageCount,
      seenDiscoveredSpiritIds: freshNotificationSeenState.seenDiscoveredSpiritIds,
      seenOwnedItemIds: freshNotificationSeenState.seenOwnedItemIds,
      hiddenStageFirstClearByRegion: createInitialHiddenStageFirstClearByRegion(),
      explorationProgressByStage: createInitialExplorationProgressByStage(),
      tutorialCompleted: false,
    })
  },
  inventory: initialInventoryWithPersisted,
  craftedItems: persistedCraftedItems,
  magicStoneHints: persistedGameState?.magicStoneHints ?? {},
  runeRerollUnlocked: persistedGameState?.runeRerollUnlocked ?? false,
  sellMagicStone: (itemId) => {
    const state = get()
    const item = state.craftedItems[itemId]
    if (!item?.liquidSnapshot || (state.inventory[itemId] ?? 0) < 1) return { ok: false, reason: 'notOwned' }
    const price = getMagicStoneSalePrice(item).total
    const inventory = { ...state.inventory, [itemId]: state.inventory[itemId] - 1 }
    const coins = state.coins + price
    try {
      saveGameStateStrict({
        level: state.level, expInLevel: state.expInLevel, coins, inventory,
        mana: state.mana, manaUpdatedAt: state.manaUpdatedAt,
        preparedScheduleTradeIds: state.preparedScheduleTradeIds, scheduleMarket: state.scheduleMarket,
        craftedItems: state.craftedItems, magicStoneHints: state.magicStoneHints,
        runeRerollUnlocked: state.runeRerollUnlocked,
      })
    } catch (error) {
      console.error('마법석 판매를 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }
    set({ inventory, coins })
    return { ok: true, price }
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
        preparedScheduleTradeIds: state.preparedScheduleTradeIds, scheduleMarket: state.scheduleMarket,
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
  craftItemFromMaterials: (materialIds, ratios, liquidSnapshot, modifierId, mixTenths, runeBoard, targetTenths) => {
    const distinctMaterials = new Set(materialIds)
    const parsedBoard = runeBoard ? parseCraftRuneBoard(runeBoard, materialIds, modifierId) : null
    if (materialIds.length !== 3 || distinctMaterials.size !== 3 || !isValidCraftRatios(ratios) || materialIds.some((id) => !CRAFTING_MATERIALS.some((material) => material.id === id))
      || !isValidLiquidSnapshot(liquidSnapshot) || !Number.isInteger(mixTenths) || mixTenths < 0 || mixTenths > 1000 || !isMagicStoneTarget(targetTenths)
      || (parsedBoard?.version !== 3 && parsedBoard?.version !== 4 && parsedBoard?.version !== 5)
      || !Object.prototype.hasOwnProperty.call(MAGIC_STONE_TARGETS, modifierId)) {
      return { ok: false, reason: 'invalidSelection' }
    }

    const state = get()
    if (materialIds.some((id) => (state.inventory[id] ?? 0) < 1)) {
      return { ok: false, reason: 'insufficientMaterials' }
    }

    const recipeItem = createCraftedItem(materialIds, ratios, Math.random, modifierId)
    if (!recipeItem) return { ok: false, reason: 'invalidSelection' }
    let sequence = 1
    while (state.craftedItems[`${recipeItem.id}_${sequence}`] || state.inventory[`${recipeItem.id}_${sequence}`]) sequence += 1
    const targetMixTenths = targetTenths
    const rarity = getMagicStoneRarity(mixTenths, targetMixTenths, state.level)
    const craftedItem = { ...recipeItem, id: `${recipeItem.id}_${sequence}`, liquidSnapshot, mixTenths, targetMixTenths, rarity, ...(parsedBoard ? { runeBoard: parsedBoard } : {}) }
    const nextCraftedItems = { ...state.craftedItems, [craftedItem.id]: craftedItem }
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

    try {
      saveGameStateStrict({
        level: state.level,
        expInLevel: state.expInLevel,
        coins: state.coins,
        inventory: nextInventory,
        mana: state.mana,
        manaUpdatedAt: state.manaUpdatedAt,
        preparedScheduleTradeIds: state.preparedScheduleTradeIds,
        scheduleMarket: state.scheduleMarket,
        craftedItems: nextCraftedItems,
        magicStoneHints: nextHints,
      })
    } catch (error) {
      console.error('마법석을 저장하지 못했습니다.', error)
      return { ok: false, reason: 'storage' }
    }

    set({ inventory: nextInventory, craftedItems: nextCraftedItems, magicStoneHints: nextHints })
    return { ok: true, itemId: craftedItem.id }
  },
}))

export default useAppStore
