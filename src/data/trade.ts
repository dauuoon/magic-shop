import type { CraftedItemDef, StoneFrame } from './itemCrafting'
import type { RuneEffect } from '../lib/runeBoard'
import type { SpiritRarity } from '../types/game'
import { SPIRIT_RARITY_TOKENS } from './rarity'
import { STONE_FRAMES } from './itemCrafting'
import { STONE_ORNAMENTS } from './stoneOrnaments'
import type { StoneOrnament } from './stoneOrnaments'
import { RUNE_EFFECT_NAMES } from '../lib/runeBoard'
import { CRAFTING_MATERIALS } from './items'
import { BIDDER_PROFILES, isBidderId } from './bidderProfiles'
import { GLOW_POWDERS } from './glowPowder'
import type { GlowType } from './glowPowder'

export type AuctionParticipant = {
  id: string
  name: string
  preference: string
  kind: 'frame' | 'effect' | 'rarity' | 'material'
  value: string
  baseMultiplier: number
  bonusMultiplier: number
  portrait?: string
  line?: string
  excitable?: boolean
  guaranteedBid?: boolean
}

export const TRADE_SETTINGS = {
  rarityPrices: { common: 80, rare: 120, epic: 170, legendary: 240 } satisfies Record<SpiritRarity, number>,
  connectionPrice: 5,
  ornamentPrice: 10,
  powderPrice: 10,
  excitableChance: .15,
  excitableJump: .3,
  appraisalDurationMs: 8000,
  appraisalZoomMs: 320,
  appraisalFeatureBonus: 15,
  experienceTickets: 1,
  marketTickets: 1,
  defaultMarket: { id: 'starlight', name: '별빛 숲 교역소' },
  bidIncrement: 5,
  maxAutomaticBids: 13,
  dramaticBidAppraisalRatio: .2,
  gaugeMultiplier: 1.62,
  participants: [
    { id: 'heart', name: '미라', preference: '육각형 틀 수집', kind: 'frame', value: 'classic', baseMultiplier: 0.9, bonusMultiplier: 0.4, portrait: 'mira.png', line: '육각형 틀은 제 컬렉션에 꼭 필요해요.' },
    { id: 'glow', name: '룬', preference: '광채 각인 선호', kind: 'effect', value: 'glow', baseMultiplier: 0.9, bonusMultiplier: 0.4, portrait: 'lune.png', line: '저 광채 각인, 가까이서 보고 싶군요.' },
    { id: 'epic', name: '오렌', preference: '에픽 이상 선호', kind: 'rarity', value: 'epic', baseMultiplier: 0.9, bonusMultiplier: 0.4, portrait: 'oren.png', line: '이 정도 등급이면 소장할 만하군요.' },
    { id: 'ward', name: '세나', preference: '보호 각인 선호', kind: 'effect', value: 'ward', baseMultiplier: 0.93, bonusMultiplier: 0.4, portrait: 'sena.png', line: '오래 쓸 보호 각인을 찾고 있었어요.' },
    { id: 'square', name: '라비', preference: '사각형 틀 수집', kind: 'frame', value: 'rounded', baseMultiplier: 0.97, bonusMultiplier: 0.4, portrait: 'ravi.png', line: '사각형 틀이라면 한 번 더 부르죠.' },
    { id: 'magic', name: '비올라', preference: '마법 재료 선호', kind: 'material', value: 'magic', baseMultiplier: 1.07, bonusMultiplier: 0.4, portrait: 'viola.png', line: '마법 재료가 든 마법석은 멀리서도 알아봐요.' },
    { id: 'kian', name: '키안', preference: '바람 재료 선호', kind: 'material', value: 'wind', baseMultiplier: 0.9, bonusMultiplier: 0.4, portrait: 'kian.png', line: '바람이 깃든 마법석이라면 놓칠 수 없죠.' },
    { id: 'silas', name: '사일러스', preference: '별 재료 선호', kind: 'material', value: 'star', baseMultiplier: 0.9, bonusMultiplier: 0.4, portrait: 'silas.png', line: '별빛이 담긴 마법석은 오래 두고 감상하고 싶군요.' },
  ] satisfies AuctionParticipant[],
} as const
export type BidderId = 'heart' | 'glow' | 'epic' | 'ward' | 'square' | 'magic' | 'kian' | 'silas'
export type TradePersonId = BuyerId | BidderId
export type PersonId = TradePersonId | 'rowen'

