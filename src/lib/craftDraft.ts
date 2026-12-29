import { createCraftedItem, isStoneFrame, isValidCraftRatios } from '../data/itemCrafting'
import type { CraftRatios } from '../data/itemCrafting'
import { isMagicStoneTarget } from '../data/magicStoneBalance'
import { evaluateCraftBoard, getCoveredOrnaments, getSecondPriorityMaterialId, parsePuzzlePlacements, parseRunePuzzle } from './runeBoard'
import type { RuneLeaderShape, RunePlacement, RunePuzzle } from './runeBoard'
import { isGlowType, LEGACY_GLOW_POINTS, parseGlowPaint } from '../data/glowPowder'
import type { GlowPaint } from '../data/glowPowder'
import { isCrystalSeed } from '../data/crystal'
import { isStoneOrnament } from '../data/stoneOrnaments'
import type { StoneOrnament } from '../data/stoneOrnaments'

export type CraftDraft = {
  materialIds: [string, string, string]
  ratios: CraftRatios
  modifierId: string
  leaderShape: RuneLeaderShape
  puzzle: RunePuzzle
  placements: RunePlacement[]
  targetTenths: number
  glowPaint?: GlowPaint | null
  crystalSeed?: number
  selectedOrnament?: StoneOrnament
}

export function parseCraftDraft(value: unknown): CraftDraft | null {
  if (!value || typeof value !== 'object'
    || !('materialIds' in value) || !Array.isArray(value.materialIds) || value.materialIds.length !== 3
    || !value.materialIds.every((id: unknown) => typeof id === 'string')
    || !('ratios' in value) || !Array.isArray(value.ratios) || value.ratios.length !== 3
    || !value.ratios.every((ratio: unknown) => typeof ratio === 'number')
    || !('modifierId' in value) || typeof value.modifierId !== 'string'
    || !('leaderShape' in value) || (value.leaderShape !== 'corner' && value.leaderShape !== 'line')
    || ('frame' in value && value.frame !== null && !isStoneFrame(value.frame))
    || !('targetTenths' in value) || typeof value.targetTenths !== 'number' || !isMagicStoneTarget(value.targetTenths)
    || ('crystalSeed' in value && value.crystalSeed !== undefined && !isCrystalSeed(value.crystalSeed))
    || !('puzzle' in value) || !('placements' in value)) return null
  const materialIds: [string, string, string] = [value.materialIds[0], value.materialIds[1], value.materialIds[2]]
  const ratios: CraftRatios = [value.ratios[0], value.ratios[1], value.ratios[2]]
  if (!isValidCraftRatios(ratios) || !createCraftedItem(materialIds, ratios, () => 0, value.modifierId)) return null
  const parsedPuzzle = parseRunePuzzle(value.puzzle, value.leaderShape)
  if (!parsedPuzzle) return null
  const { frameMark: _frameMark, ...remainingPuzzle } = parsedPuzzle
  const puzzle: RunePuzzle = { ...remainingPuzzle, marks: [] }
  const secondaryId = getSecondPriorityMaterialId(materialIds, ratios, value.modifierId)
  const placements = parsePuzzlePlacements(value.placements, materialIds, value.modifierId, value.leaderShape, puzzle, secondaryId)
  if (!placements) return null
  const selectedOrnament = 'selectedOrnament' in value ? value.selectedOrnament : undefined
  if (selectedOrnament !== undefined && (!isStoneOrnament(selectedOrnament)
    || !getCoveredOrnaments(placements, value.modifierId, value.leaderShape, puzzle, secondaryId).some(mark => mark.kind === selectedOrnament))) return null
  let paint: GlowPaint | null = null
  if ('glowPaint' in value && value.glowPaint != null) {
    paint = parseGlowPaint(value.glowPaint)
    if (!paint) return null
  } else if ('powderCoating' in value && value.powderCoating && typeof value.powderCoating === 'object'
    && 'type' in value.powderCoating && isGlowType(value.powderCoating.type)) {
    paint = { type: value.powderCoating.type, points: LEGACY_GLOW_POINTS }
  }
  const powderCapacity = evaluateCraftBoard(placements, value.modifierId, value.leaderShape, puzzle, secondaryId).powderAmount
  if (paint && parsedPuzzle.powder && paint.points.length > (powderCapacity ?? 0)) return null
  return { materialIds, ratios, modifierId: value.modifierId, leaderShape: value.leaderShape, puzzle, placements,
    targetTenths: value.targetTenths, ...('crystalSeed' in value && isCrystalSeed(value.crystalSeed) ? { crystalSeed: value.crystalSeed } : {}),
    ...(isStoneOrnament(selectedOrnament) ? { selectedOrnament } : {}),
    ...(paint ? { glowPaint: paint } : {}) }
}
