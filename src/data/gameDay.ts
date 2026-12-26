import { addCalendarDays, isDay, localDay } from './mail'
import type { SpiritRarity } from '../types/game'

export type ExplorationResult = {
  exp: number
  gold: number
  materials: number
  mana: number
  auctionTickets: number
  etcRewards: Array<{ id: string; name: string; count: number; iconSrc: string; rarity: SpiritRarity }>
  itemRewards: Array<{ id: string; name: string; count: number; iconSrc: string; category: '재료' | '기타'; rarity: SpiritRarity }>
}

export type PendingDayResult =
  | { kind: 'exploration'; stage: 1 | 2 | 3 | 4 | 5; result: ExplorationResult }
  | { kind: 'craft'; itemId: string; materialIds: [string, string, string] }
  | { kind: 'appraisal'; itemId: string }
  | { kind: 'auction'; itemId: string }

export type Weather = 'clear' | 'rain' | 'wind'

export type GameDay = {
  day: number
  date: string
  activities: number
  pending: PendingDayResult | null
  weather: Weather
}

export function isExplorationResult(result: ExplorationResult): boolean {
  const isReward = (reward: ExplorationResult['etcRewards'][number]) => reward && typeof reward.id === 'string'
    && typeof reward.name === 'string' && typeof reward.iconSrc === 'string'
    && Number.isSafeInteger(reward.count) && reward.count > 0
    && ['common', 'rare', 'epic', 'legendary'].includes(reward.rarity)
  return Boolean(result && typeof result === 'object'
    && [result.exp, result.gold, result.materials, result.mana, result.auctionTickets]
      .every(amount => Number.isSafeInteger(amount) && amount >= 0)
    && Array.isArray(result.itemRewards) && result.itemRewards.every(reward =>
      isReward(reward) && (reward.category === '재료' || reward.category === '기타'))
    && Array.isArray(result.etcRewards) && result.etcRewards.every(isReward))
}

export function initialGameDay(visitDays: string[] | null | undefined): GameDay {
  return { day: Math.max(1, visitDays?.length ?? 0), date: localDay(), activities: 0, pending: null, weather: 'clear' }
}

export function parseGameDay(value: unknown): GameDay | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const raw = value as Partial<GameDay>
  if (raw.weather !== undefined && raw.weather !== 'clear' && raw.weather !== 'rain' && raw.weather !== 'wind') return null
  const day = { ...raw, weather: raw.weather ?? 'clear' } as GameDay
  if (!Number.isSafeInteger(day.day) || day.day < 1 || !isDay(day.date)
    || !Number.isInteger(day.activities) || day.activities < 0 || day.activities > 3) return null
  if (day.pending === null) return day.activities < 3 ? day : null
  if (day.activities !== 3 || !day.pending || typeof day.pending !== 'object') return null
  const pending = day.pending
  if (pending.kind === 'exploration') {
    if (![1, 2, 3, 4, 5].includes(pending.stage) || !isExplorationResult(pending.result)) return null
  } else if (pending.kind === 'craft') {
    if (typeof pending.itemId !== 'string' || !Array.isArray(pending.materialIds)
      || pending.materialIds.length !== 3 || !pending.materialIds.every(id => typeof id === 'string')) return null
  } else if (pending.kind === 'appraisal' || pending.kind === 'auction') {
    if (typeof pending.itemId !== 'string') return null
  } else return null
  return day
}

export function pickWeather(random = Math.random): Weather {
  const roll = random()
  return roll < 0.6 ? 'clear' : roll < 0.8 ? 'rain' : 'wind'
}

export function nextGameDay(day: GameDay): GameDay {
  return { day: day.day + 1, date: addCalendarDays(day.date, 1), activities: 0, pending: null, weather: pickWeather() }
}