export function getOwnedTradeStones(craftedItems: Record<string, CraftedItemDef>, inventory: Record<string, number>) {
  return Object.entries(craftedItems).filter(([id, item]) => Boolean(item.liquidSnapshot) && (inventory[id] ?? 0) > 0)
}

export function getBidder(id: BidderId) {
  const bidder = TRADE_SETTINGS.participants.find(participant => participant.id === id)
  if (!bidder) throw new Error(`Unknown bidder: ${id}`)
  return bidder
}

export type AuctionBid = { participantId: string; amount: number }
export type AuctionResult = { winnerId: string | null; price: number }
export const AUCTION_FINAL_CALL_CHOICES = [
  { id: 'reassure', text: '마지막으로 한 번 더 불러 주세요.' },
  { id: 'value', text: '이 마법석의 가치를 알아봐 주세요.' },
  { id: 'regret', text: '놓치면 아쉬울 거예요. 한 번 더 생각해 주세요.' },
] as const
export type AuctionFinalCallChoiceId = typeof AUCTION_FINAL_CALL_CHOICES[number]['id']
export type AuctionExtraBidOutcome = 'greatSuccess' | 'slightSuccess' | 'failure' | 'accepted' | 'none' | null

export type AuctionRecord = {
  version: 2 | 3 | 4
  itemId: string
  minimum: number
  appraisal: number
  participants: AuctionParticipant[]
  opening: number
  gaugeMaximum: number
  bids: AuctionBid[]
  dramaticBidIndex?: number
  phase: 'live' | 'waiting'
  extraBidOutcome: AuctionExtraBidOutcome
  extraBidChoice?: AuctionFinalCallChoiceId
  extraBidAccepted?: boolean
  result: AuctionResult
  legacyResult?: AuctionResult
  status: 'pending' | 'settled'
  ticketUsed: boolean
}

export type AuctionState = {
  tickets: number
  experienceGranted: boolean
  visitedMarketIds: string[]
  highestSalePrice: number | null
  active: AuctionRecord | null
}

export const createAuctionState = (): AuctionState => ({
  tickets: 0,
  experienceGranted: false,
  visitedMarketIds: [],
  highestSalePrice: null,
  active: null,
})

export function upgradeAuctionState(state: AuctionState): AuctionState {
  const active = state.active
  const savedPrice = state.highestSalePrice
  const validSavedPrice = typeof savedPrice === 'number' && Number.isSafeInteger(savedPrice) && savedPrice > 0
  if (savedPrice != null && !validSavedPrice) console.warn('저장된 최고 낙찰가가 올바르지 않습니다.')
  const settledPrice = active?.status === 'settled' && typeof active.result.winnerId === 'string' && active.result.winnerId.length > 0
    && Number.isSafeInteger(active.result.price) && active.result.price > 0 ? active.result.price : null
  const highestSalePrice = validSavedPrice ? Math.max(savedPrice, settledPrice ?? 0) : settledPrice
  if (!active) return { ...state, highestSalePrice }
  const participants = active.participants.map(participant =>
    participant.id === 'heart' && participant.kind === 'frame' && participant.value === 'heart'
      ? { ...participant, preference: '육각형 틀 수집', value: 'classic', line: '육각형 틀은 제 컬렉션에 꼭 필요해요.' }
      : participant)
  const legacy = active.version !== 2 && active.version !== 3 && active.version !== 4
  return {
    ...state,
    highestSalePrice,
    active: {
      version: 4,
      itemId: active.itemId,
      minimum: active.minimum,
      appraisal: active.appraisal,
      participants,
      // Older auctions retain their saved economics rather than restarting or charging again.
      opening: legacy ? Math.round(active.appraisal * .7) : active.opening,
      gaugeMaximum: legacy ? auctionGaugeMaximum(active.appraisal, active.minimum, participants) : active.gaugeMaximum,
      bids: legacy ? active.result.winnerId ? [{ participantId: active.result.winnerId, amount: active.result.price }] : [] : active.bids,
      ...(!legacy && typeof active.dramaticBidIndex === 'number' && Number.isInteger(active.dramaticBidIndex)
        && active.dramaticBidIndex >= 0 && active.dramaticBidIndex < active.bids.length
        ? { dramaticBidIndex: active.dramaticBidIndex } : {}),
      phase: legacy ? 'waiting' : active.phase,
      extraBidOutcome: legacy ? 'none' : active.extraBidOutcome,
      ...(AUCTION_FINAL_CALL_CHOICES.some(choice => choice.id === active.extraBidChoice)
        ? { extraBidChoice: active.extraBidChoice } : {}),
      ...(typeof active.extraBidAccepted === 'boolean' ? { extraBidAccepted: active.extraBidAccepted } : {}),
      result: active.result,
      ...((legacy || active.legacyResult) ? { legacyResult: active.legacyResult ?? active.result } : {}),
      status: active.status,
      ticketUsed: active.ticketUsed,
    },
  }
}

