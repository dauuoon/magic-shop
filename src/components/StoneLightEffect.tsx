import { useId } from 'react'
import { STONE_LIGHT_EFFECTS } from '../data/stoneOrnaments'
import type { OrnamentPosition, StoneOrnament } from '../data/stoneOrnaments'
import { getCrystalShape } from '../data/crystal'
import type { CrystalPoint } from '../data/crystal'

type Props = {
  kind: StoneOrnament
  position?: OrnamentPosition
  className?: string
  layer?: 'back' | 'front' | 'icon'
  crystalSeed?: number
  colors?: [string, string, string]
}

function Glint({ x, y, size, className = '' }: { x: number; y: number; size: number; className?: string }) {
  return <path className={className} d={`M${x} ${y - size} Q${x + size * .12} ${y - size * .12} ${x + size * .6} ${y} Q${x + size * .12} ${y + size * .12} ${x} ${y + size} Q${x - size * .12} ${y + size * .12} ${x - size * .6} ${y} Q${x - size * .12} ${y - size * .12} ${x} ${y - size}Z`} fill="#fff" />
}

const PARTICLES = [
  [15, 20, 1.1], [91, 28, .8], [15, 78, 1],
] as const

const DEFAULT_OUTLINE: CrystalPoint[] = [
  [50, 10], [78, 22], [90, 50], [78, 78],
  [50, 90], [22, 78], [10, 50], [22, 22],
]

