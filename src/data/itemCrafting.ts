import { CRAFTING_MATERIALS } from './items'
import type { ItemDef, SpiritRarity } from '../types/game'
import type { RuneBoard } from '../lib/runeBoard'
import type { OrnamentPosition } from './stoneOrnaments'
import type { GlowPoint, GlowType } from './glowPowder'

export type CraftRatios = [number, number, number]
export const INITIAL_CRAFT_RATIOS: CraftRatios = [40, 30, 30]

export const STONE_FRAMES = {
  classic: { name: '육각형', image: 'assets/particle/stone_frame_pearl_white.png?v=5' },
  rounded: { name: '사각형', image: 'assets/particle/stone_frame2_pearl_white.png?v=4' },
  // Keep the original ID so previously crafted stones retain their selected frame.
  circle: { name: '다이아몬드', image: 'assets/particle/stone_frame3_pearl_white.png?v=6' },
} as const
export type StoneFrame = keyof typeof STONE_FRAMES
export const SELECTABLE_STONE_FRAMES = ['classic', 'rounded'] as const satisfies readonly StoneFrame[]
export const isStoneFrame = (value: unknown): value is StoneFrame =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(STONE_FRAMES, value)

export function isValidLiquidSnapshot(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 100_000 && /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
}

const MATERIAL_MODIFIERS: Record<string, string> = {
  flower: '향기로운',
  leaf: '싱그러운',
  soil: '묵직한',
  water: '투명한',
  fire: '열정적인',
  wind: '시원한',
  star: '빛나는',
  moon: '은은한',
  light: '타오르는',
  magic: '신비로운',
  ether: '몽환적인',
  gem: '고귀한',
}

export type CraftNamePreview = {
  baseName: string
  candidateNames: string[]
}

export type CraftedItemDef = ItemDef & {
  craftedMaterialIds: [string, string, string]
  modifierMaterialId: string
  craftRatios?: CraftRatios
  liquidSnapshot?: string
  crystalSeed?: number
  frame?: StoneFrame
  ornamentPosition?: OrnamentPosition
  rarity?: SpiritRarity
  mixTenths?: number
  targetMixTenths?: number
  runeBoard?: RuneBoard
  glowType?: GlowType | null
  glowPoints?: GlowPoint[]
  connectionScore?: 0 | 1 | 2
}

export const RUNE_REROLL_UNLOCK_COST = 1500

export function isCraftedItem(item: ItemDef | CraftedItemDef): item is CraftedItemDef {
  return 'craftedMaterialIds' in item
    && Array.isArray(item.craftedMaterialIds)
    && item.craftedMaterialIds.length === 3
    && typeof item.modifierMaterialId === 'string'
}

export function isValidCraftRatios(ratios: CraftRatios): boolean {
  return ratios.length === 3 && ratios.every((value) => Number.isInteger(value) && value >= 20 && value <= 60 && value % 5 === 0)
    && ratios.reduce((sum, value) => sum + value, 0) === 100
}

export function moveCraftBoundary(ratios: CraftRatios, boundary: 0 | 1, position: number): CraftRatios {
  const next: CraftRatios = [...ratios]
  const start = boundary === 0 ? 0 : ratios[0]
  const pairTotal = ratios[boundary] + ratios[boundary + 1]
  const min = Math.max(20, pairTotal - 60)
  const max = Math.min(60, pairTotal - 20)
  const snapped = Math.round((position - start) / 5) * 5
  const left = Math.max(min, Math.min(max, snapped))
  next[boundary] = left
  next[boundary + 1] = pairTotal - left
  return next
}

const getOrderedMaterials = (materialIds: string[]) => materialIds
  .map((id, index) => ({
    id,
    material: CRAFTING_MATERIALS.find((entry) => entry.id === id),
    index,
  }))
  .sort((left, right) => (left.material?.name ?? '').localeCompare(right.material?.name ?? '', 'ko'))

export function getCraftNamePreview(materialIds: string[], ratios: CraftRatios): CraftNamePreview | null {
  if (materialIds.length !== 3 || new Set(materialIds).size !== 3 || !isValidCraftRatios(ratios)) return null

  const ordered = materialIds.map((id, index) => ({
    id,
    ratio: ratios[index],
    material: CRAFTING_MATERIALS.find((entry) => entry.id === id),
  }))
  if (ordered.some((entry) => !entry.material)) return null

  const byName = [...ordered].sort((left, right) => {
    const leftName = left.material?.name ?? ''
    const rightName = right.material?.name ?? ''
    return leftName.localeCompare(rightName, 'ko')
  })
  const baseName = byName.map((entry) => entry.material?.name ?? '').join('')
  const maxRatio = Math.max(...ratios)
  const candidateNames = byName
    .filter((entry) => entry.ratio === maxRatio)
    .map((entry) => `${MATERIAL_MODIFIERS[entry.id]} ${baseName}`)

  return { baseName, candidateNames }
}

export function createCraftedItem(
  materialIds: [string, string, string],
  ratios: CraftRatios,
  random: () => number = Math.random,
  fixedModifierId?: string,
): CraftedItemDef | null {
  const preview = getCraftNamePreview(materialIds, ratios)
  if (!preview) return null

  const maxRatio = Math.max(...ratios)
  const leadingMaterials = materialIds.filter((_, index) => ratios[index] === maxRatio)
  const orderedMaterials = getOrderedMaterials(materialIds)
  const orderedLeadingMaterials = orderedMaterials.filter((entry) => ratios[entry.index] === maxRatio)
  const selectedMaterial = fixedModifierId === undefined
    ? leadingMaterials.length === 1
      ? leadingMaterials[0]
      : orderedLeadingMaterials[Math.floor(random() * orderedLeadingMaterials.length)]?.id
    : leadingMaterials.includes(fixedModifierId) ? fixedModifierId : undefined

  if (!selectedMaterial) return null

  const orderedIds = orderedMaterials.map((entry) => entry.id)
  const modifier = MATERIAL_MODIFIERS[selectedMaterial]
  return {
    id: `crafted_${orderedIds.join('_')}_${selectedMaterial}`,
    name: `${modifier} ${preview.baseName}`,
    category: '기타',
    craftedMaterialIds: [...materialIds],
    modifierMaterialId: selectedMaterial,
    craftRatios: [...ratios],
  }
}