export function getAppraisal(item: CraftedItemDef): number {
  return TRADE_SETTINGS.rarityPrices[item.rarity ?? 'common'] + (item.connectionScore ?? 0) * TRADE_SETTINGS.connectionPrice
    + (item.runeBoard?.ornament ? TRADE_SETTINGS.ornamentPrice : 0)
    + (item.glowType ? TRADE_SETTINGS.powderPrice : 0)
}

export type BuyerFeature = 'frame' | 'engraving' | 'ornament' | 'material' | 'powder'
export type AppraisalChoice = Exclude<BuyerFeature, 'material'> | { feature: 'material'; materialId: string }
export type BuyerId = 'serena' | 'edwin'
export type StoneAppraisal =
  | { status: 'pending'; buyerId: BuyerId; durationMs: number; deadline: number | null }
  | { status: 'completed'; buyerId: BuyerId; basePrice: number; finalPrice: number;
      bonusFeature: BuyerFeature | null; bonusMaterialId?: string; bonusAmount: number; outcome: 'matched' | 'different' | 'timeout' }

export const BUYERS = {
  serena: {
    name: '세레나', preferredMaterials: ['flower', 'water', 'star'], preferredFrame: 'rounded' as StoneFrame,
    preferredEffect: 'glow' as RuneEffect, preferredEffects: ['glow', 'stable'] as RuneEffect[],
    preferredOrnaments: ['butterfly', 'shell'] as StoneOrnament[],
    preferredPowder: 'starlight' as GlowType,
    portrait: 'assets/character/appraiser_expressions.png', idlePortrait: 'assets/character/appraiser_idle.png',
    background: 'assets/background/sell_back2.png',
  },
  edwin: {
    name: '에드윈', preferredMaterials: ['soil', 'ether', 'gem'], preferredFrame: 'classic' as StoneFrame,
    preferredEffect: 'ward' as RuneEffect, preferredEffects: ['ward', 'stable'] as RuneEffect[],
    preferredOrnaments: ['feather', 'vine'] as StoneOrnament[],
    preferredPowder: 'gold' as GlowType,
    portrait: 'assets/character/appraiser2_expressions.png', idlePortrait: 'assets/character/appraiser2_idle.png',
    background: 'assets/background/sell_back.png',
  },
} as const

export function getStoneDisplayName(item: CraftedItemDef): string {
  return `[${SPIRIT_RARITY_TOKENS[item.rarity ?? 'common'].ko}] ${item.name}`
}

