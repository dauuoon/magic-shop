import type { SpiritRarity } from '../types/game'

// Percentages are stored in tenths of a percentage point.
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

export function getMagicStoneRarity(mixTenths: number, targetTenths: number): SpiritRarity {
  const difference = Math.abs(mixTenths - targetTenths)
  if (difference <= 10) return 'legendary'
  if (difference <= 30) return 'epic'
  if (difference <= 60) return 'rare'
  return 'common'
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