export default function StoneLightEffect({ kind, position = 'top', className = '', layer = 'icon', crystalSeed, colors }: Props) {
  const id = useId().replace(/:/g, '')
  const rotation = { top: 0, right: 90, bottom: 180, left: 270 }[position]
  const [main, second, third] = colors ?? [STONE_LIGHT_EFFECTS[kind].color, '#72ddff', '#e997ff']
  const halo = `${id}-halo`
  const haloSecond = `${id}-halo-second`
  const mistLight = `${id}-mist-light`
  const ring = `${id}-ring`
  const blur = `${id}-blur`
  const index = { top: 0, right: 2, bottom: 4, left: 6 }[position]
  const shape = crystalSeed === undefined ? undefined : getCrystalShape(crystalSeed)
  const outline = shape?.outline ?? DEFAULT_OUTLINE
  const center = shape?.center ?? [50, 50]
  const bloomPosition = (face: number, along: number, inset: number): CrystalPoint => {
    const from = outline[face]
    const to = outline[(face + 1) % 8]
    return [
      +((from[0] * (1 - along) + to[0] * along) * (1 - inset) + center[0] * inset).toFixed(2),
      +((from[1] * (1 - along) + to[1] * along) * (1 - inset) + center[1] * inset).toFixed(2),
    ]
  }
  const primary = bloomPosition(index, .75, .26)
  const secondary = bloomPosition((index + 4) % 8, .65, .2)
  const showBack = layer !== 'front'
  const showFront = layer !== 'back'

  return <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
    <defs>
      <radialGradient id={halo}>
        <stop offset="0%" stopColor={main} stopOpacity=".85" />
        <stop offset="42%" stopColor={main} stopOpacity=".34" />
        <stop offset="100%" stopColor={main} stopOpacity="0" />
      </radialGradient>
      <radialGradient id={haloSecond}>
        <stop offset="0%" stopColor={second} stopOpacity=".65" />
        <stop offset="100%" stopColor={second} stopOpacity="0" />
      </radialGradient>
      <radialGradient id={mistLight}>
        <stop offset="0%" stopColor="#ffffff" stopOpacity=".9" />
        <stop offset="40%" stopColor={third} stopOpacity=".55" />
        <stop offset="100%" stopColor={main} stopOpacity="0" />
      </radialGradient>
      <linearGradient id={ring} x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor={second} stopOpacity="0" />
        <stop offset="17%" stopColor={second} />
        <stop offset="39%" stopColor={third} />
        <stop offset="58%" stopColor="#ffffff" />
        <stop offset="77%" stopColor={main} />
        <stop offset="100%" stopColor={second} stopOpacity="0" />
      </linearGradient>
      <filter id={blur} x="-50%" y="-100%" width="200%" height="300%">
        <feGaussianBlur stdDeviation="3" />
      </filter>
    </defs>
    <g transform={`rotate(${rotation} 50 50)`} fill="none" strokeLinecap="round" strokeLinejoin="round">
      {kind === 'butterfly' && <g transform="rotate(22 50 50)">
        {showBack && <g className="light-ring-back" opacity=".78">
          <g filter={`url(#${blur})`}>
            <path d="M-12 52 C-16 29 9 23 31 25 C48 15 73 25 88 25 C103 29 116 38 112 52 C105 36 87 30 74 31 C53 24 45 30 29 29 C9 27 -3 39 -12 52Z" fill={`url(#${ring})`} opacity=".45" />
            <path className="light-ring-mist" d="M-12 51 C-5 32 13 29 28 31 C40 23 58 27 70 29 C88 25 105 36 112 52 C95 38 84 35 70 35 C52 30 43 33 30 35 C11 32 -1 42 -12 51Z" fill={`url(#${ring})`} opacity=".45" />
            <ellipse className="light-ring-stream light-ring-stream-1" cx="0" cy="0" rx="18" ry="7" fill={`url(#${halo})`} />
            <ellipse className="light-ring-stream light-ring-stream-2" cx="0" cy="0" rx="14" ry="6" fill={`url(#${haloSecond})`} />
            <ellipse className="light-ring-stream light-ring-stream-3" cx="0" cy="0" rx="14" ry="5" fill={`url(#${mistLight})`} />
          </g>
        </g>}
        {showFront && <g className="light-ring-front" opacity=".62">
          <g filter={`url(#${blur})`}>
            <path d="M-12 52 C-5 65 7 68 19 70 C30 77 38 73 48 78 C64 73 76 81 90 70 C101 68 109 59 112 52 C113 70 100 80 86 82 C68 89 57 81 43 85 C29 78 19 82 7 73 C-2 72 -12 62 -12 52Z" fill={`url(#${ring})`} opacity=".55" />
            <path className="light-ring-mist" d="M-12 52 C0 64 12 66 23 69 C39 66 48 77 60 74 C76 79 91 71 112 52 C104 70 90 76 75 78 C61 84 47 76 36 79 C19 72 5 75 -12 52Z" fill={`url(#${ring})`} opacity=".5" />
            <ellipse className="light-ring-stream light-ring-stream-1" cx="0" cy="0" rx="18" ry="7" fill={`url(#${halo})`} />
            <ellipse className="light-ring-stream light-ring-stream-2" cx="0" cy="0" rx="14" ry="6" fill={`url(#${haloSecond})`} />
            <ellipse className="light-ring-stream light-ring-stream-3" cx="0" cy="0" rx="14" ry="5" fill={`url(#${mistLight})`} />
          </g>
        </g>}
      </g>}
      {kind === 'feather' && showBack && <g className="light-reflected-glow">
        <ellipse cx="50" cy="40" rx="58" ry="56" fill={`url(#${halo})`} opacity=".55" />
        <g className="light-reflected-rays" filter={`url(#${blur})`}>
          <path className="light-reflected-ray light-reflected-ray-1" d="M45 42 Q15 28 -12 15 Q8 21 51 35Z" fill={main} opacity=".7" />
          <path className="light-reflected-ray light-reflected-ray-2" d="M46 52 Q17 58 5 75 Q17 65 50 59Z" fill={main} opacity=".5" />
          <path className="light-reflected-ray light-reflected-ray-3" d="M56 40 Q81 17 100 8 Q81 30 62 47Z" fill={second} opacity=".65" />
          <path className="light-reflected-ray light-reflected-ray-4" d="M59 54 Q79 61 95 78 Q76 69 53 62Z" fill={second} opacity=".4" />
          <path className="light-reflected-ray light-reflected-ray-5" d="M40 43 Q22 17 20 3 Q32 27 48 40Z" fill={third} opacity=".45" />
        </g>
      </g>}
      {kind === 'vine' && showBack && <g className="light-colored-aura">
        <ellipse cx="50" cy="40" rx="62" ry="61" fill={`url(#${halo})`} opacity=".5" />
        {PARTICLES.map(([x, y, size], index) => <g key={index} className={`light-colored-particle light-colored-particle-${index % 4}`}>
          <circle cx={x} cy={y} r={size * 5} fill={`url(#${index % 2 ? haloSecond : halo})`} />
          <circle cx={x} cy={y} r={size} fill={index % 2 ? second : main} />
        </g>)}
      </g>}
      {kind === 'vine' && showFront && <g className="light-colored-highlights">
        <g className="light-colored-particle light-colored-particle-1"><circle cx="18" cy="42" r="8" fill={`url(#${halo})`} /><Glint x={18} y={42} size={2.4} /></g>
        <g className="light-colored-particle light-colored-particle-3"><circle cx="78" cy="78" r="7" fill={`url(#${haloSecond})`} /><Glint x={78} y={78} size={1.8} /></g>
      </g>}
    </g>
    {kind === 'shell' && <g transform={`translate(${primary.join(' ')})`}>
      <g className="light-focused-primary">
        {showBack && <><ellipse rx="30" ry="28" fill={`url(#${halo})`} /><ellipse rx="12" ry="12" fill={`url(#${halo})`} opacity=".85" /></>}
        {showFront && <circle r="8" fill={`url(#${halo})`} opacity=".8" />}
      </g>
    </g>}
    {kind === 'shell' && <g transform={`translate(${secondary.join(' ')})`}>
      <g className="light-focused-secondary">
        {showBack && <ellipse rx="17" ry="16" fill={`url(#${halo})`} opacity=".7" />}
        {showFront && <circle r="5" fill={`url(#${halo})`} opacity=".55" />}
      </g>
    </g>}
  </svg>
}
