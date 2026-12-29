import type { SpiritRarity } from '../types/game'
import { REGIONS } from './regions'

// Legacy targets are retained for existing stones and their discovered hints.
export const MAGIC_STONE_TARGETS: Readonly<Record<string, number>> = {
  flower: 243,
  leaf: 192,
  soil: 344,
  water: 392,
  fire: 226,
  wind: 147,
  star: 214,
  moon: 362,
  light: 275,
  magic: 293,
  ether: 318,
  gem: 261,
}

const TARGET_BAND_STARTS = [300, 500, 700, 900] as const
const COMMON_DROP_WEIGHT = 10

export function getMagicStoneTargetWeights(materialIds: readonly string[]): number[] {
  if (materialIds.length !== 3 || new Set(materialIds).size !== 3) {
    throw new Error('목표 혼합도를 정하려면 서로 다른 재료 3종이 필요합니다.')
  }
  const levels = REGIONS.map((region) => region.unlockLevel)
  const firstLevel = Math.min(...levels)
  const lastLevel = Math.max(...levels)
  const difficulty = materialIds.reduce((sum, id) => {
    const availableLevels = REGIONS
      .filter((region) => region.dropTable.some((drop) => drop.itemId === id && drop.weight >= COMMON_DROP_WEIGHT))
      .map((region) => region.unlockLevel)
    if (availableLevels.length === 0) throw new Error(`재료의 획득 난이도를 찾을 수 없습니다: ${id}`)
    return sum + (Math.min(...availableLevels) - firstLevel) / (lastLevel - firstLevel)
  }, 0) / materialIds.length
  return TARGET_BAND_STARTS.map((_, index) => (4 - index) * (1 - difficulty) + (index + 1) * difficulty)
}

export function rollMagicStoneTarget(materialIds: readonly string[], random = Math.random): number {
  const weights = getMagicStoneTargetWeights(materialIds)
  let roll = random() * weights.reduce((sum, weight) => sum + weight, 0)
  const index = weights.findIndex((weight) => {
    roll -= weight
    return roll < 0
  })
  if (index < 0) throw new Error('목표 혼합도 구간을 선택하지 못했습니다.')
  return TARGET_BAND_STARTS[index] + Math.floor(random() * 100)
}

export function isMagicStoneTarget(targetTenths: number): boolean {
  return Number.isInteger(targetTenths)
    && TARGET_BAND_STARTS.some((start) => targetTenths >= start && targetTenths < start + 100)
}

export function getMagicStoneGoalHalfWidth(level: number): number {
  if (level < 5) return 60
  if (level < 10) return 30
  return 10
}

export function getMagicStoneRarity(mixTenths: number, targetTenths: number, level: number): SpiritRarity {
  const difference = Math.abs(mixTenths - targetTenths)
  const halfWidth = getMagicStoneGoalHalfWidth(level)
  if (difference <= halfWidth) return 'legendary'
  if (difference <= halfWidth * 3) return 'epic'
  if (difference <= halfWidth * 6) return 'rare'
  return 'common'
}

export function getMagicStoneRarityOdds(mixTenths: number, targetTenths: number, level: number, connectionScore: 0 | 1 | 2): Record<SpiritRarity, number> {
  const odds: Record<SpiritRarity, number> = { common: 70, rare: 23, epic: 6, legendary: 1 }
  if (connectionScore >= 1) {
    odds.rare += 2
    odds.epic += 1
    odds.legendary += .5
  }
  if (connectionScore === 2) {
    odds.rare += 3
    odds.epic += 2
    odds.legendary += 1
  }
  const bonus = getMagicStoneRarity(mixTenths, targetTenths, level)
  if (bonus !== 'common') odds[bonus] += 5
  odds.common = 100 - odds.rare - odds.epic - odds.legendary
  return odds
}

export function rollMagicStoneRarity(mixTenths: number, targetTenths: number, level: number, connectionScore: 0 | 1 | 2, random = Math.random): SpiritRarity {
  const value = random()
  if (!Number.isFinite(value) || value < 0 || value >= 1) throw new Error('마법석 희귀도 추첨값이 올바르지 않습니다.')
  const odds = getMagicStoneRarityOdds(mixTenths, targetTenths, level, connectionScore)
  let roll = value * 100
  for (const rarity of ['common', 'rare', 'epic', 'legendary'] as const) {
    roll -= odds[rarity]
    if (roll < 0) return rarity
  }
  throw new Error('마법석 희귀도를 추첨하지 못했습니다.')
}

export function formatMagicStoneTargetHint(mixTenths: number, targetTenths: number): string {
  return formatDiscoveredMagicStoneTarget(targetTenths, getMagicStoneHintMask(mixTenths, targetTenths))
}

export function getMagicStoneHintMask(mixTenths: number, targetTenths: number): number {
  const placeValues = [100, 10, 1]
  return placeValues.reduce((mask, place, index) => (
    Math.floor(targetTenths / place) % 10 === Math.floor(mixTenths / place) % 10
      ? mask | (1 << index)
      : mask
  ), 0)
}

export function formatDiscoveredMagicStoneTarget(targetTenths: number, mask: number): string {
  const digits = [100, 10, 1].map((place, index) => (
    mask & (1 << index) ? String(Math.floor(targetTenths / place) % 10) : '?'
  ))
  return `${digits[0]}${digits[1]}.${digits[2]}%`
}
