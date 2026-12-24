import type { HiddenStageReward, RegionTrace } from '../types/game'

export const HIDDEN_STAGE_TRACE_REQUIRED_AMOUNT = 10 as const
export const EXPEDITION_SKIP_TRACE_COST = 5 as const

export const REGION_TRACES: readonly RegionTrace[] = [
  {
    regionId: 'starlight_forest',
    itemId: 'forest_trace',
    name: '숲의 잔향',
    hiddenStageRequiredAmount: HIDDEN_STAGE_TRACE_REQUIRED_AMOUNT,
    dropChance: 'TBD',
    dropAmount: 'TBD',
  },
  {
    regionId: 'wind_canyon',
    itemId: 'wind_trace',
    name: '바람의 메아리',
    hiddenStageRequiredAmount: HIDDEN_STAGE_TRACE_REQUIRED_AMOUNT,
    dropChance: 'TBD',
    dropAmount: 'TBD',
  },
  {
    regionId: 'frozen_lake',
    itemId: 'lake_trace',
    name: '설원의 기억',
    hiddenStageRequiredAmount: HIDDEN_STAGE_TRACE_REQUIRED_AMOUNT,
    dropChance: 'TBD',
    dropAmount: 'TBD',
  },
  {
    regionId: 'flame_ruins',
    itemId: 'ruins_trace',
    name: '화염의 잔재',
    hiddenStageRequiredAmount: HIDDEN_STAGE_TRACE_REQUIRED_AMOUNT,
    dropChance: 'TBD',
    dropAmount: 'TBD',
  },
  {
    regionId: 'dark_swamp',
    itemId: 'final_trace',
    name: '어둠의 흔적',
    hiddenStageRequiredAmount: HIDDEN_STAGE_TRACE_REQUIRED_AMOUNT,
    dropChance: 'TBD',
    dropAmount: 'TBD',
  },
] as const

export const HIDDEN_STAGE_REWARD_DRAFT: readonly HiddenStageReward[] = [
  {
    regionId: 'starlight_forest',
    mana: 'TBD',
    gold: 'TBD',
    exp: 'TBD',
  },
  {
    regionId: 'wind_canyon',
    mana: 'TBD',
    gold: 'TBD',
    exp: 'TBD',
  },
  {
    regionId: 'frozen_lake',
    mana: 'TBD',
    gold: 'TBD',
    exp: 'TBD',
  },
  {
    regionId: 'flame_ruins',
    mana: 'TBD',
    gold: 'TBD',
    exp: 'TBD',
  },
  {
    regionId: 'dark_swamp',
    mana: 'TBD',
    gold: 'TBD',
    exp: 'TBD',
  },
] as const
