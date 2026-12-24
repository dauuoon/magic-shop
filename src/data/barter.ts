import { CRAFTING_MATERIALS } from './items'
import { getAppraisal } from './trade'
import type { CraftedItemDef } from './itemCrafting'
import type { AuctionState, StoneAppraisal } from './trade'

export type BarterOffer = {
  id: string
  kind: 'auctionTicket' | 'refreshTicket' | 'material'
  itemId?: string
  amount: number
  requiredValue: number
  weight: number
}

export type BarterState = {
  day: string
  offer: BarterOffer
  completed: boolean
  refreshTickets: number
}

export const BARTER_MATERIAL_VALUES: Record<string, number> = {
  flower: 10, leaf: 10, soil: 10,
  water: 12, fire: 12, wind: 12,
  star: 15, moon: 15, light: 15,
  magic: 20, ether: 20, gem: 20,
}

export const BARTER_OFFERS: readonly BarterOffer[] = [
  { id: 'auction-ticket', kind: 'auctionTicket', amount: 1, requiredValue: 160, weight: 1 },
  { id: 'refresh-ticket', kind: 'refreshTicket', amount: 1, requiredValue: 80, weight: 2 },
  ...CRAFTING_MATERIALS.map(item => ({
    id: `material-${item.id}`, kind: 'material' as const, itemId: item.id,
    amount: 4, requiredValue: BARTER_MATERIAL_VALUES[item.id] * 5, weight: 3,
  })),
]

export function pickBarterOffer(previous?: BarterOffer, random = Math.random): BarterOffer {
  const choices = BARTER_OFFERS.filter(offer => offer.weight > 0 && offer.id !== previous?.id
    && !(previous?.kind === 'refreshTicket' && offer.kind === 'refreshTicket'))
  const total = choices.reduce((sum, offer) => sum + offer.weight, 0)
  if (!choices.length || total <= 0) throw new Error('교환소에 선택 가능한 제안이 없습니다.')
  let cursor = random() * total
  for (const offer of choices) {
    cursor -= offer.weight
    if (cursor < 0) return { ...offer }
  }
  return { ...choices[choices.length - 1] }
}

export function getBarterItemValue(id: string, craftedItems: Record<string, CraftedItemDef>,
  appraisals: Record<string, StoneAppraisal>, auction: AuctionState): number | null {
  if (Object.prototype.hasOwnProperty.call(BARTER_MATERIAL_VALUES, id)) return BARTER_MATERIAL_VALUES[id]
  const item = craftedItems[id]
  if (!item?.liquidSnapshot || appraisals[id]?.status === 'pending'
    || (auction.active?.status === 'pending' && auction.active.itemId === id)) return null
  const appraisal = appraisals[id]
  return appraisal?.status === 'completed' ? appraisal.finalPrice : getAppraisal(item)
}

export function parseBarterState(value: unknown): BarterState | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const state = value as Partial<BarterState>
  const offer = state.offer
  if (typeof state.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(state.day)
    || !offer || typeof offer !== 'object'
    || !BARTER_OFFERS.some(entry => entry.id === offer.id && entry.kind === offer.kind && entry.itemId === offer.itemId)
    || !Number.isSafeInteger(offer.amount) || offer.amount < 1
    || !Number.isSafeInteger(offer.requiredValue) || offer.requiredValue < 1
    || typeof offer.weight !== 'number' || !Number.isFinite(offer.weight) || offer.weight <= 0
    || typeof state.completed !== 'boolean'
    || !Number.isSafeInteger(state.refreshTickets) || (state.refreshTickets ?? -1) < 0) return null
  return { day: state.day, offer: { ...offer }, completed: state.completed, refreshTickets: state.refreshTickets! }
}