export function buyerFeatureMatches(item: CraftedItemDef, feature: AppraisalChoice, buyer: BuyerId = 'serena'): boolean {
  const preferences = BUYERS[buyer]
  if (typeof feature === 'object') return item.craftedMaterialIds.includes(feature.materialId)
    && preferences.preferredMaterials.some(id => id === feature.materialId)
  if (feature === 'frame') return (item.frame ?? 'classic') === preferences.preferredFrame
  if (feature === 'engraving') return item.runeBoard?.effects.some(effect => preferences.preferredEffects.includes(effect)) ?? false
  if (feature === 'powder') return item.glowType === preferences.preferredPowder
  return item.runeBoard?.ornament ? preferences.preferredOrnaments.includes(item.runeBoard.ornament) : false
}

export function getAppraisalBonusLabel(item: CraftedItemDef, appraisal: StoneAppraisal): string | null {
  if (appraisal.status !== 'completed' || !appraisal.bonusFeature) return null
  if (appraisal.bonusFeature === 'material') {
    const material = CRAFTING_MATERIALS.find(entry => entry.id === appraisal.bonusMaterialId)
    return material ? `${material.name} 재료 감정 보너스` : '재료 감정 보너스'
  }
  if (appraisal.bonusFeature === 'frame') return `${STONE_FRAMES[item.frame ?? 'classic'].name} 틀 감정 보너스`
  if (appraisal.bonusFeature === 'powder') return item.glowType ? `${GLOW_POWDERS[item.glowType].name} 가루 감정 보너스` : '가루 감정 보너스'
  if (appraisal.bonusFeature === 'engraving') {
    const effect = item.runeBoard?.effects.find(value => BUYERS[appraisal.buyerId].preferredEffects.includes(value))
    return effect ? `${RUNE_EFFECT_NAMES[effect]} 각인 감정 보너스` : '각인 감정 보너스'
  }
  return item.runeBoard?.ornament ? `${STONE_ORNAMENTS[item.runeBoard.ornament].name} 장식 감정 보너스` : '장식 감정 보너스'
}

export function getBidderPreferenceMatchCount(item: CraftedItemDef, bidderId: BidderId): number {
  const profile = BIDDER_PROFILES[bidderId]
  return Number(item.craftedMaterialIds.some(id => profile.preferredMaterials.some(preferred => preferred === id)))
    + Number((item.frame ?? 'classic') === profile.preferredFrame)
    + Number(item.runeBoard?.effects.some(effect => profile.preferredEffects.some(preferred => preferred === effect)) ?? false)
    + Number(item.runeBoard?.ornament ? profile.preferredOrnaments.some(preferred => preferred === item.runeBoard?.ornament) : false)
    + Number(item.glowType === profile.preferredPowder)
}

const BIDDER_AUCTION_LINES: Record<BidderId, { matched: [(detail: string) => string, (detail: string) => string]; other: (detail: string) => string }> = {
  heart: { matched: [detail => `${detail}, 정말 사랑스러워요!`, detail => `와, ${detail}! 제 컬렉션에 잘 어울리겠어요.`], other: detail => `${detail}도 매력 있네요! 자세히 보고 싶어요.` },
  glow: { matched: [detail => `${detail}의 은은한 매력이 돋보이는군요.`, detail => `${detail}, 오래도록 감상하고 싶습니다.`], other: detail => `${detail}에 눈길이 가는군요.` },
  epic: { matched: [detail => `${detail}, 제법 가치가 있어 보이는구려.`, detail => `${detail}의 가치를 알아보는 눈은 아직 있소.`], other: detail => `${detail}도 천천히 살펴볼 만하오.` },
  ward: { matched: [detail => `${detail}, 오래 곁에 두고 싶어요.`, detail => `${detail} 덕분에 마음이 놓이는걸요.`], other: detail => `${detail}에 정성이 담겨 있네요.` },
  square: { matched: [detail => `${detail}, 단정해서 마음에 들어요.`, detail => `${detail}의 조화가 좋네요. 한 번 더 부를게요.`], other: detail => `${detail}부터 차근차근 살펴볼게요.` },
  magic: { matched: [detail => `${detail}! 정말 신비롭지 않나요?`, detail => `어머, ${detail}! 놓칠 수 없겠어요!`], other: detail => `${detail}! 어떤 이야기가 숨어 있을까요?` },
  kian: { matched: [detail => `${detail}, 먼 길에도 함께하고 싶네요.`, detail => `${detail}에서 여행의 설렘이 느껴져요.`], other: detail => `${detail}, 인상적이네요. 조금 더 살펴볼게요.` },
  silas: { matched: [detail => `${detail}, 별빛처럼 오래 바라보고 싶군요.`, detail => `${detail}에 고요한 아름다움이 깃들었네요.`], other: detail => `${detail}의 모습을 천천히 감상해 보지요.` },
}

