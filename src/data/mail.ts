import { getAppraiserHeartCount, PERSON_IDS } from './appraiserRelationships'
import type { AppraiserRelationships } from './appraiserRelationships'
import type { PersonId } from './trade'
import { CRAFTING_MATERIALS } from './items'
import { REGIONS } from './regions'

export const MAIL_POSTAGE = 100
export const MAIL_AFFINITY = .25
export const MAIL_MAX_LENGTH = 500
export const PERSON_GIFT_CHANCE = 0.05

export type PersonGiftReward =
  | { kind: 'material'; materialId: string; amount: 3 }
  | { kind: 'mana'; amount: 1 }
  | { kind: 'gold'; amount: 100 }
  | { kind: 'auctionTicket'; amount: 1 }

export type PersonGift = {
  id: string
  person: PersonId
  date: string
  delivery: 'mail' | 'visit'
  reward: PersonGiftReward
  claimed: boolean
  visitPending: boolean
}

export type Letter = {
  id: string
  person: PersonId
  text: string
  giftName: string | null
  sentDay: string
  arrivalDay: string
  reply: string
  read: boolean
  materialRequest?: { materialId: string; amount: number; accepted: boolean; claimed: boolean }
}

export type Mailbox = { letters: Letter[]; gifts?: PersonGift[] }

function parseLetterMaterialAttachment(value: unknown): Letter['materialRequest'] | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || !('materialId' in value) || !('amount' in value) || !('accepted' in value) || !('claimed' in value)) return null
  if (typeof value.materialId !== 'string' || !CRAFTING_MATERIALS.some(material => material.id === value.materialId)
    || typeof value.amount !== 'number' || !Number.isSafeInteger(value.amount) || value.amount < 1
    || typeof value.accepted !== 'boolean' || typeof value.claimed !== 'boolean'
    || (value.claimed && !value.accepted)) return null
  return { materialId: value.materialId, amount: value.amount, accepted: value.accepted, claimed: value.claimed }
}

export function personGiftLabel(reward: PersonGiftReward): string {
  if (reward.kind === 'material') return `${CRAFTING_MATERIALS.find(item => item.id === reward.materialId)?.name ?? reward.materialId} ${reward.amount}개`
  if (reward.kind === 'mana') return `마나 ${reward.amount}`
  if (reward.kind === 'gold') return `${reward.amount}G`
  return `경매권 ${reward.amount}장`
}

export function rollPersonGift(day: string, level: number, relationships: AppraiserRelationships, random = Math.random): PersonGift | null {
  const eligible = PERSON_IDS.filter(id => getAppraiserHeartCount(relationships[id].affinity) >= 2)
  if (!eligible.length || random() >= PERSON_GIFT_CHANCE) return null
  const person = eligible[Math.floor(random() * eligible.length)]
  const delivery = random() < 0.5 ? 'mail' : 'visit'
  const roll = random()
  const high = getAppraiserHeartCount(relationships[person].affinity) >= 3
  let reward: PersonGiftReward
  if (roll < (high ? 0.1 : 0.6)) {
    const region = [...REGIONS].reverse().find(entry => entry.unlockLevel <= level)
    if (!region) throw new Error('인물 선물을 위한 해금 지역이 없습니다.')
    const materials = region.dropTable.filter(drop => drop.weight >= 10 && CRAFTING_MATERIALS.some(item => item.id === drop.itemId))
    if (!materials.length) throw new Error(`인물 선물을 위한 재료가 없습니다: ${region.id}`)
    reward = { kind: 'material', materialId: materials[Math.floor(random() * materials.length)].itemId, amount: 3 }
  } else if (roll < (high ? 0.2 : 0.9)) reward = { kind: 'mana', amount: 1 }
  else if (roll < (high ? 0.6 : 0.97)) reward = { kind: 'gold', amount: 100 }
  else reward = { kind: 'auctionTicket', amount: 1 }
  return { id: `gift-${day}`, person, date: day, delivery, reward, claimed: false, visitPending: delivery === 'visit' }
}

export function localDay(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function addCalendarDays(day: string, count: number): string {
  const [year, month, date] = day.split('-').map(Number)
  return localDay(new Date(year, month - 1, date + count, 12))
}

export const isDay = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  return addCalendarDays(value, 0) === value
}

