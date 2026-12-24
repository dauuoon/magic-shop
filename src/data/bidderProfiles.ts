import type { StoneFrame } from './itemCrafting'
import type { StoneOrnament } from './stoneOrnaments'
import type { BidderId } from './trade'
import type { RuneEffect } from '../lib/runeBoard'
import type { RelationshipStage } from './appraiserRelationships'
import type { GlowType } from './glowPowder'

type BidderProfile = {
  preferredMaterials: readonly [string, string, string]
  preferredFrame: StoneFrame
  preferredEffects: readonly [RuneEffect, RuneEffect]
  preferredOrnaments: readonly [StoneOrnament, StoneOrnament]
  preferredPowder: GlowType
  introduction: string
  greetings: Record<RelationshipStage, string>
  lines: readonly [string, string, string]
}

export const BIDDER_PROFILES: Record<BidderId, BidderProfile> = {
  heart: {
    preferredMaterials: ['flower', 'star', 'gem'], preferredFrame: 'classic',
    preferredEffects: ['glow', 'stable'], preferredOrnaments: ['butterfly', 'shell'], preferredPowder: 'starlight',
    introduction: '반가워요! 마음에 드는 마법석을 모으는 입찰자 미라예요.',
    greetings: { firstMeeting: '처음 뵙네요!', awkward: '또 만났네요!', familiar: '오늘도 반가워요!', regular: '기다리고 있었어요!' },
    lines: ['작은 발견에도 기뻐해도 좋아요.', '당신의 속도로 천천히 가요.', '오늘의 설렘을 오래 간직해요.'],
  },
  glow: {
    preferredMaterials: ['light', 'moon', 'magic'], preferredFrame: 'circle',
    preferredEffects: ['glow', 'stable'], preferredOrnaments: ['feather', 'butterfly'], preferredPowder: 'silver',
    introduction: '저는 룬입니다. 은은한 빛을 품은 마법석을 좋아하지요.',
    greetings: { firstMeeting: '처음 뵙겠습니다.', awkward: '다시 뵙는군요.', familiar: '오늘도 오셨군요.', regular: '기다리고 있었습니다.' },
    lines: ['어둠 속에서도 빛은 사라지지 않지요.', '조용한 시간도 소중한 시간입니다.', '서두르지 않아도 빛은 찾아옵니다.'],
  },
  epic: {
    preferredMaterials: ['gem', 'ether', 'soil'], preferredFrame: 'classic',
    preferredEffects: ['ward', 'stable'], preferredOrnaments: ['vine', 'feather'], preferredPowder: 'gold',
    introduction: '나는 오렌이오. 오랜 가치를 지닌 마법석을 찾아다니지.',
    greetings: { firstMeeting: '반갑소.', awkward: '또 보는군.', familiar: '자네가 왔구려.', regular: '어서 오게, 친구.' },
    lines: ['가치는 시간을 들여 알아보는 법이오.', '한 번의 실수로 자신을 판단하지 마시오.', '천천히 쌓은 노력은 결코 헛되지 않소.'],
  },
  ward: {
    preferredMaterials: ['leaf', 'water', 'moon'], preferredFrame: 'rounded',
    preferredEffects: ['ward', 'glow'], preferredOrnaments: ['shell', 'vine'], preferredPowder: 'ripple',
    introduction: '안녕하세요. 오래 곁을 지켜 줄 마법석을 찾는 세나예요.',
    greetings: { firstMeeting: '안녕하세요.', awkward: '다시 만나 반가워요.', familiar: '오늘 하루는 어땠어요?', regular: '어서 와요, 기다렸어요.' },
    lines: ['다른 이만큼 자신도 아껴 주세요.', '쉬어 가는 것도 자신을 지키는 방법이에요.', '작은 위로가 오래 힘이 되기도 해요.'],
  },
  square: {
    preferredMaterials: ['soil', 'fire', 'gem'], preferredFrame: 'rounded',
    preferredEffects: ['stable', 'ward'], preferredOrnaments: ['vine', 'shell'], preferredPowder: 'ember',
    introduction: '라비예요. 단정한 모양의 마법석을 모으고 있어요.',
    greetings: { firstMeeting: '처음 뵙네요.', awkward: '또 뵙네요.', familiar: '오늘도 반가워요.', regular: '왔군요, 기다렸어요.' },
    lines: ['모든 일을 한 번에 해내지 않아도 돼요.', '하나씩 정리하면 길이 보이더라고요.', '당신이 고른 길을 믿어 봐요.'],
  },
  magic: {
    preferredMaterials: ['magic', 'flower', 'ether'], preferredFrame: 'circle',
    preferredEffects: ['glow', 'ward'], preferredOrnaments: ['butterfly', 'feather'], preferredPowder: 'starlight',
    introduction: '저는 비올라! 신비로운 재료가 담긴 마법석을 찾아요.',
    greetings: { firstMeeting: '안녕하세요!', awkward: '다시 만났네요!', familiar: '반가워요, 당신!', regular: '드디어 왔군요!' },
    lines: ['뜻밖의 순간에 좋은 일이 찾아오기도 해요.', '호기심은 작아도 멋진 시작이에요.', '오늘은 자신에게 작은 마법을 선물해요.'],
  },
  kian: {
    preferredMaterials: ['wind', 'leaf', 'light'], preferredFrame: 'circle',
    preferredEffects: ['stable', 'glow'], preferredOrnaments: ['feather', 'butterfly'], preferredPowder: 'silver',
    introduction: '키안입니다. 바람이 깃든 마법석을 찾아 이곳저곳 다녀요.',
    greetings: { firstMeeting: '처음 뵙겠습니다.', awkward: '또 만났군요.', familiar: '반가워요, 잘 지냈어요?', regular: '왔구나, 기다렸어.' },
    lines: ['바람처럼 잠시 방향을 바꿔도 괜찮아요.', '멀리 못 가는 날엔 가까운 풍경을 봐요.', '다시 출발할 힘은 쉬는 동안 자라나요.'],
  },
  silas: {
    preferredMaterials: ['star', 'moon', 'gem'], preferredFrame: 'classic',
    preferredEffects: ['glow', 'ward'], preferredOrnaments: ['shell', 'vine'], preferredPowder: 'gold',
    introduction: '사일러스입니다. 별빛을 품은 마법석을 오래 감상하곤 하지요.',
    greetings: { firstMeeting: '반갑습니다.', awkward: '다시 뵙는군요.', familiar: '오늘도 찾아오셨군요.', regular: '어서 오세요, 반가운 분.' },
    lines: ['가장 어두운 밤에도 별은 제자리에 있지요.', '서로 다른 빛이 모여 밤하늘을 이룹니다.', '지금의 당신도 충분히 빛나고 있습니다.'],
  },
}

export const BIDDER_IDS: readonly BidderId[] = ['heart', 'glow', 'epic', 'ward', 'square', 'magic', 'kian', 'silas']

export function isBidderId(value: string): value is BidderId {
  return Object.prototype.hasOwnProperty.call(BIDDER_PROFILES, value)
}
