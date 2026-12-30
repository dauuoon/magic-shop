import { useId } from 'react'
import type { CSSProperties } from 'react'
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

const PARTICLES = [
  [15, 20, 1.1], [91, 28, .8], [15, 78, 1],
] as const

// [x, y, 반지름, 밝기] 빛 주변에 흩뿌리는 반짝이 가루. 뭉침과 빈틈, 밝기 차이가 생기도록 불규칙하게 둡니다.
const RING_DUST_BACK = [
  [-9, 43, .55, .9], [2, 34, .45, .35], [19, 19, .8, 1], [40, 26, .4, .5], [44, 13, .9, .4], [50, 18, .5, .85], [79, 21, 1.15, 1], [101, 36, .5, .3], [106, 29, .8, .7],
] as const
const RING_DUST_FRONT = [
  [-11, 60, .9, .45], [-2, 76, .4, .8], [3, 72, .7, .3], [17, 84, 1.15, 1], [44, 69, .5, .55], [49, 91, .75, .75], [55, 86, .4, .35], [77, 89, .55, 1], [94, 75, .45, .9], [113, 56, .7, .4],
] as const
const BEAM_DUST = [
  [-6, 24, .6, .9], [7, 14, .35, .6], [3, 47, .45, .7], [11, 67, .7, .5], [-1, 80, .4, .85], [23, 5, .55, .75], [85, 9, .7, .9], [103, 23, .4, .55], [89, 35, .45, .8], [99, 67, .6, .6], [86, 83, .35, .9],
] as const
const STAR_DUST = [
  [-8, 8, .35, .8], [8, 30, .25, .6], [17, -2, .5, 1], [27, 18, .25, .5], [1, 70, .35, .7], [20, 93, .25, .6], [74, -1, .3, .7], [80, 30, .45, .9], [94, 22, .25, .5], [108, 58, .35, .8], [76, 94, .5, .6], [101, 80, .25, .9],
] as const
// [x, y, 꼬리 길이, 머리 크기, 밝기, 낙하 시간(s), 시작 지연(s)] 오른쪽 위→왼쪽 아래로 떨어지는 별똥별입니다.
const METEORS = [
  [9, 19, 13, .48, .9, 2.9, -.2], [27, 4, 5, .2, .4, 4.3, -3.1], [91, 9, 9, .3, .65, 3.5, -1.3],
  [104, 41, 4, .17, .5, 5.1, -.9], [3, 57, 7, .22, .35, 3.9, -2.6], [83, 63, 16, .42, .75, 4.7, -3.9],
  [23, 83, 6, .34, .6, 2.6, -1.8], [71, 25, 11, .24, .45, 5.6, -4.4], [96, 86, 5, .2, .7, 3.2, -.6],
] as const
// 샤인의 큰 빛 중심을 기준으로 한 위치입니다.
const SHINE_DUST = [
  [-23, -5, .6, 1], [-18, -18, .4, .65], [-7, -25, .75, .85], [13, -20, .35, .9], [23, -8, .55, .6], [20, 14, .4, .85], [5, 23, .65, .7], [-16, 17, .35, .8], [-27, 9, .45, .55],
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
  const shineCore = `${id}-shine-core`
  const mistLight = `${id}-mist-light`
  const ring = `${id}-ring`
  const blur = `${id}-blur`
  const softBlur = `${id}-soft-blur`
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
  const primary = bloomPosition(index, .94, .08)
  const secondary = bloomPosition((index + 4) % 8, .9, .1)
  const showBack = layer !== 'front'
  const showFront = layer !== 'back'
  // 링 가루는 링의 흐름(앞쪽은 왼→오른, 뒤쪽은 오른→왼)을 따라 타원 접선 방향으로 움직입니다.
  const alongRing = (direction: 1 | -1) => (x: number, _y: number, index: number): CrystalPoint => {
    const across = Math.max(-.9, Math.min(.9, (x - 50) / 62))
    const slope = -.4 * across / Math.sqrt(1 - across * across)
    const travel = direction * (4 + index * 3 % 5) / Math.hypot(1, slope)
    return [travel, travel * slope]
  }
  const floating = (_x: number, _y: number, index: number): CrystalPoint => {
    const travel = 2 + index * 3 % 4 * .6
    return [Math.cos(index * 2.4) * travel, Math.sin(index * 2.4) * travel]
  }
  const sparkleDust = (dust: ReadonlyArray<readonly [number, number, number, number]>, drift: typeof floating, core = '#fff', coreScale = .8) => <g className="light-dust">
    {dust.map(([x, y, size, brightness], index) => {
      const [driftX, driftY] = drift(x, y, index)
      const style = {
        '--drift-x': `${(driftX / 2).toFixed(2)}px`,
        '--drift-y': `${(driftY / 2).toFixed(2)}px`,
        '--drift-time': `${2.6 + index * 7 % 9 * .3}s`,
        '--twinkle-time': `${1.3 + index * 5 % 7 * .25}s`,
        '--dust-delay': `${-(index * 11 % 13) * .37}s`,
      } as CSSProperties
      return <g key={index} className="light-dust-sparkle" style={style}>
        <g opacity={brightness}>
          <circle cx={x} cy={y} r={size * 2.6} fill={`url(#${index % 2 ? haloSecond : halo})`} />
          <circle cx={x} cy={y} r={size * coreScale} fill={core} />
        </g>
      </g>
    })}
  </g>

  const meteorTail = [`${id}-meteor-tail`, `${id}-meteor-tail-second`]

  return <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
    <defs>
      {kind === 'vine' && [main, second].map((color, index) => <linearGradient key={index} id={meteorTail[index]} x1="100%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor={color} stopOpacity="0" />
        <stop offset="70%" stopColor={color} stopOpacity=".85" />
        <stop offset="100%" stopColor="#ffffff" />
      </linearGradient>)}
      <radialGradient id={halo}>
        <stop offset="0%" stopColor={main} stopOpacity=".85" />
        <stop offset="42%" stopColor={main} stopOpacity=".34" />
        <stop offset="100%" stopColor={main} stopOpacity="0" />
      </radialGradient>
      <radialGradient id={shineCore}>
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="28%" stopColor="#ffffff" stopOpacity=".92" />
        <stop offset="58%" stopColor={main} stopOpacity=".65" />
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
      <filter id={softBlur} x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="1.4" />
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
        {showBack && sparkleDust(RING_DUST_BACK, alongRing(-1))}
        {showFront && sparkleDust(RING_DUST_FRONT, alongRing(1))}
      </g>}
      {kind === 'feather' && showBack && <g className="light-reflected-glow">
        <ellipse cx="50" cy="40" rx="58" ry="56" fill={`url(#${halo})`} opacity=".75" />
        <g className="light-reflected-rays" filter={`url(#${blur})`}>
          <path className="light-reflected-ray light-reflected-ray-1" d="M45 42 Q15 28 -12 15 Q8 21 51 35Z" fill={main} opacity=".95" />
          <path className="light-reflected-ray light-reflected-ray-2" d="M46 52 Q17 58 5 75 Q17 65 50 59Z" fill={main} opacity=".75" />
          <path className="light-reflected-ray light-reflected-ray-3" d="M56 40 Q81 17 100 8 Q81 30 62 47Z" fill={second} opacity=".9" />
          <path className="light-reflected-ray light-reflected-ray-4" d="M59 54 Q79 61 95 78 Q76 69 53 62Z" fill={second} opacity=".65" />
          <path className="light-reflected-ray light-reflected-ray-5" d="M40 43 Q22 17 20 3 Q32 27 48 40Z" fill={third} opacity=".7" />
        </g>
        <g filter={`url(#${softBlur})`}>
          <path className="light-reflected-core light-reflected-core-1" d="M45 41 Q17 27 -10 16 Q14 23 49 37Z" fill={main} />
          <path className="light-reflected-core light-reflected-core-3" d="M57 41 Q80 20 98 10 Q81 27 61 45Z" fill={second} />
        </g>
        {sparkleDust(BEAM_DUST, floating)}
      </g>}
      {kind === 'vine' && showBack && <g className="light-colored-aura">
        <ellipse cx="50" cy="40" rx="62" ry="61" fill={`url(#${halo})`} opacity=".5" />
        {PARTICLES.map(([x, y, size], index) => <g key={index} className={`light-colored-particle light-colored-particle-${index % 4}`}>
          <circle cx={x} cy={y} r={size * 3.8} fill={`url(#${index % 2 ? haloSecond : halo})`} />
          <circle cx={x} cy={y} r={size * .75} fill={index % 2 ? second : main} />
        </g>)}
      </g>}
      {kind === 'vine' && showBack && <g className="light-colored-highlights">
        <g className="light-colored-particle light-colored-particle-3">
          <circle cx="69" cy="75" r="12" fill={`url(#${haloSecond})`} opacity=".8" />
          <circle cx="69" cy="75" r="6.5" fill={`url(#${shineCore})`} opacity=".6" filter={`url(#${softBlur})`} />
          <circle cx="84" cy="66" r="5" fill={`url(#${haloSecond})`} />
          <circle cx="84" cy="66" r="2.4" fill={`url(#${shineCore})`} opacity=".75" />
        </g>
      </g>}
      {kind === 'vine' && showBack && <g className="light-meteor-sky">
        {sparkleDust(STAR_DUST, floating)}
        {/* 위치 회전은 따르되, 별똥별은 어느 방향을 골라도 아래로 떨어지도록 되돌립니다. */}
        {METEORS.map(([x, y, length, size, brightness, duration, delay], index) => <g key={index} transform={`translate(${x} ${y}) rotate(${-rotation})`} opacity={brightness}>
          <g className="light-meteor" style={{ animationDuration: `${duration}s`, animationDelay: `${delay}s` }}>
            <path d={`M${-size * .7} ${-size * .7} L${length * .72} ${-length * .7} L${size * .7} ${size * .7}Z`} fill={`url(#${meteorTail[index % 2]})`} />
            <circle r={size * 3} fill={`url(#${index % 2 ? haloSecond : halo})`} />
            <circle r={size} fill="#fff" />
          </g>
        </g>)}
      </g>}
      {kind === 'vine' && showFront && <g className="light-colored-highlights">
        <g className="light-colored-particle light-colored-particle-1"><circle cx="18" cy="42" r="12" fill={`url(#${halo})`} /><circle cx="18" cy="42" r="4.8" fill={`url(#${shineCore})`} /></g>
      </g>}
    </g>
    {kind === 'shell' && <g transform={`translate(${primary.join(' ')})`}>
      <g className="light-focused-primary">
        {showBack && <><ellipse rx="42" ry="39" fill={`url(#${halo})`} /><ellipse rx="22" ry="22" fill={`url(#${halo})`} /></>}
        {showFront && <circle r="18" fill={`url(#${shineCore})`} />}
      </g>
      {showFront && sparkleDust(SHINE_DUST, floating, `url(#${shineCore})`, 1.9)}
    </g>}
    {kind === 'shell' && <g transform={`translate(${secondary.join(' ')})`}>
      <g className="light-focused-secondary">
        {showBack && <ellipse rx="17" ry="16" fill={`url(#${halo})`} opacity=".6" />}
        {showFront && <circle r="7" fill={`url(#${shineCore})`} opacity=".6" />}
      </g>
    </g>}
  </svg>
}