export function getAuctionBidderSpeech(item: CraftedItemDef, bidderId: BidderId, bidIndex: number): string {
  const profile = BIDDER_PROFILES[bidderId]
  const matches: string[] = []
  for (const id of item.craftedMaterialIds) {
    const material = CRAFTING_MATERIALS.find(entry => entry.id === id)
    if (material && profile.preferredMaterials.some(preferred => preferred === id)) matches.push(`${material.name} 재료`)
  }
  const frame = item.frame ?? 'classic'
  if (frame === profile.preferredFrame) matches.push(`${STONE_FRAMES[frame].name} 틀`)
  for (const effect of item.runeBoard?.effects ?? []) {
    if (profile.preferredEffects.some(preferred => preferred === effect)) matches.push(`${RUNE_EFFECT_NAMES[effect]} 각인`)
  }
  const ornament = item.runeBoard?.ornament
  if (ornament && profile.preferredOrnaments.some(preferred => preferred === ornament)) matches.push(`${STONE_ORNAMENTS[ornament].name} 장식`)
  if (item.glowType && item.glowType === profile.preferredPowder) matches.push(`${GLOW_POWDERS[item.glowType].name} 가루`)
  const index = Math.max(0, Math.floor(bidIndex))
  const voice = BIDDER_AUCTION_LINES[bidderId]
  if (matches.length) return voice.matched[Math.floor(index / matches.length) % voice.matched.length](matches[index % matches.length])
  const material = CRAFTING_MATERIALS.find(entry => entry.id === item.craftedMaterialIds[0])
  const details = [`${STONE_FRAMES[frame].name} 틀`, ...(material ? [`${material.name} 재료`] : [])]
  return voice.other(details[index % details.length])
}

export function getAuctionParticipants(item?: CraftedItemDef, random = Math.random): AuctionParticipant[] {
  return TRADE_SETTINGS.participants.map(participant => {
    const matches = item && isBidderId(participant.id) ? getBidderPreferenceMatchCount(item, participant.id) : 0
    return { ...participant, ...(matches >= 1 ? { guaranteedBid: true } : {}),
      ...(matches >= 2 && random() < TRADE_SETTINGS.excitableChance ? { excitable: true } : {}) }
  })
}

export function createCompletedAppraisal(item: CraftedItemDef, buyerId: BuyerId, feature: AppraisalChoice | null): Extract<StoneAppraisal, { status: 'completed' }> {
  const matched = feature !== null && buyerFeatureMatches(item, feature, buyerId)
  const basePrice = getAppraisal(item)
  const bonusAmount = matched ? TRADE_SETTINGS.appraisalFeatureBonus : 0
  return {
    status: 'completed', buyerId, basePrice, finalPrice: basePrice + bonusAmount,
    bonusAmount, bonusFeature: matched ? typeof feature === 'object' ? 'material' : feature : null,
    ...(matched && typeof feature === 'object' && feature ? { bonusMaterialId: feature.materialId } : {}),
    outcome: feature === null ? 'timeout' : matched ? 'matched' : 'different',
  }
}

export function participantMatches(item: CraftedItemDef, participant: AuctionParticipant): boolean {
  if (participant.kind === 'frame') return (item.frame ?? 'classic') === participant.value
  if (participant.kind === 'effect') return item.runeBoard?.effects.some(effect => effect === participant.value) ?? false
  if (participant.kind === 'material') return item.craftedMaterialIds.includes(participant.value)
  return item.rarity === 'epic' || item.rarity === 'legendary'
}

