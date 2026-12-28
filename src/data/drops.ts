import type { DropDef } from '../types/game'

// TBD: final region/item-specific drop rates
export const DROPS: readonly DropDef[] = [] as const

// Draft runtime values aligned with the exploration system spec.
export const EXPEDITION_REWARD_DRAFT = {
  traceDropProbabilities: { none: 0.5, one: 0.3, two: 0.2 },
  manaSingleDropChancePerExpedition: 0.0001,
  auctionTicketDropChancePerExpedition: 0.1,
  matchingGameAvailability: 0.5,
  manaRewardMin: 0,
  manaRewardMax: 1,
  resultRevealDelayMs: 700,
  exploreSteps: 6,
  baseExpMin: 15,
  baseExpMax: 25,
  baseGoldMin: 10,
  baseGoldMax: 25,
  eventProbabilities: {
    material: 0.48,
    spirit: 0.18,
    regional: 0.14,
    treasure: 0.1,
    trace: 0.04,
    none: 0.09,
  },
} as const

export function rollExplorationTraceCount(random = Math.random): 0 | 1 | 2 {
  const roll = random()
  if (roll < EXPEDITION_REWARD_DRAFT.traceDropProbabilities.none) return 0
  if (roll < EXPEDITION_REWARD_DRAFT.traceDropProbabilities.none + EXPEDITION_REWARD_DRAFT.traceDropProbabilities.one) return 1
  return 2
}

export function rollExplorationAuctionTickets(random = Math.random()): 0 | 1 {
  return random < EXPEDITION_REWARD_DRAFT.auctionTicketDropChancePerExpedition ? 1 : 0
}

export function getExplorationGold(amount: number): number {
  return Math.floor(amount / 2)
}

export function getExplorationStepGold(successful: boolean): number {
  return successful ? 2 : 1
}

export function pickExplorationSpiritGames(gameKeys: readonly string[], count: number, random = Math.random): string[] {
  const choices = gameKeys.filter(key => key !== 'matching' || random() < EXPEDITION_REWARD_DRAFT.matchingGameAvailability)
  for (let i = choices.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1))
    ;[choices[i], choices[j]] = [choices[j], choices[i]]
  }
  return choices.slice(0, count)
}
