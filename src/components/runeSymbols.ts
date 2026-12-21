import type { RuneEffect } from '../lib/runeBoard'

export const RUNE_SYMBOL_SCALE: Record<RuneEffect, number> = { ward: 0.9, glow: 1, stable: 1 }

export const RUNE_SYMBOL_PATHS: Record<RuneEffect, string> = {
  ward: 'M 0 -23 Q 8 -17 18 -16 L 18 -3 C 18 10 12 20 0 26 C -12 20 -18 10 -18 -3 L -18 -16 Q -8 -17 0 -23 Z',
  glow: 'M 0 -25 C 1 -10 6 -1 18 0 C 6 1 1 10 0 25 C -1 10 -6 1 -18 0 C -6 -1 -1 -10 0 -25 Z',
  stable: 'M 0 -23 L 18 0 L 0 23 L -18 0 Z M 0 -13 L 10 0 L 0 13 L -10 0 Z',
}