export function auctionGaugeMaximum(appraisal: number, minimum: number, participants: AuctionParticipant[]): number {
  const guaranteed = participants.filter(participant => participant.guaranteedBid)
  const jump = Math.max(TRADE_SETTINGS.bidIncrement, Math.round(appraisal * TRADE_SETTINGS.excitableJump))
  return Math.max(Math.ceil(appraisal * TRADE_SETTINGS.gaugeMultiplier), minimum + 15,
    appraisal + guaranteed.reduce((total, participant) => total + (participant.excitable ? jump : TRADE_SETTINGS.bidIncrement), 0),
    ...participants.map(participant => {
      const maximum = Math.round(appraisal * (participant.baseMultiplier + participant.bonusMultiplier))
      return participant.excitable ? Math.max(maximum, appraisal) + Math.max(TRADE_SETTINGS.bidIncrement, Math.round(appraisal * TRADE_SETTINGS.excitableJump)) : maximum
    }))
}

export const AUCTION_RESERVE_POSITION = 14
export const AUCTION_GAUGE_MAXIMUM = 1000

export function auctionGaugePosition(amount: number, minimum: number, maximum: number): number {
  const position = minimum >= maximum || minimum <= 0
    ? amount / maximum * 100
    : amount <= minimum
    ? amount / minimum * AUCTION_RESERVE_POSITION
    : AUCTION_RESERVE_POSITION + (amount - minimum) / (maximum - minimum) * (100 - AUCTION_RESERVE_POSITION)
  return Math.max(0, Math.min(100, position))
}

export function hasPendingGuaranteedBidders(auction: AuctionRecord): boolean {
  return auction.participants.some(participant => participant.guaranteedBid
    && !auction.bids.some(bid => bid.participantId === participant.id))
}

export function nextAuctionBid(item: CraftedItemDef, auction: AuctionRecord, amount: number, allowLeader = false, exactAmount = false): AuctionBid | null {
  const leader = auction.bids[auction.bids.length - 1]?.participantId
  const lastBids = new Map(auction.bids.map(bid => [bid.participantId, bid.amount]))
  const jump = Math.max(TRADE_SETTINGS.bidIncrement, Math.round(auction.appraisal * TRADE_SETTINGS.excitableJump))
  const baseLimit = (participant: AuctionParticipant) => Math.round(auction.appraisal
    * (participant.baseMultiplier + (participantMatches(item, participant) ? participant.bonusMultiplier : 0)))
  const bidAmount = (participant: AuctionParticipant) => !exactAmount && participant.excitable && !lastBids.has(participant.id)
    ? auction.bids.length ? Math.max(amount, auction.bids[auction.bids.length - 1].amount + jump) : amount + jump
    : amount
  const guaranteed = auction.participants.find(participant => participant.guaranteedBid && !lastBids.has(participant.id))
  if (guaranteed) return { participantId: guaranteed.id, amount: bidAmount(guaranteed) }
  const bidder = auction.participants
    .filter(participant => (allowLeader || participant.id !== leader)
      && bidAmount(participant) <= (participant.excitable
        ? Math.max(baseLimit(participant), auction.appraisal) + jump
        : baseLimit(participant)))
    .sort((a, b) => (lastBids.get(a.id) ?? 0) - (lastBids.get(b.id) ?? 0))[0]
  return bidder ? { participantId: bidder.id, amount: bidAmount(bidder) } : null
}

