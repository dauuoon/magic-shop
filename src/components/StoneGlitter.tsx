import { GLOW_POWDERS } from '../data/glowPowder'
import type { GlowPoint, GlowType } from '../data/glowPowder'

const noise = (value: number) => {
  const result = Math.sin(value * 127.1 + 311.7) * 43758.5453
  return result - Math.floor(result)
}
const AURORA_COLORS = ['#e3ceff', '#a8e8ed', '#f4c9e8', '#c4eecf']

export default function StoneGlitter({ type, points, animated, sample = false, rock = false }: {
  type: GlowType; points: readonly GlowPoint[]; animated: boolean; sample?: boolean; rock?: boolean
}) {
  return <svg viewBox={sample ? '0 0 200 200' : '0 0 1000 1000'} preserveAspectRatio="none" aria-hidden="true"
    className={`${sample ? 'stone-powder-sample' : 'stone-color'} stone-glitter ${animated ? 'is-animated' : ''}${rock ? ' is-rocking' : ''}`}
    style={{ color: GLOW_POWDERS[type].color }}>
    {points.map(([x, y], index) => <g key={index} className="stone-glitter-cluster"
      style={{ animationDelay: `${-(index % 11) * .17}s` }}>
      {Array.from({ length: 5 }, (_, particle) => {
        const seed = index * 7 + particle
        const px = x + (noise(seed) - .5) * 75
        const py = y + (noise(seed + 500) - .5) * 75
        const radius = 2.5 + noise(seed + 900) * 4.5
        const fill = particle === 0 ? '#fff' : type === 'starlight' ? AURORA_COLORS[seed % AURORA_COLORS.length] : 'currentColor'
        return <circle key={particle} cx={px} cy={py} r={radius} fill={fill} opacity={.55 + noise(seed + 100) * .45} />
      })}
      {index % 5 === 0 && <circle cx={x} cy={y} r="7" fill="#fff" opacity=".85" />}
    </g>)}
  </svg>
}