export function parseMailbox(value: unknown): Mailbox {
  if (value === undefined) return { letters: [] }
  if (!value || typeof value !== 'object' || !('letters' in value) || !Array.isArray(value.letters)) {
    console.warn('저장된 우편 기록이 올바르지 않습니다.')
    return { letters: [] }
  }
  const letters: Letter[] = []
  for (const entry of value.letters) {
    const rawRequest = entry && typeof entry === 'object' && 'materialRequest' in entry ? entry.materialRequest : undefined
    const request = rawRequest === undefined ? undefined : parseLetterMaterialAttachment(rawRequest)
    if (!entry || typeof entry !== 'object' || typeof entry.id !== 'string' || !entry.id
      || letters.some(letter => letter.id === entry.id) || !PERSON_IDS.includes(entry.person)
      || typeof entry.text !== 'string' || !entry.text.trim() || entry.text.length > MAIL_MAX_LENGTH
      || (entry.giftName !== null && typeof entry.giftName !== 'string')
      || !isDay(entry.sentDay) || !isDay(entry.arrivalDay)
      || (entry.arrivalDay !== addCalendarDays(entry.sentDay, 1) && entry.arrivalDay !== addCalendarDays(entry.sentDay, 2))
      || typeof entry.reply !== 'string' || !entry.reply || typeof entry.read !== 'boolean'
      || (rawRequest !== undefined && !request)) {
      console.warn('저장된 편지를 복원하지 못했습니다.')
      continue
    }
    letters.push({ id: entry.id, person: entry.person, text: entry.text, giftName: entry.giftName,
      sentDay: entry.sentDay, arrivalDay: entry.arrivalDay, reply: entry.reply, read: entry.read,
      ...(request ? { materialRequest: request } : {}) })
  }
  const gifts: PersonGift[] = []
  const rawGifts = 'gifts' in value ? value.gifts : undefined
  if (rawGifts !== undefined && !Array.isArray(rawGifts)) console.warn('저장된 선물 기록이 올바르지 않습니다.')
  if (Array.isArray(rawGifts)) {
    for (const entry of rawGifts) {
      if (!entry || typeof entry !== 'object' || typeof entry.id !== 'string' || entry.id !== `gift-${entry.date}`
        || gifts.some(gift => gift.id === entry.id) || !PERSON_IDS.includes(entry.person) || !isDay(entry.date)
        || (entry.delivery !== 'mail' && entry.delivery !== 'visit') || typeof entry.claimed !== 'boolean'
        || typeof entry.visitPending !== 'boolean' || (entry.delivery === 'mail' && entry.visitPending)
        || (entry.claimed && entry.visitPending) || !entry.reward || typeof entry.reward !== 'object') {
        console.warn('저장된 선물을 복원하지 못했습니다.')
        continue
      }
      const reward = entry.reward as Record<string, unknown>
      const valid = (reward.kind === 'material' && reward.amount === 3 && typeof reward.materialId === 'string'
        && CRAFTING_MATERIALS.some(item => item.id === reward.materialId))
        || (reward.kind === 'mana' && reward.amount === 1)
        || (reward.kind === 'gold' && reward.amount === 100)
        || (reward.kind === 'auctionTicket' && reward.amount === 1)
      if (!valid) { console.warn('저장된 선물 보상이 올바르지 않습니다.'); continue }
      gifts.push(entry as PersonGift)
    }
  }
  return { letters, ...(gifts.length ? { gifts } : {}) }
}

export function mailSendBlock(mail: Mailbox, today = localDay()): 'waiting' | 'cooldown' | 'daily' | null {
  if (mail.letters.some(letter => letter.arrivalDay > today)) return 'waiting'
  if (mail.letters.some(letter => letter.sentDay === today)) return 'daily'
  if (mail.letters.some(letter => letter.arrivalDay <= today && addCalendarDays(letter.arrivalDay, 2) > today)) return 'cooldown'
  return null
}

const MATERIAL_REQUEST_INTENT = /(?:부탁|주세요|주라|줘요|줘|줄래|주실|주시면|주면|달라|보내\s*(?:줘|주세요|주라)|구해\s*(?:줘|주세요|주라)|얻고\s*싶|받고\s*싶|줄\s*수)/u
const MATERIAL_REQUEST_WORDS: Record<string, number> = {
  한: 1, 하나: 1, 두: 2, 둘: 2, 세: 3, 셋: 3, 네: 4, 넷: 4,
  다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10,
}

