import { useId } from 'react'
import type { RuneEffect } from '../lib/runeBoard'
import { RUNE_SYMBOL_PATHS, RUNE_SYMBOL_SCALE } from './runeSymbols'
import './RuneSymbol.css'

export default function RuneSymbol({ effect }: { effect: RuneEffect }) {
  const id = useId().replace(/:/g, '')
  const shadeId = `rune-shade-${id}`
  const maskId = `rune-mask-${id}`
  const transform = `scale(${RUNE_SYMBOL_SCALE[effect]})`
  return (
    <svg className="rune-symbol" data-effect={effect} viewBox="-30 -32 60 64" aria-hidden>
      <defs>
        <linearGradient id={shadeId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#251c29" />
          <stop offset="55%" stopColor="#251c29" stopOpacity="0.8" />
          <stop offset="100%" stopColor="#fff" stopOpacity="0.7" />
        </linearGradient>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="-30" y="-32" width="60" height="64">
          <path d={RUNE_SYMBOL_PATHS[effect]} transform={transform} stroke="#fff" strokeWidth="5" />
        </mask>
      </defs>
      <g mask={`url(#${maskId})`}>
        <path d={RUNE_SYMBOL_PATHS[effect]} transform={transform} stroke={`url(#${shadeId})`} strokeOpacity="0.75" strokeWidth="5" />
        <path d={RUNE_SYMBOL_PATHS[effect]} transform={`translate(-0.45 -0.75) ${transform}`} stroke="#201525" strokeOpacity="0.8" strokeWidth="2.7" />
        <path d={RUNE_SYMBOL_PATHS[effect]} transform={transform} stroke="#fff" strokeOpacity="0.65" strokeWidth="1.2" />
        <path d={RUNE_SYMBOL_PATHS[effect]} transform={`translate(0.45 0.75) ${transform}`} stroke="#fff" strokeOpacity="0.95" strokeWidth="1.5" />
      </g>
    </svg>
  )
}
