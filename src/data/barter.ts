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
  refreshedSelection?: string
}

export type BarterProposal = {
  id: string
  kind: Exclude<BarterOffer['kind'], 'refreshTicket'>
  itemId?: string
  amount: number
  value: number
}

export const BARTER_MATERIAL_VALUES: Record<string, number> = {
  flower: 10, leaf: 10, soil: 10,
  water: 12, fire: 12, wind: 12,
  star: 15, moon: 15, light: 15,
  magic: 20, ether: 20, gem: 20,
}

const BARTER_AUCTION_BUNDLE_UNIT_VALUE = 70

export const BARTER_OFFERS: readonly BarterOffer[] = [
  { id: 'auction-ticket', kind: 'auctionTicket', amount: 1, requiredValue: 80, weight: 2 },
  { id: 'refresh-ticket', kind: 'refreshTicket', amount: 1, requiredValue: 80, weight: 2 },
  ...CRAFTING_MATERIALS.map(item => ({
    id: `material-${item.id}`, kind: 'material' as const, itemId: item.id,
    amount: 4, requiredValue: BARTER_MATERIAL_VALUES[item.id] * 5, weight: 3,
  })),
]

export function pickBarterOffer(previous?: BarterOffer, random = Math.random): BarterOffer {
  const choices = BARTER_OFFERS.filter(offer => offer.weight > 0 && offer.id !== previous?.id
    && offer.kind !== 'refreshTicket')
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

export function getBarterSelectionValue(selection: Record<string, number>, inventory: Record<string, number>,
  craftedItems: Record<string, CraftedItemDef>, appraisals: Record<string, StoneAppraisal>, auction: AuctionState): number | null {
  const entries = Object.entries(selection)
  if (!entries.length) return null
  let total = 0
  for (const [id, count] of entries) {
    const value = getBarterItemValue(id, craftedItems, appraisals, auction)
    if (value === null || !Number.isSafeInteger(count) || count < 1 || count > (inventory[id] ?? 0)) return null
    total += value * count
    if (!Number.isSafeInteger(total)) return null
  }
  return total
}

export function getBarterProposals(total: number, selection: Record<string, number>): BarterProposal[] {
  const proposals: BarterProposal[] = []
  for (const offer of BARTER_OFFERS) {
    if (offer.kind === 'refreshTicket') continue
    if (offer.kind === 'material' && offer.itemId) {
      if (selection[offer.itemId]) continue
      const unitValue = BARTER_MATERIAL_VALUES[offer.itemId]
      const amount = Math.floor((total - 5) / unitValue)
      const value = amount * unitValue
      if (amount > 0 && total - value <= 10) {
        proposals.push({ id: `${offer.id}:${amount}`, kind: offer.kind, itemId: offer.itemId, amount, value })
      }
    } else if (offer.kind === 'auctionTicket') {
      const bundleAmount = Math.floor((total - 5) / BARTER_AUCTION_BUNDLE_UNIT_VALUE)
      const bundleValue = bundleAmount * BARTER_AUCTION_BUNDLE_UNIT_VALUE
      if (total >= 240 && total <= 270) {
        proposals.push({ id: `${offer.id}:3`, kind: offer.kind, amount: 3, value: 3 * BARTER_AUCTION_BUNDLE_UNIT_VALUE })
      } else if (bundleAmount >= 2 && total - bundleValue <= 10) {
        proposals.push({ id: `${offer.id}:${bundleAmount}`, kind: offer.kind, amount: bundleAmount, value: bundleValue })
      } else if (total - offer.requiredValue >= 5 && total - offer.requiredValue <= 10) {
        proposals.push({ id: `${offer.id}:1`, kind: offer.kind, amount: 1, value: offer.requiredValue })
      }
    }
  }
  return proposals
}

export function getBarterChoiceProposals(total: number, selection: Record<string, number>): BarterProposal[] {
  const counts = Object.values(selection)
  if (!Number.isSafeInteger(total) || total < 1 || !counts.length
    || counts.some(count => !Number.isSafeInteger(count) || count < 1)) return []
  return (['star', 'wind'] as const).flatMap(itemId => {
    if (selection[itemId]) return []
    const unitValue = BARTER_MATERIAL_VALUES[itemId]
    const amount = Math.floor((total - 5) / unitValue)
    return amount > 0
      ? [{ id: `material-${itemId}:${amount}`, kind: 'material' as const, itemId, amount, value: amount * unitValue }]
      : []
  })
}

export function getBarterProposal(seed: BarterOffer, total: number, selection: Record<string, number>): BarterProposal | null {
  const proposals = getBarterProposals(total, selection)
  if (!proposals.length) return null
  const index = BARTER_OFFERS.findIndex(offer => offer.id === seed.id)
  if (index < 0) throw new Error('알 수 없는 교환 제안입니다.')
  const ticket = proposals.find(offer => offer.kind === 'auctionTicket')
  if (ticket) return ticket
  return proposals[index % proposals.length]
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
    || !Number.isSafeInteger(state.refreshTickets) || (state.refreshTickets ?? -1) < 0
    || (state.refreshedSelection !== undefined && typeof state.refreshedSelection !== 'string')) return null
  return { day: state.day, offer: { ...offer }, completed: state.completed, refreshTickets: state.refreshTickets!,
    ...(state.refreshedSelection !== undefined && { refreshedSelection: state.refreshedSelection }) }
}
