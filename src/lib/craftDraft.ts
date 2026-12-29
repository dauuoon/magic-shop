import { createCraftedItem, isStoneFrame, isValidCraftRatios, isValidLiquidSnapshot } from '../data/itemCrafting'
import type { CraftRatios } from '../data/itemCrafting'
import { isMagicStoneTarget } from '../data/magicStoneBalance'
import { evaluateCraftBoard, getCoveredOrnaments, getSecondPriorityMaterialId, parseCraftRuneBoard, parsePuzzlePlacements, parseRunePuzzle, validRuneConnections } from './runeBoard'
import type { RuneLeaderShape, RunePlacement, RunePuzzle } from './runeBoard'
import { getGlowPowderPointLimit, isGlowType, LEGACY_GLOW_POINTS, parseGlowPaint } from '../data/glowPowder'
import type { GlowPaint } from '../data/glowPowder'
import { isCrystalSeed } from '../data/crystal'
import { isStoneOrnament } from '../data/stoneOrnaments'
import type { StoneOrnament } from '../data/stoneOrnaments'
import type { SpiritRarity } from '../types/game'

export type CrystalReveal = { liquidSnapshot: string; mixTenths: number; rarity?: SpiritRarity }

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
  crystalReveal?: CrystalReveal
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
  if (puzzle.connections && !validRuneConnections(puzzle.connections, placements, value.modifierId, value.leaderShape, secondaryId)) return null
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
  const board = evaluateCraftBoard(placements, value.modifierId, value.leaderShape, puzzle, secondaryId, isStoneOrnament(selectedOrnament) ? selectedOrnament : undefined)
  const powderCapacity = board.powderAmount
  if (paint && parsedPuzzle.connections && paint.points.length > getGlowPowderPointLimit(powderCapacity ?? 0)) return null
  if (paint && !parsedPuzzle.connections && parsedPuzzle.powder && paint.points.length > (powderCapacity ?? 0)) return null
  let crystalReveal: CraftDraft['crystalReveal']
  if ('crystalReveal' in value && value.crystalReveal !== undefined) {
    const reveal = value.crystalReveal
    if (!reveal || typeof reveal !== 'object'
      || !('liquidSnapshot' in reveal) || !isValidLiquidSnapshot(reveal.liquidSnapshot)
      || !('mixTenths' in reveal) || typeof reveal.mixTenths !== 'number' || !Number.isInteger(reveal.mixTenths)
      || reveal.mixTenths < 0 || reveal.mixTenths > 1000
      || ('rarity' in reveal && reveal.rarity !== 'common' && reveal.rarity !== 'rare' && reveal.rarity !== 'epic' && reveal.rarity !== 'legendary')
      || (puzzle.connections && !('rarity' in reveal))
      || !('crystalSeed' in value) || !isCrystalSeed(value.crystalSeed)
      || !parseCraftRuneBoard(board, materialIds, value.modifierId)) return null
    const rarity = 'rarity' in reveal ? reveal.rarity : undefined
    crystalReveal = { liquidSnapshot: reveal.liquidSnapshot, mixTenths: reveal.mixTenths,
      ...(rarity === 'common' || rarity === 'rare' || rarity === 'epic' || rarity === 'legendary' ? { rarity } : {}) }
  }
  return { materialIds, ratios, modifierId: value.modifierId, leaderShape: value.leaderShape, puzzle, placements,
    targetTenths: value.targetTenths, ...('crystalSeed' in value && isCrystalSeed(value.crystalSeed) ? { crystalSeed: value.crystalSeed } : {}),
    ...(isStoneOrnament(selectedOrnament) ? { selectedOrnament } : {}),
    ...(crystalReveal ? { crystalReveal } : {}),
    ...(paint ? { glowPaint: paint } : {}) }
}
