import { PERSON_IDS } from './appraiserRelationships'
import type { BuyerId, PersonId } from './trade'
import type { RelationshipStage } from './appraiserRelationships'
import { BIDDER_PROFILES, isBidderId } from './bidderProfiles'
import { ROWEN_CONVERSATION_LINES } from './rowen'

export const APPRAISER_CONVERSATION_DAILY_LIMIT = 3
export const APPRAISER_CONVERSATION_COST = 10

export const APPRAISER_INTRODUCTIONS: Record<BuyerId, string> = {
  serena: '안녕하세요.\n마법석을 차근차근 살펴보는 감정사 세레나예요.',
  edwin: '반갑습니다.\n마법석을 세심하게 살펴보는 감정사 에드윈입니다.',
}

export const APPRAISER_CONVERSATION_LINES: Record<BuyerId, Record<RelationshipStage, readonly string[]>> = {
  serena: {
    firstMeeting: [
      '처음에는 누구나 서툴러요.\n천천히 해도 괜찮답니다.',
      '오늘의 작은 한 걸음도\n소중한 빛이 될 거예요.',
      '잠시 쉬어 가도 괜찮아요.\n마음에도 숨 쉴 시간이 필요하니까요.',
    ],
    awkward: [
      '다시 만나서 반가워요.\n오늘도 당신의 속도로 걸어 봐요.',
      '잘되지 않은 날에도\n애쓴 마음은 사라지지 않아요.',
      '조금 돌아가더라도 괜찮아요.\n그 길에서만 만나는 빛도 있거든요.',
    ],
    familiar: [
      '당신은 늘 애쓰고 있네요.\n오늘은 스스로에게도 다정해져요.',
      '마음이 흐린 날에는\n제가 잠시 곁에 있어 드릴게요.',
      '작은 기쁨 하나면 충분해요.\n우리 함께 천천히 찾아봐요.',
    ],
    regular: [
      '어서 와요, 기다렸어요.\n오늘도 여기서는 편히 쉬어 가요.',
      '당신이 어떤 하루를 보냈든\n저는 당신 편이에요.',
      '반짝이지 않는 날에도\n당신의 소중함은 그대로예요.',
    ],
  },
  edwin: {
    firstMeeting: [
      '완벽한 시작은 드물지요.\n중요한 건 한 걸음 내딛는 겁니다.',
      '서두르지 마십시오.\n좋은 것에는 제각기 때가 있으니까요.',
      '실수 하나가 모든 노력을\n지워 버리지는 않습니다.',
    ],
    awkward: [
      '또 만났군요. 오늘은 어제보다\n조금 가벼운 마음이길 바랍니다.',
      '길이 보이지 않을 때는\n잠시 멈춰 살피는 것도 방법이지요.',
      '남의 걸음과 비교하지 마세요.\n당신만의 보폭이면 충분합니다.',
    ],
    familiar: [
      '당신은 생각보다 단단한 사람이군요.\n하지만 가끔 쉬어도 좋습니다.',
      '힘든 일을 혼자 견딜 필요는 없지요.\n제게 이야기해도 괜찮습니다.',
      '느린 걸음도 앞으로 향한다면\n분명한 발걸음입니다.',
    ],
    regular: [
      '어서 오세요. 당신이 온다기에\n차를 한 잔 더 준비해 두었습니다.',
      '오래 보아 알지요.\n당신은 이미 충분히 잘해 왔습니다.',
      '오늘은 아무것도 증명하지 않아도 돼요.\n그저 이곳에서 쉬어 가세요.',
    ],
  },
}

export function getPersonConversationLines(person: PersonId, stage: RelationshipStage): readonly string[] {
  if (person === 'rowen') return ROWEN_CONVERSATION_LINES[stage]
  if (!isBidderId(person)) return APPRAISER_CONVERSATION_LINES[person][stage]
  const profile = BIDDER_PROFILES[person]
  return profile.lines.map(line => `${profile.greetings[stage]}\n${line}`)
}

export type AppraiserConversations = {
  dayKey: string
  counts: Partial<Record<PersonId, number>>
  usedLines: Partial<Record<PersonId, number[]>>
}

export const emptyAppraiserConversations = (dayKey: string): AppraiserConversations => ({
  dayKey, counts: {}, usedLines: {},
})

export function parseAppraiserConversations(value: unknown, today: string): AppraiserConversations {
  const empty = emptyAppraiserConversations(today)
  if (value === undefined) return empty
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    console.warn('저장된 감정사 대화 기록이 올바르지 않습니다.')
    return empty
  }
  const data = value as Record<string, unknown>
  if (data.dayKey !== today) return empty
  if (!data.counts || typeof data.counts !== 'object' || Array.isArray(data.counts)
    || !data.usedLines || typeof data.usedLines !== 'object' || Array.isArray(data.usedLines)) {
    console.warn('저장된 감정사 대화 횟수가 올바르지 않습니다.')
    return empty
  }
  const counts = data.counts as Record<string, unknown>
  const usedLines = data.usedLines as Record<string, unknown>
  for (const id of PERSON_IDS) {
    const count = counts[id]
    if (typeof count === 'number' && Number.isInteger(count) && count >= 0) {
      empty.counts[id] = Math.min(APPRAISER_CONVERSATION_DAILY_LIMIT, count)
    }
    const indexes = usedLines[id]
    if (Array.isArray(indexes)) {
      empty.usedLines[id] = [...new Set(indexes.filter((index): index is number =>
        Number.isInteger(index) && index >= 0 && index < getPersonConversationLines(id, 'firstMeeting').length))]
    }
  }
  return empty
}