export function rollAuctionFinalCall(item: CraftedItemDef, auction: AuctionRecord, random = Math.random) {
  if (auction.participants.length === 0) return { outcome: 'none' as const, increase: 0, bid: null }
  const outcomeRoll = random()
  const outcome: 'greatSuccess' | 'slightSuccess' | 'failure' = outcomeRoll < 1 / 3 ? 'greatSuccess'
    : outcomeRoll < 2 / 3 ? 'slightSuccess' : 'failure'
  if (outcome === 'failure') return { outcome, increase: 0, bid: null }

  const minimumIncrease = outcome === 'greatSuccess' ? 80 : 5
  const maximumIncrease = outcome === 'greatSuccess' ? 100 : 40
  const increase = minimumIncrease + Math.floor(random() * (maximumIncrease - minimumIncrease + 1))
  const current = auction.bids[auction.bids.length - 1]?.amount ?? 0
  const referencePrice = Math.max(current, auction.minimum)
  const amount = referencePrice + increase
  let bid = nextAuctionBid(item, auction, amount, current < auction.minimum, true)
  if (!bid) {
    const leader = auction.bids[auction.bids.length - 1]?.participantId
    const lastBids = new Map(auction.bids.map(previous => [previous.participantId, previous.amount]))
    const challengers = auction.participants.filter(participant => participant.id !== leader)
    const bidder = (challengers.length ? challengers : auction.participants).slice()
      .sort((a, b) => (lastBids.get(a.id) ?? 0) - (lastBids.get(b.id) ?? 0))[0]
    bid = { participantId: bidder.id, amount }
  }
  return { outcome, increase, bid }
}

export function getUpcomingAuctionBid(item: CraftedItemDef, auction: AuctionRecord, mode: 'automatic' | 'extra'): AuctionBid | null {
  const last = auction.bids[auction.bids.length - 1]
  if (mode === 'automatic') {
    if (auction.bids.length >= TRADE_SETTINGS.maxAutomaticBids) return null
    return nextAuctionBid(item, auction, last ? last.amount + TRADE_SETTINGS.bidIncrement : auction.opening)
  }
  const current = last?.amount ?? 0
  const amount = current < auction.minimum
    ? Math.max(last ? current + TRADE_SETTINGS.bidIncrement : auction.opening, auction.minimum)
    : current + TRADE_SETTINGS.bidIncrement
  return nextAuctionBid(item, auction, amount, current < auction.minimum)
}

export function isDramaticAuctionBid(auction: AuctionRecord, bid: AuctionBid, mode: 'automatic' | 'extra'): boolean {
  const previous = auction.bids[auction.bids.length - 1]
  const increase = bid.amount - (previous?.amount ?? auction.opening)
  return increase > 0 && (increase >= auction.appraisal * TRADE_SETTINGS.dramaticBidAppraisalRatio
    || (mode === 'extra' && Boolean(previous) && bid.participantId !== previous?.participantId))
}

export function resolveAuction(item: CraftedItemDef, appraisal: number, participants: AuctionParticipant[]): AuctionResult {
  if (participants.some(participant => participant.excitable || participant.guaranteedBid)) {
    const auction: AuctionRecord = { version: 4, itemId: item.id, minimum: appraisal, appraisal, participants,
      opening: appraisal, gaugeMaximum: auctionGaugeMaximum(appraisal, appraisal, participants), bids: [], phase: 'live',
      extraBidOutcome: null, result: { winnerId: null, price: 0 }, status: 'pending', ticketUsed: true }
    while (auction.bids.length < TRADE_SETTINGS.maxAutomaticBids) {
      const last = auction.bids[auction.bids.length - 1]
      const bid = nextAuctionBid(item, auction, last ? last.amount + TRADE_SETTINGS.bidIncrement : appraisal)
      if (!bid) break
      auction.bids.push(bid)
    }
    const last = auction.bids[auction.bids.length - 1]
    return last ? { winnerId: last.participantId, price: last.amount } : { winnerId: null, price: 0 }
  }
  const opening = appraisal
  const bidders = participants
    .map(participant => ({
      id: participant.id,
      limit: Math.round(appraisal * (participant.baseMultiplier + (participantMatches(item, participant) ? participant.bonusMultiplier : 0))),
    }))
    .filter(bidder => bidder.limit >= opening)
  if (!bidders.length) return { winnerId: null, price: 0 }

  let leader = bidders[0]
  let price = opening
  let remaining = bidders.slice(1)
  while (remaining.length) {
    const challenger = remaining.shift()!
    const next = price + TRADE_SETTINGS.bidIncrement
    if (challenger.limit >= next) {
      price = next
      remaining.push(leader)
      leader = challenger
    }
  }
  return { winnerId: leader.id, price }
}
