import { useId } from 'react'
import type { RuneEffect } from '../lib/runeBoard'
import { RUNE_SYMBOL_PATHS, RUNE_SYMBOL_SCALE } from './runeSymbols'
import './CraftedItemIcon.css'

const positions: Record<number, { x: number; y: number; scale: number }[]> = {
  1: [{ x: 50, y: 50, scale: 1 }],
  2: [{ x: 34, y: 50, scale: 0.68 }, { x: 66, y: 50, scale: 0.68 }],
  3: [{ x: 35, y: 42, scale: 0.58 }, { x: 65, y: 42, scale: 0.58 }, { x: 50, y: 66, scale: 0.58 }],
}

export default function StoneEngraving({ effects }: { effects: readonly RuneEffect[] }) {
  const id = useId().replace(/:/g, '')
  if (effects.length === 0) return null

  return (
    <span className="stone-engraving" aria-hidden>
      <svg viewBox="0 0 100 100">
        {effects.map((effect, index) => {
          const position = positions[effects.length][index]
          const maskId = `stone-engraving-${id}-${index}`
          const path = RUNE_SYMBOL_PATHS[effect]
          return (
            <g key={effect} data-effect={effect} transform={`translate(${position.x} ${position.y}) scale(${position.scale * 0.86 * RUNE_SYMBOL_SCALE[effect]})`}>
              <mask id={maskId} maskUnits="userSpaceOnUse" x="-35" y="-35" width="70" height="70">
                <path d={path} fill="none" stroke="white" strokeWidth="4.5" strokeLinejoin="round" />
              </mask>
              <g mask={`url(#${maskId})`} fill="none" strokeLinejoin="round">
                <path d={path} stroke="#705384" strokeOpacity="0.86" strokeWidth="4.5" />
                <path d={path} stroke="#fff8ff" strokeOpacity="0.96" strokeWidth="2.8" />
                <path d={path} stroke="var(--stone-accent)" strokeOpacity="0.28" strokeWidth="2.8" />
                <path d={path} stroke="#634b79" strokeOpacity="0.78" strokeWidth="1.2" transform="translate(0 -1.55)" />
                <path d={path} stroke="#fff" strokeOpacity="0.95" strokeWidth="1" transform="translate(0 1.25)" />
              </g>
            </g>
          )
        })}
      </svg>
    </span>
  )
}
