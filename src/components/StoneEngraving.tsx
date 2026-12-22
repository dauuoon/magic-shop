import type { RuneEffect } from '../lib/runeBoard'
import RuneSymbol from './RuneSymbol'
import './CraftedItemIcon.css'

const positions: Record<number, { x: number; y: number; scale: number }[]> = {
  1: [{ x: 50, y: 50, scale: 1 }],
  2: [{ x: 34, y: 50, scale: 0.68 }, { x: 66, y: 50, scale: 0.68 }],
  3: [{ x: 35, y: 42, scale: 0.58 }, { x: 65, y: 42, scale: 0.58 }, { x: 50, y: 66, scale: 0.58 }],
}

export default function StoneEngraving({ effects }: { effects: readonly RuneEffect[] }) {
  if (effects.length === 0) return null

  return (
    <span className="stone-engraving" aria-hidden>
      <span className="stone-engraving-field">
        {effects.map((effect, index) => {
          const position = positions[effects.length][index]
          return (
            <span key={effect} className="stone-engraving-symbol" style={{
              left: `${position.x}%`, top: `${position.y}%`,
              width: `${45 * position.scale}%`, height: `${45 * position.scale}%`,
            }}>
              <RuneSymbol effect={effect} />
            </span>
          )
        })}
      </span>
    </span>
  )
}
