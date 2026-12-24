import { STONE_FRAMES } from './itemCrafting'
import type { CraftedItemDef, StoneFrame } from './itemCrafting'
import { BUYERS, buyerFeatureMatches } from './trade'
import type { AppraisalChoice, BidderId, BuyerId, PersonId } from './trade'
import { RUNE_EFFECT_NAMES } from '../lib/runeBoard'
import type { RuneEffect } from '../lib/runeBoard'
import { CRAFTING_MATERIALS } from './items'
import { STONE_ORNAMENTS } from './stoneOrnaments'
import type { StoneOrnament } from './stoneOrnaments'
import { BIDDER_IDS, BIDDER_PROFILES, isBidderId } from './bidderProfiles'
import { GLOW_POWDERS } from './glowPowder'
import type { GlowType } from './glowPowder'

export const APPRAISER_RELATIONSHIP_SETTINGS = {
  discoveryAffinity: 5,
  conversationAffinity: 0.1,
  stages: [
    { id: 'firstMeeting', name: '만나지 못함', minimum: 0, hearts: 0 },
    { id: 'awkward', name: '어색함', minimum: 10, hearts: 1 },
    { id: 'familiar', name: '친숙함', minimum: 20, hearts: 2 },
    { id: 'regular', name: '단골', minimum: 30, hearts: 3 },
  ],
} as const

export type RelationshipStage = typeof APPRAISER_RELATIONSHIP_SETTINGS.stages[number]['id']
export type AppraiserRelationship = {
  affinity: number
  stage: RelationshipStage
  discoveredPreferenceIds: string[]
  seenPreferenceIds: string[]
}
export type AppraiserRelationships = Record<PersonId, AppraiserRelationship>
export type AppraiserPreference = { id: string; label: string; detail: string } & (
  | { feature: 'material'; value: string }
  | { feature: 'frame'; value: StoneFrame }
  | { feature: 'engraving'; value: RuneEffect }
  | { feature: 'ornament'; value: StoneOrnament }
  | { feature: 'powder'; value: GlowType }
)
export type PreferenceDiscovery = { buyerId: BuyerId; preferenceId: string; label: string }
export const APPRAISER_IDS: readonly BuyerId[] = ['serena', 'edwin']
export const OTHER_PERSON_IDS = ['rowen'] as const
export const PERSON_IDS: readonly PersonId[] = [...APPRAISER_IDS, ...BIDDER_IDS, ...OTHER_PERSON_IDS]

export function getRelationshipStage(affinity: number) {
  return [...APPRAISER_RELATIONSHIP_SETTINGS.stages].reverse().find(stage => affinity >= stage.minimum)
    ?? APPRAISER_RELATIONSHIP_SETTINGS.stages[0]
}

export function getAppraiserHeartCount(affinity: number): number {
  return Math.floor(Math.min(100, Math.max(0, affinity)) * 3 / 100)
}

export function getAppraiserHeartFill(affinity: number, index: number): number {
  return Math.min(100, Math.max(0, Math.min(100, Math.max(0, affinity)) * 3 - index * 100))
}

export function createAppraiserRelationships(): AppraiserRelationships {
  const empty = (): AppraiserRelationship => ({ affinity: 0, stage: 'firstMeeting', discoveredPreferenceIds: [], seenPreferenceIds: [] })
  return {
    serena: empty(), edwin: empty(), heart: empty(), glow: empty(), epic: empty(),
    ward: empty(), square: empty(), magic: empty(), kian: empty(), silas: empty(), rowen: empty(),
  }
}

