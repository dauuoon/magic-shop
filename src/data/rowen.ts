import { isStoneFrame } from './itemCrafting'
import type { StoneFrame } from './itemCrafting'
import { REGIONS } from './regions'
import type { RelationshipStage } from './appraiserRelationships'

export const ROWEN = {
  id: 'rowen',
  name: '로웬',
  englishName: 'Rowen',
  occupation: '우편배달부',
  englishOccupation: 'Traveling Courier',
  introduction: '다섯 지역을 돌며 편지와 작은 소포를 전하는 우편배달부. 다음 마을로 떠나기 전, 답장이 있는지 물으러 마법 상점에 들르곤 한다.',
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

export const ROWEN_VISIT_CHANCE = 0.3
export const ROWEN_VISITS_PER_REGION = 3
export const ROWEN_REWARD = 100

export type RowenState = {
  visits: Record<string, number>
  request: { regionId: string; frame: StoneFrame } | null
}

export function parseRowenState(value: unknown): RowenState {
  const empty: RowenState = { visits: {}, request: null }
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
      if (typeof count === 'number' && Number.isInteger(count) && count >= 0 && count <= ROWEN_VISITS_PER_REGION) visits[region.id] = count
    }
  }
  let request: RowenState['request'] = null
  if (raw.request && typeof raw.request === 'object' && !Array.isArray(raw.request)) {
    const candidate = raw.request as Record<string, unknown>
    if (typeof candidate.regionId === 'string' && REGIONS.some(region => region.id === candidate.regionId) && isStoneFrame(candidate.frame)) {
      // Older requests could ask for a frame that is no longer craftable.
      request = { regionId: candidate.regionId, frame: candidate.frame === 'circle' ? 'classic' : candidate.frame }
    } else console.warn('로웬 의뢰 기록이 올바르지 않습니다.')
  }
  return { visits, request }
}
