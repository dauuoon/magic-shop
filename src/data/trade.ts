import type { CraftedItemDef, StoneFrame } from './itemCrafting'
import type { RuneEffect } from '../lib/runeBoard'
import type { SpiritRarity } from '../types/game'
import { SPIRIT_RARITY_TOKENS } from './rarity'
import { STONE_FRAMES } from './itemCrafting'
import { STONE_ORNAMENTS } from './stoneOrnaments'
import type { StoneOrnament } from './stoneOrnaments'
import { RUNE_EFFECT_NAMES } from '../lib/runeBoard'
import { CRAFTING_MATERIALS } from './items'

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
}

export const TRADE_SETTINGS = {
  rarityPrices: { common: 80, rare: 120, epic: 170, legendary: 240 } satisfies Record<SpiritRarity, number>,
  connectionPrice: 5,
  appraisalDurationMs: 8000,
  appraisalZoomMs: 320,
  appraisalFeatureBonus: 15,
  experienceTickets: 1,
  marketTickets: 1,
  defaultMarket: { id: 'starlight', name: '별빛 숲 교역소' },
  bidIncrement: 5,
  maxAutomaticBids: 13,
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
export type PersonId = BuyerId | BidderId

export function getBidder(id: BidderId) {
  const bidder = TRADE_SETTINGS.participants.find(participant => participant.id === id)
  if (!bidder) throw new Error(`Unknown bidder: ${id}`)
  return bidder
}

export type AuctionBid = { participantId: string; amount: number }
export type AuctionResult = { winnerId: string | null; price: number }

export type AuctionRecord = {
  version: 2 | 3 | 4
  itemId: string
  minimum: number
  appraisal: number
  participants: AuctionParticipant[]
  opening: number
  gaugeMaximum: number
  bids: AuctionBid[]
  phase: 'live' | 'waiting'
  extraBidOutcome: 'accepted' | 'none' | null
  result: AuctionResult
  legacyResult?: AuctionResult
  status: 'pending' | 'settled'
  ticketUsed: boolean
}

export type AuctionState = {
  tickets: number
  experienceGranted: boolean
  visitedMarketIds: string[]
  active: AuctionRecord | null
}

export const createAuctionState = (): AuctionState => ({
  tickets: 0,
  experienceGranted: false,
  visitedMarketIds: [],
  active: null,
})

export function upgradeAuctionState(state: AuctionState): AuctionState {
  const active = state.active
  if (!active) return state
  const participants = active.participants.map(participant =>
    participant.id === 'heart' && participant.kind === 'frame' && participant.value === 'heart'
      ? { ...participant, preference: '육각형 틀 수집', value: 'classic', line: '육각형 틀은 제 컬렉션에 꼭 필요해요.' }
      : participant)
  const legacy = active.version !== 2 && active.version !== 3 && active.version !== 4
  return {
    ...state,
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
      phase: legacy ? 'waiting' : active.phase,
      extraBidOutcome: legacy ? 'none' : active.extraBidOutcome,
      result: active.result,
      ...((legacy || active.legacyResult) ? { legacyResult: active.legacyResult ?? active.result } : {}),
      status: active.status,
      ticketUsed: active.ticketUsed,
    },
  }
}

export function getAppraisal(item: CraftedItemDef): number {
  return TRADE_SETTINGS.rarityPrices[item.rarity ?? 'common'] + (item.connectionScore ?? 0) * TRADE_SETTINGS.connectionPrice
}

export type BuyerFeature = 'frame' | 'engraving' | 'ornament' | 'material'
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
    portrait: 'assets/character/appraiser_expressions.png', idlePortrait: 'assets/character/appraiser_idle.png',
  },
  edwin: {
    name: '에드윈', preferredMaterials: ['soil', 'ether', 'gem'], preferredFrame: 'classic' as StoneFrame,
    preferredEffect: 'ward' as RuneEffect, preferredEffects: ['ward', 'stable'] as RuneEffect[],
    preferredOrnaments: ['feather', 'vine'] as StoneOrnament[],
    portrait: 'assets/character/appraiser2_expressions.png', idlePortrait: 'assets/character/appraiser2_idle.png',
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
  return item.runeBoard?.ornament ? preferences.preferredOrnaments.includes(item.runeBoard.ornament) : false
}

export function getAppraisalBonusLabel(item: CraftedItemDef, appraisal: StoneAppraisal): string | null {
  if (appraisal.status !== 'completed' || !appraisal.bonusFeature) return null
  if (appraisal.bonusFeature === 'material') {
    const material = CRAFTING_MATERIALS.find(entry => entry.id === appraisal.bonusMaterialId)
    return material ? `${material.name} 재료 감정 보너스` : '재료 감정 보너스'
  }
  if (appraisal.bonusFeature === 'frame') return `${STONE_FRAMES[item.frame ?? 'classic'].name} 틀 감정 보너스`
  if (appraisal.bonusFeature === 'engraving') {
    const effect = item.runeBoard?.effects.find(value => BUYERS[appraisal.buyerId].preferredEffects.includes(value))
    return effect ? `${RUNE_EFFECT_NAMES[effect]} 각인 감정 보너스` : '각인 감정 보너스'
  }
  return item.runeBoard?.ornament ? `${STONE_ORNAMENTS[item.runeBoard.ornament].name} 장식 감정 보너스` : '장식 감정 보너스'
}

export function getAuctionParticipants(): AuctionParticipant[] {
  return TRADE_SETTINGS.participants.map(participant => ({ ...participant }))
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
  return Math.max(Math.ceil(appraisal * TRADE_SETTINGS.gaugeMultiplier), minimum + 15,
    ...participants.map(participant => Math.round(appraisal * (participant.baseMultiplier + participant.bonusMultiplier))))
}

export const AUCTION_RESERVE_POSITION = 100 / 6

export function auctionGaugePosition(amount: number, minimum: number, maximum: number): number {
  const position = amount <= minimum
    ? amount / minimum * AUCTION_RESERVE_POSITION
    : AUCTION_RESERVE_POSITION + (amount - minimum) / (maximum - minimum) * (100 - AUCTION_RESERVE_POSITION)
  return Math.max(0, Math.min(100, position))
}

export function nextAuctionBid(item: CraftedItemDef, auction: AuctionRecord, amount: number, allowLeader = false): AuctionBid | null {
  const leader = auction.bids[auction.bids.length - 1]?.participantId
  const lastBids = new Map(auction.bids.map(bid => [bid.participantId, bid.amount]))
  const bidder = auction.participants
    .filter(participant => (allowLeader || participant.id !== leader)
      && amount <= Math.round(auction.appraisal * (participant.baseMultiplier + (participantMatches(item, participant) ? participant.bonusMultiplier : 0))))
    .sort((a, b) => (lastBids.get(a.id) ?? 0) - (lastBids.get(b.id) ?? 0))[0]
  return bidder ? { participantId: bidder.id, amount } : null
}

export function resolveAuction(item: CraftedItemDef, appraisal: number, participants: AuctionParticipant[]): AuctionResult {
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