export function getPersonPreferences(person: PersonId): AppraiserPreference[] {
  if (person === 'rowen') return []
  const preferences = isBidderId(person) ? BIDDER_PROFILES[person] : BUYERS[person]
  return [
    ...preferences.preferredMaterials.map(value => {
      const name = CRAFTING_MATERIALS.find(material => material.id === value)?.name
      if (!name) throw new Error(`Unknown preferred material: ${value}`)
      return { id: `material:${value}`, feature: 'material' as const, value, label: `${name} 재료`, detail: name }
    }),
    { id: `frame:${preferences.preferredFrame}`, feature: 'frame' as const, value: preferences.preferredFrame,
      label: `${STONE_FRAMES[preferences.preferredFrame].name} 틀`, detail: STONE_FRAMES[preferences.preferredFrame].name },
    ...preferences.preferredEffects.map(value => ({
      id: `engraving:${value}`, feature: 'engraving' as const, value,
      label: `${RUNE_EFFECT_NAMES[value]} 각인`, detail: RUNE_EFFECT_NAMES[value],
    })),
    ...preferences.preferredOrnaments.map(value => ({
      id: `ornament:${value}`, feature: 'ornament' as const, value,
      label: `${STONE_ORNAMENTS[value].name} 장식`, detail: STONE_ORNAMENTS[value].name,
    })),
    { id: `powder:${preferences.preferredPowder}`, feature: 'powder' as const, value: preferences.preferredPowder,
      label: `${GLOW_POWDERS[preferences.preferredPowder].name} 가루`, detail: GLOW_POWDERS[preferences.preferredPowder].name },
  ]
}

export function getAppraiserPreferences(buyer: BuyerId): AppraiserPreference[] {
  return getPersonPreferences(buyer)
}

export function hasUnreadPreferences(record: AppraiserRelationship): boolean {
  return record.discoveredPreferenceIds.some(id => !record.seenPreferenceIds.includes(id))
}

export function discoverBidderPreferences(records: AppraiserRelationships, bidder: BidderId, item: CraftedItemDef, random = Math.random) {
  const record = records[bidder]
  const matches = getPersonPreferences(bidder).filter(preference => {
    if (record.discoveredPreferenceIds.includes(preference.id)) return false
    if (preference.feature === 'material') return item.craftedMaterialIds.includes(preference.value)
    if (preference.feature === 'frame') return (item.frame ?? 'classic') === preference.value
    if (preference.feature === 'engraving') return item.runeBoard?.effects.includes(preference.value) ?? false
    if (preference.feature === 'powder') return item.glowType === preference.value
    return item.runeBoard?.ornament === preference.value
  })
  if (!matches.length) return { records, discoveries: [] }
  const match = matches[Math.floor(random() * matches.length)]
  const affinity = Math.min(Number.MAX_SAFE_INTEGER, record.affinity + APPRAISER_RELATIONSHIP_SETTINGS.discoveryAffinity)
  return {
    records: { ...records, [bidder]: {
      ...record, affinity, stage: getRelationshipStage(affinity).id,
      discoveredPreferenceIds: [...record.discoveredPreferenceIds, match.id],
    } },
    discoveries: [match],
  }
}

export function discoverAppraiserPreference(records: AppraiserRelationships, buyerId: BuyerId,
  item: CraftedItemDef, feature: AppraisalChoice | null): { records: AppraiserRelationships; discoveries: PreferenceDiscovery[] } {
  if (!feature || !buyerFeatureMatches(item, feature, buyerId)) return { records, discoveries: [] }
  const record = records[buyerId]
  const matches = getAppraiserPreferences(buyerId).filter(preference => {
    if (record.discoveredPreferenceIds.includes(preference.id)) return false
    if (preference.feature === 'material') return typeof feature === 'object'
      ? preference.value === feature.materialId : item.craftedMaterialIds.includes(preference.value)
    if (preference.feature !== feature) return false
    if (feature === 'frame') return (item.frame ?? 'classic') === preference.value
    if (feature === 'engraving') return item.runeBoard?.effects.some(effect => effect === preference.value) ?? false
    if (feature === 'powder') return item.glowType === preference.value
    return item.runeBoard?.ornament === preference.value
  })
  if (!matches.length) return { records, discoveries: [] }
  const affinity = Math.min(Number.MAX_SAFE_INTEGER, record.affinity + APPRAISER_RELATIONSHIP_SETTINGS.discoveryAffinity * matches.length)
  return {
    records: { ...records, [buyerId]: {
      ...record, affinity, stage: getRelationshipStage(affinity).id,
      discoveredPreferenceIds: [...record.discoveredPreferenceIds, ...matches.map(preference => preference.id)],
    } },
    discoveries: matches.map(preference => ({ buyerId, preferenceId: preference.id, label: preference.label })),
  }
}

