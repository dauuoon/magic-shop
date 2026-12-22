import type { CraftedItemDef, StoneFrame } from './itemCrafting'
import type { RuneEffect } from '../lib/runeBoard'
import type { SpiritRarity } from '../types/game'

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
  featureBonus: 20,
  haggleIncrement: 10,
  haggleMinIncrement: -50,
  haggleMaxIncrement: 100,
  haggleAcceptanceChance: 0.5,
  buyerQualityPrice: 5,
  experienceTickets: 1,
  marketTickets: 1,
  defaultMarket: { id: 'starlight', name: '별빛 숲 교역소' },
  minimumMultipliers: [
    { id: 'low', label: '낮게', multiplier: 0.85 },
    { id: 'normal', label: '감정가', multiplier: 1 },
    { id: 'high', label: '높게', multiplier: 1.2 },
  ],
  openingMultiplier: 0.7,
  bidIncrement: 5,
  maxAutomaticBids: 13,
  gaugeMultiplier: 1.62,
  participants: [
    { id: 'heart', name: '미라', preference: '육각형 틀 수집', kind: 'frame', value: 'classic', baseMultiplier: 0.9, bonusMultiplier: 0.4, portrait: 'mira.webp', line: '육각형 틀은 제 컬렉션에 꼭 필요해요.' },
    { id: 'glow', name: '룬', preference: '광채 각인 선호', kind: 'effect', value: 'glow', baseMultiplier: 0.9, bonusMultiplier: 0.4, portrait: 'lune.webp', line: '저 광채 각인, 가까이서 보고 싶군요.' },
    { id: 'epic', name: '오렌', preference: '에픽 이상 선호', kind: 'rarity', value: 'epic', baseMultiplier: 0.9, bonusMultiplier: 0.4, portrait: 'oren.webp', line: '이 정도 등급이면 소장할 만하군요.' },
    { id: 'ward', name: '세나', preference: '보호 각인 선호', kind: 'effect', value: 'ward', baseMultiplier: 0.93, bonusMultiplier: 0.4, portrait: 'sena.webp', line: '오래 쓸 보호 각인을 찾고 있었어요.' },
    { id: 'square', name: '라비', preference: '사각형 틀 수집', kind: 'frame', value: 'rounded', baseMultiplier: 0.97, bonusMultiplier: 0.4, portrait: 'ravi.webp', line: '사각형 틀이라면 한 번 더 부르죠.' },
    { id: 'magic', name: '비올라', preference: '마법 재료 선호', kind: 'material', value: 'magic', baseMultiplier: 1.07, bonusMultiplier: 0.4, portrait: 'viola.webp', line: '마법 재료가 든 돌은 멀리서도 알아봐요.' },
  ] satisfies AuctionParticipant[],
} as const

export type AuctionBid = { participantId: string; amount: number }
export type AuctionResult = { winnerId: string | null; price: number }

export type AuctionRecord = {
  version: 2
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
  ticketUsed: true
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
  if (active.version === 2) return { ...state, active: { ...active, participants } }
  const opening = Math.round(active.appraisal * TRADE_SETTINGS.openingMultiplier)
  return {
    ...state,
    active: {
      ...active,
      participants,
      version: 2,
      opening,
      gaugeMaximum: auctionGaugeMaximum(active.appraisal, active.minimum, participants),
      bids: active.result.winnerId ? [{ participantId: active.result.winnerId, amount: active.result.price }] : [],
      phase: 'waiting',
      extraBidOutcome: 'none',
      legacyResult: active.result,
    },
  }
}

export function getAppraisal(item: CraftedItemDef): number {
  return TRADE_SETTINGS.rarityPrices[item.rarity ?? 'common'] + (item.connectionScore ?? 0) * TRADE_SETTINGS.connectionPrice
}

export type BuyerFeature = 'frame' | 'engraving'
export type BuyerInterest = 'hesitant' | 'interested' | 'favorable'
export type BuyerId = 'serena' | 'edwin'

export const BUYERS = {
  serena: { name: '세레나', preferredEffect: 'glow' as RuneEffect, portrait: 'assets/character/appraiser_expressions.png', idlePortrait: 'assets/character/appraiser_idle.png' },
  edwin: { name: '애드윈', preferredFrame: 'classic' as StoneFrame, portrait: 'assets/character/appraiser2_expressions.png', idlePortrait: 'assets/character/appraiser2_idle.png' },
} as const

export function getBuyerBaseOffer(item: CraftedItemDef, buyer: BuyerId): number {
  return getAppraisal(item) + (buyer === 'edwin' ? (item.connectionScore ?? 0) * TRADE_SETTINGS.buyerQualityPrice : 0)
}

export function buyerFeatureMatches(item: CraftedItemDef, feature: BuyerFeature, buyer: BuyerId = 'serena'): boolean {
  return buyer === 'edwin'
    ? feature === 'frame' && (item.frame ?? 'classic') === BUYERS.edwin.preferredFrame
    : feature === 'engraving' && Boolean(item.runeBoard?.effects.includes(BUYERS.serena.preferredEffect))
}

export function getBuyerInterest(item: CraftedItemDef, feature: BuyerFeature | null, buyer: BuyerId = 'serena'): BuyerInterest {
  if (feature) return buyerFeatureMatches(item, feature, buyer) ? 'favorable' : 'hesitant'
  return buyerFeatureMatches(item, 'frame', buyer) || buyerFeatureMatches(item, 'engraving', buyer) ? 'interested' : 'hesitant'
}

export function getBuyerProposal(item: CraftedItemDef, feature: BuyerFeature | null, increment: number = TRADE_SETTINGS.haggleIncrement, buyer: BuyerId = 'serena') {
  const baseOffer = getBuyerBaseOffer(item, buyer)
  const matched = feature !== null && buyerFeatureMatches(item, feature, buyer)
  const currentOffer = baseOffer + (matched ? TRADE_SETTINGS.featureBonus : 0)
  const proposedOffer = currentOffer + increment
  return {
    matched, currentOffer, proposedOffer,
    interest: getBuyerInterest(item, feature, buyer),
  }
}

export function auctionMinimums(appraisal: number) {
  return TRADE_SETTINGS.minimumMultipliers.map(({ id, label, multiplier }) => ({
    id, label, amount: Math.round(appraisal * multiplier),
  }))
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

export function nextAuctionBid(item: CraftedItemDef, auction: AuctionRecord, amount: number, allowLeader = false): AuctionBid | null {
  const leader = auction.bids[auction.bids.length - 1]?.participantId
  const lastBids = new Map(auction.bids.map(bid => [bid.participantId, bid.amount]))
  const bidder = auction.participants
    .filter(participant => (allowLeader || participant.id !== leader)
      && amount <= Math.round(auction.appraisal * (participant.baseMultiplier + (participantMatches(item, participant) ? participant.bonusMultiplier : 0))))
    .sort((a, b) => (lastBids.get(a.id) ?? 0) - (lastBids.get(b.id) ?? 0))[0]
  return bidder ? { participantId: bidder.id, amount } : null
}

export function resolveAuction(item: CraftedItemDef, appraisal: number, minimum: number, participants: AuctionParticipant[]): AuctionResult {
  const opening = Math.round(appraisal * TRADE_SETTINGS.openingMultiplier)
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
  if (price < minimum && leader.limit >= minimum) price = minimum
  return price >= minimum ? { winnerId: leader.id, price } : { winnerId: null, price }
}
