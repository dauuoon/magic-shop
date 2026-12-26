// Central constants for Spiria game runtime data
// Source of truth: balance/Spiria_Game_Balance_v1.0.xlsx

export const MAX_LEVEL = 99 as const
export const TOTAL_EXP_TO_MAX = 47_484 as const

export const INITIAL_MANA = 5 as const
export const MAX_MANA = 5 as const
export const MANA_PER_EXPLORE = 1 as const
export const MANA_REGEN_MINUTES = 20 as const // 20 minutes per +1 mana
export const MANA_REGEN_MS = MANA_REGEN_MINUTES * 60 * 1000
export const MANA_STORAGE_KEY = 'spiria.mana' as const
export const LEGACY_ENERGY_STORAGE_KEY = 'spiria.energy' as const

export const QUEST_BOARD_MAX_SLOTS = 6 as const
export const QUEST_RESPAWN_MINUTES = 20 as const

export const MAIN_COLOR = '#A894FF' as const