export function parseAppraiserRelationships(value: unknown): AppraiserRelationships {
  const result = createAppraiserRelationships()
  if (value === undefined) return result
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    console.warn('저장된 감정사 관계 기록이 올바르지 않아 빈 기록으로 복원합니다.')
    return result
  }
  for (const id of PERSON_IDS) {
    const record = (value as Record<string, unknown>)[id]
    if (record === undefined) continue
    if (!record || typeof record !== 'object' || Array.isArray(record)) {
      console.warn('감정사 관계 기록을 복원하지 못했습니다.')
      continue
    }
    const data = record as Record<string, unknown>
    const valid = getPersonPreferences(id).map(entry => entry.id)
    if (typeof data.affinity !== 'number' || !Number.isFinite(data.affinity)
      || data.affinity < 0 || data.affinity > Number.MAX_SAFE_INTEGER
      || !Array.isArray(data.discoveredPreferenceIds) || !Array.isArray(data.seenPreferenceIds)) {
      console.warn('감정사 호감도 또는 취향 기록이 올바르지 않습니다.')
      continue
    }
    const discoveredPreferenceIds = [...new Set(data.discoveredPreferenceIds.filter((entry): entry is string => typeof entry === 'string' && valid.includes(entry)))]
    const seenPreferenceIds = [...new Set(data.seenPreferenceIds.filter((entry): entry is string => typeof entry === 'string' && discoveredPreferenceIds.includes(entry)))]
    const affinity = data.affinity
    result[id] = { affinity, stage: getRelationshipStage(affinity).id, discoveredPreferenceIds, seenPreferenceIds }
  }
  return result
}

export function getAppraiserClue(buyer: BuyerId, record: AppraiserRelationship, item?: CraftedItemDef): string {
  const familiar = getRelationshipStage(record.affinity).id !== 'firstMeeting'
  const greeting = record.stage === 'regular' ? '단골 손님, 반가워요. ' : ''
  if (buyer === 'edwin') {
    const preferred = STONE_FRAMES[BUYERS.edwin.preferredFrame].name
    if (!familiar || !record.discoveredPreferenceIds.includes(`frame:${BUYERS.edwin.preferredFrame}`)) return '틀의 마감을 가까이 살펴보고 싶군요.'
    if (!item) return `${greeting}${preferred} 틀을 좋아해요. 그런 마법석이라면 모서리를 보여주세요.`
    return buyerFeatureMatches(item, 'frame', buyer)
      ? `${greeting}${preferred} 틀이군요. 모서리를 가까이 보여주세요.`
      : `${greeting}제가 좋아하는 건 ${preferred} 틀이지요. 이 마법석의 ${STONE_FRAMES[item.frame ?? 'classic'].name} 틀도 살펴봅시다.`
  }
  const knownEffects = BUYERS.serena.preferredEffects.filter(effect => record.discoveredPreferenceIds.includes(`engraving:${effect}`))
  if (!familiar || !knownEffects.length) return item && !item.runeBoard?.effects.length
    ? '이 마법석의 표면을 살펴볼까요? 저는 각인의 빛을 눈여겨봐요.'
    : '각인의 빛을 가까이 살펴보고 싶어요.'
  const preferred = RUNE_EFFECT_NAMES[knownEffects[0]]
  if (!item) return `${greeting}${preferred} 각인을 좋아해요. 그런 마법석을 만나면 가운데를 보여주세요.`
  const matchingEffect = item.runeBoard?.effects.find(effect => knownEffects.includes(effect))
  return matchingEffect
    ? `${greeting}${RUNE_EFFECT_NAMES[matchingEffect]} 각인이 있군요! 돋보기로 가운데를 보여주세요.`
    : `${greeting}이 마법석에는 제가 찾는 ${preferred} 각인이 없네요. 다음에는 그 각인이 든 마법석을 보여주세요.`
}