function readRequestAmount(text: string, start: number, end: number): number | null {
  const quantity = '(\\d+|하나|한|둘|두|셋|세|넷|네|다섯|여섯|일곱|여덟|아홉|열)'
  const after = text.slice(end, end + 24)
  const afterMatch = after.match(new RegExp(`^(?:(?:이|가|은|는|을|를|도|만|좀)\\s*)*\\s*${quantity}\\s*개`, 'u'))
  const before = text.slice(Math.max(0, start - 16), start)
  const beforeMatch = before.match(new RegExp(`${quantity}\\s*개(?:의)?\\s*$`, 'u'))
  const raw = afterMatch?.[1] ?? beforeMatch?.[1]
  if (!raw) return 1
  const amount = /^\d+$/.test(raw) ? Number(raw) : MATERIAL_REQUEST_WORDS[raw]
  return amount && Number.isSafeInteger(amount) ? amount : null
}

export function parseLetterMaterialRequest(text: string): { materialId: string; amount: number } | null {
  const intents = [...text.matchAll(new RegExp(MATERIAL_REQUEST_INTENT.source, 'gu'))]
  if (!intents.length) return null
  const matches: Array<{ materialId: string; start: number; end: number; distance: number }> = []
  for (const material of CRAFTING_MATERIALS) {
    let start = text.indexOf(material.name)
    while (start >= 0) {
      const end = start + material.name.length
      const before = text[start - 1]
      const after = text[end]
      const validBoundary = (!before || !/[가-힣]/u.test(before))
        && (!after || !/[가-힣]/u.test(after) || /^(?:이|가|은|는|을|를|도|만|좀|주세요|주라|줘|달라|부탁|보내|구해|얻고|받고)/u.test(text.slice(end)))
      if (validBoundary) {
        const distance = Math.min(...intents.map(intent => Math.abs((intent.index ?? 0) - end)))
        const requestedHere = intents.some(intent => {
          const intentIndex = intent.index ?? 0
          return intentIndex >= end && intentIndex - end <= 32
            && /^[\s\d개이가은는을를도만좀재료보내구해한둘두셋세넷네다섯여섯일곱여덟아홉열]*$/u.test(text.slice(end, intentIndex))
        })
        if (requestedHere && distance <= 32) matches.push({ materialId: material.id, start, end, distance })
      }
      start = text.indexOf(material.name, end)
    }
  }
  matches.sort((left, right) => left.distance - right.distance || left.start - right.start)
  const match = matches[0]
  if (!match) return null
  const amount = readRequestAmount(text, match.start, match.end)
  return amount === null ? null : { materialId: match.materialId, amount }
}

export function rollLetterMaterialRequest(
  request: { materialId: string; amount: number }, affinity: number, random = Math.random,
): NonNullable<Letter['materialRequest']> {
  const chance = Math.min(100, Math.max(0, affinity)) / 100
  return { ...request, accepted: random() < chance, claimed: false }
}

type Topic = 'sad' | 'thanks' | 'question' | 'greeting' | 'positive' | 'general'
export function classifyLetter(text: string): Topic {
  if (/힘들|슬프|속상|외롭|우울|지쳤|지쳐|아프|걱정|불안|괴로/.test(text)) return 'sad'
  if (/고마|감사|덕분|고맙/.test(text)) return 'thanks'
  if (/[?？]|어때|어떻게|뭐해|무엇|궁금|어디|언제/.test(text)) return 'question'
  if (/안녕|반가|좋은 아침|잘 지내|잘지내/.test(text)) return 'greeting'
  if (/기쁘|기뻐|행복|즐거|설레|좋아|사랑|멋지|예쁘|예뻐/.test(text)) return 'positive'
  return 'general'
}

