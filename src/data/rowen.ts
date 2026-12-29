import { isStoneFrame } from './itemCrafting'
import type { StoneFrame } from './itemCrafting'
import { REGIONS } from './regions'
import { CRAFTING_MATERIALS } from './items'
import type { RelationshipStage } from './appraiserRelationships'

export const ROWEN = {
  id: 'rowen',
  name: '로웬',
  englishName: 'Rowen',
  occupation: '우편배달부',
  englishOccupation: 'Traveling Courier',
  introduction: '여러 지역을 돌며 편지를 전하는 우편배달부.\n종종 편지 말고도 부탁하러 마법 상점에 들르곤 한다.',
  portrait: 'assets/character/auction/rowen.png',
} as const

export const ROWEN_CONVERSATION_LINES: Record<RelationshipStage, readonly string[]> = {
  firstMeeting: [
    '안녕하세요. 오늘도 편지를 전하러 왔어요.',
    '다음 마을까지 서둘러 가야 해요. 바람이 좋으면 금방 도착할 거예요.',
    '답장이 있으면 맡겨 주세요. 소중히 전해 드릴게요.',
  ],
  awkward: [
    '다시 뵈니 반가워요. 오늘도 마을은 평온했어요.',
    '편지를 받을 분의 표정을 떠올리면 발걸음이 가벼워져요.',
    '바쁘시더라도 잠깐 쉬어 가세요. 저도 그러려고요.',
  ],
  familiar: [
    '여기 들르면 먼 길의 피로가 조금 풀려요. 고마워요.',
    '소식이 궁금한 분이 있으면 말씀해 주세요. 다음에 전해 드릴게요.',
    '제 이야기도 들어 주셔서 고마워요. 다음 길이 더 든든하겠어요.',
  ],
  regular: [
    '다녀왔어요. 이곳에 오면 꼭 집에 돌아온 기분이에요.',
    '언제나 반갑게 맞아 주셔서 고마워요. 저도 힘이 돼 드릴게요.',
    '오늘은 서두르지 않을래요. 잠시 함께 쉬어 가요.',
  ],
}

export const ROWEN_VISIT_CHANCE = 0.4
export const ROWEN_REWARD = 100
export const ROWEN_MATERIAL_REWARD = 50
export const ROWEN_MATERIAL_COUNT = 3
export const ROWEN_REQUEST_AFFINITY = 0.1
export const ROWEN_GIFT_CHANCE = 0.25

export type RowenRequest =
  | { regionId: string; frame: StoneFrame }
  | { regionId: string; materialId: string; amount: number }

export type RowenGift =
  | { kind: 'auctionTicket'; amount: 1 }
  | { kind: 'material'; materialId: string; amount: 1 | 3 }

export type RowenState = {
  visits: Record<string, number>
  request: RowenRequest | null
  seenAffinity: number
  gift?: RowenGift
  met?: boolean
}

export function parseRowenState(value: unknown, legacySeenAffinity = 0): RowenState {
  const fallbackSeenAffinity = Number.isFinite(legacySeenAffinity) && legacySeenAffinity >= 0 ? legacySeenAffinity : 0
  const empty: RowenState = { visits: {}, request: null, seenAffinity: fallbackSeenAffinity }
  if (value === undefined) return empty
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    console.warn('로웬 방문 기록이 올바르지 않습니다.')
    return empty
  }
  const raw = value as Record<string, unknown>
  const visits: Record<string, number> = {}
  if (raw.visits && typeof raw.visits === 'object' && !Array.isArray(raw.visits)) {
    for (const region of REGIONS) {
      const count = (raw.visits as Record<string, unknown>)[region.id]
      if (typeof count === 'number' && Number.isSafeInteger(count) && count >= 0) visits[region.id] = count
    }
  }
  let request: RowenState['request'] = null
  if (raw.request && typeof raw.request === 'object' && !Array.isArray(raw.request)) {
    const candidate = raw.request as Record<string, unknown>
    if (typeof candidate.regionId === 'string' && REGIONS.some(region => region.id === candidate.regionId)) {
      if (isStoneFrame(candidate.frame)) {
        const region = REGIONS.find(entry => entry.id === candidate.regionId)
        const material = region?.dropTable.find(drop => drop.weight >= 10 && CRAFTING_MATERIALS.some(item => item.id === drop.itemId))
        if (material) request = { regionId: candidate.regionId, materialId: material.itemId, amount: ROWEN_MATERIAL_COUNT }
      } else if (typeof candidate.materialId === 'string' && CRAFTING_MATERIALS.some(item => item.id === candidate.materialId)
        && typeof candidate.amount === 'number' && Number.isSafeInteger(candidate.amount) && candidate.amount > 0) {
        request = { regionId: candidate.regionId, materialId: candidate.materialId, amount: candidate.amount }
      }
    }
    if (!request) console.warn('로웬 의뢰 기록이 올바르지 않습니다.')
  }
  let gift: RowenGift | undefined
  if (raw.gift !== undefined) {
    if (raw.gift && typeof raw.gift === 'object' && !Array.isArray(raw.gift)) {
      const candidate = raw.gift as Record<string, unknown>
      if (candidate.kind === 'auctionTicket' && candidate.amount === 1) gift = { kind: 'auctionTicket', amount: 1 }
      if (candidate.kind === 'material' && (candidate.amount === 1 || candidate.amount === 3) && typeof candidate.materialId === 'string'
        && CRAFTING_MATERIALS.some(item => item.id === candidate.materialId)) {
        gift = { kind: 'material', materialId: candidate.materialId, amount: candidate.amount }
      }
    }
    if (!gift) console.warn('로웬 선물 기록이 올바르지 않습니다.')
  }
  let seenAffinity = fallbackSeenAffinity
  if (raw.seenAffinity !== undefined) {
    if (typeof raw.seenAffinity === 'number' && Number.isFinite(raw.seenAffinity) && raw.seenAffinity >= 0) {
      seenAffinity = raw.seenAffinity
    } else {
      console.warn('로웬 호감도 확인 기록이 올바르지 않습니다.')
    }
  }
  return { visits, request, seenAffinity, ...(gift ? { gift } : {}), ...(raw.met === true ? { met: true } : {}) }
}
