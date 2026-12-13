import { CRAFTING_MATERIALS } from './items'
import { RECIPES } from './recipes'

export type CraftRatios = [number, number, number]
export const INITIAL_CRAFT_RATIOS: CraftRatios = [40, 30, 30]

const STAR_FOOTPRINT_VARIANTS: Record<string, string> = {
  star: 'star_footprint_bright',
  soil: 'star_footprint_old',
  wind: 'star_footprint_deep',
}

export function getOrderedCraftMaterials(materialIds: string[]): string[] {
  const recipe = RECIPES.find((entry) => (
    entry.resultItemId === 'star_footprint'
    && entry.ingredientIds.length === materialIds.length
    && [...entry.ingredientIds].sort().join('|') === [...materialIds].sort().join('|')
  ))
  if (recipe) return [...recipe.ingredientIds]
  return CRAFTING_MATERIALS.filter((material) => materialIds.includes(material.id)).map((material) => material.id)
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

export function getCraftResultItemId(materialIds: string[], ratios: CraftRatios): string | null {
  const ordered = getOrderedCraftMaterials(materialIds)
  if (ordered.join('|') !== 'star|soil|wind' || !isValidCraftRatios(ratios)) return null
  const max = Math.max(...ratios)
  const min = Math.min(...ratios)
  if (max - min <= 1 || ratios.filter((value) => value === max).length > 1) return 'star_footprint'
  return STAR_FOOTPRINT_VARIANTS[materialIds[ratios.indexOf(max)]] ?? null
}