type Voice = Record<Exclude<Topic, 'positive'> | 'gift', string>
const VOICES: Record<PersonId, Voice> = {
  serena: { sad: '힘든 마음을 들려줘서 고마워요. 서두르지 말고 푹 쉬어 가요.', thanks: '따뜻한 마음을 전해 줘서 제가 더 고마워요.', question: '궁금한 이야기를 들려줘서 기뻐요. 다음에 만나 천천히 이야기해요.', greeting: '안부를 전해 줘서 반가워요. 오늘도 평안한 하루 보내요.', general: '소중한 이야기를 편지에 담아 줬군요. 천천히 읽어 보았어요.', gift: '보내 준 마법석도 소중히 간직할게요.' },
  edwin: { sad: '쉽지 않은 시간을 보내고 있군요. 잠시 쉬어 가도 괜찮습니다.', thanks: '감사의 마음을 전해 주셨군요. 저 역시 고맙습니다.', question: '흥미로운 물음이군요. 다음 만남에서 함께 이야기해 봅시다.', greeting: '안부를 전해 주어 고맙습니다. 평안하게 지내시길 바랍니다.', general: '보내 주신 이야기를 잘 읽었습니다. 생각할 거리가 생겼군요.', gift: '마법석까지 보내 주셨군요. 귀하게 간직하겠습니다.' },
  heart: { sad: '마음이 무거웠겠어요. 작은 기쁨이 다시 찾아오길 바랄게요!', thanks: '저도 정말 고마워요! 편지를 읽으니 마음이 따뜻해져요.', question: '궁금한 게 있군요! 다음에 만나면 함께 이야기해요.', greeting: '안녕하세요! 소식이 와서 정말 반가워요!', general: '편지 잘 읽었어요! 당신의 이야기를 들을 수 있어 기뻐요.', gift: '마법석 선물이라니! 정말 설레요. 고마워요!' },
  glow: { sad: '마음이 어두운 날에도 잠시 쉴 곳이 있기를 바랍니다.', thanks: '따뜻한 인사를 전해 주셨군요. 저도 감사드립니다.', question: '궁금하신 점이 있군요. 다음에 뵈면 차분히 이야기 나누지요.', greeting: '안부 편지라니 반갑군요. 고요하고 좋은 하루 보내십시오.', general: '당신의 이야기를 조용히 읽어 보았습니다. 편지 고맙습니다.', gift: '마법석의 빛이 참 곱군요. 소중하게 두겠습니다.' },
  epic: { sad: '힘든 날도 있는 법이오. 자네 자신을 너무 다그치지 마시오.', thanks: '고맙다는 말에 내 마음도 따뜻해지는구려.', question: '궁금한 것이 있다니 좋구려. 다음에 만나 이야기를 나눕시다.', greeting: '안부를 전해 주어 반갑소. 자네도 평안하길 바라오.', general: '자네의 편지 잘 받았소. 들려준 이야기를 오래 생각해 보겠소.', gift: '귀한 마법석을 보내다니, 고맙소. 잘 간직하겠소.' },
  ward: { sad: '많이 힘들었겠어요. 오늘은 자신을 먼저 아껴 주세요.', thanks: '고마운 마음을 전해 줘서 기뻐요. 저도 고마워요.', question: '궁금한 점이 있군요. 다음에 만나면 함께 이야기해요.', greeting: '안부를 물어봐 줘서 고마워요. 당신도 잘 지내고 있길 바라요.', general: '당신이 들려준 이야기를 잘 읽었어요. 편지 고마워요.', gift: '마법석을 보내 주셨네요. 오래 곁에 두고 아낄게요.' },
  square: { sad: '마음이 복잡한 날이군요. 하나씩 천천히 해도 괜찮아요.', thanks: '감사 인사를 받으니 기분이 좋아요. 저도 고마워요.', question: '궁금한 것이 생겼군요. 다음에 만나 차근차근 이야기해요.', greeting: '안녕하세요. 편지로 안부를 들으니 반갑네요.', general: '보내 준 편지 잘 읽었어요. 이야기를 나눠 줘서 고마워요.', gift: '정성껏 고른 마법석이네요. 소중히 보관할게요.' },
  magic: { sad: '속상한 날이었군요. 오늘은 스스로에게 작은 마법 같은 휴식을 선물해요.', thanks: '고마운 마음이 전해졌어요! 저까지 기분이 좋아지네요.', question: '궁금한 이야기라니 흥미로운걸요! 다음에 함께 이야기해요.', greeting: '안녕하세요! 편지라니 정말 반가워요!', general: '당신의 이야기를 읽으니 새로운 상상이 떠올라요. 고마워요!', gift: '마법석 선물이라니 정말 멋져요! 고마워요!' },
  kian: { sad: '바람이 거센 날이었군요. 잠시 쉬었다 다시 걸어도 괜찮아요.', thanks: '마음을 전해 줘서 고마워요. 저도 힘이 나네요.', question: '궁금한 게 있군요. 다음에 만나면 함께 이야기해요.', greeting: '안부를 전해 줘서 반가워요. 당신도 잘 지내길 바라요.', general: '편지 잘 받았어요. 당신의 이야기가 먼 길에도 힘이 되네요.', gift: '마법석을 보내 줬군요. 소중히 가지고 다닐게요.' },
  silas: { sad: '힘든 밤을 보내고 계시군요. 작은 빛이 곁에 머물기를 바랍니다.', thanks: '따뜻한 마음을 전해 주셔서 감사합니다. 저도 잊지 않겠습니다.', question: '궁금한 이야기가 있으시군요. 다음 만남에 차분히 나누어 보지요.', greeting: '안부를 전해 주셔서 반갑습니다. 평온한 날들을 보내시길 바랍니다.', general: '당신의 편지를 천천히 읽었습니다. 소식을 전해 주셔서 고맙습니다.', gift: '마법석까지 보내 주셨군요. 오래도록 빛을 감상하겠습니다.' },
  rowen: { sad: '힘든 일이 있었군요. 다음 길에서 좋은 소식도 함께 전해 드릴 수 있길 바라요.', thanks: '고맙다는 말씀에 발걸음이 한결 가벼워졌어요. 저도 고마워요!', question: '궁금한 게 있으시군요! 다음에 들를 때 이야기를 나눠요.', greeting: '안녕하세요! 편지를 받는 것도 무척 반가운 일이네요.', general: '제게도 편지를 보내 주셨군요. 소중한 이야기 잘 읽었어요.', gift: '마법석까지 보내 주시다니! 밤길에 소중히 간직할게요.' },
}

const POSITIVE_REPLIES: Record<PersonId, string> = {
  serena: '따뜻한 마음을 나눠 줘서 기뻐요. 그 기쁨이 오래 머물길 바라요.',
  edwin: '마음에 드는 이야기를 전해 주셨군요. 저도 기쁘게 읽었습니다.',
  heart: '좋아하는 이야기를 들려주다니! 덕분에 저도 설레요!',
  glow: '따뜻한 마음이 전해지는군요. 오래도록 빛나기를 바랍니다.',
  epic: '좋은 이야기를 나눠 주었구려. 기쁜 마음은 오래 간직하시오.',
  ward: '좋아하는 마음을 들려줘서 고마워요. 저도 기분이 좋아져요.',
  square: '기쁜 마음이 느껴져요. 좋은 이야기를 나눠 줘서 고마워요.',
  magic: '반짝이는 이야기를 들려줘서 고마워요! 저까지 설레네요!',
  kian: '좋은 마음을 나눠 줘서 고마워요. 편지를 읽으니 저도 기뻐요.',
  silas: '따뜻한 마음이 편지에 담겨 있군요. 소중하게 읽었습니다.',
  rowen: '기쁜 마음을 전해 주셔서 고마워요! 덕분에 발걸음이 가벼워졌어요.',
}

export function createLetterReply(
  person: PersonId, _affinity: number, text: string, giftName: string | null,
  materialRequest?: { materialId: string; amount: number; accepted: boolean },
): string {
  const voice = VOICES[person]
  const topic = classifyLetter(text)
  const response = topic === 'positive' ? POSITIVE_REPLIES[person] : voice[topic]
  const requestedMaterial = materialRequest && CRAFTING_MATERIALS.find(item => item.id === materialRequest.materialId)
  const materialResponse = requestedMaterial
    ? materialRequest.accepted
      ? `부탁하신 ${requestedMaterial.name} ${materialRequest.amount}개를 함께 보냈어요. 아래에서 받아 주세요.`
      : `아쉽지만 부탁하신 ${requestedMaterial.name} ${materialRequest.amount}개는 이번에 보내지 못했어요.`
    : ''
  return [response, materialResponse, giftName ? `${giftName} — ${voice.gift}` : ''].filter(Boolean).join('\n\n')
}
