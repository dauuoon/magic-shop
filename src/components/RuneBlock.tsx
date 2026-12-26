import { useId } from 'react'
import type { CSSProperties } from 'react'
import { MATERIAL_COLOR_STOPS } from '../data/materialColors'
import type { RuneLeaderShape } from '../lib/runeBoard'

const SINGLE_PATH = 'M 20 1 H 180 L 199 20 V 180 L 180 199 H 20 L 1 180 V 20 Z'
const LARGE_PATH = 'M 10 1 H 90 L 99 10 V 90 L 109 100 H 190 L 199 110 V 190 L 190 199 H 10 L 1 190 V 10 Z'

type Props = {
  materialId: string
  large: boolean
  double?: boolean
  turns?: number
  leaderShape?: RuneLeaderShape
  className?: string
  style?: CSSProperties
}

export default function RuneBlock({ materialId, large, double = false, turns = 0, leaderShape = 'corner', className, style }: Props) {
  const id = useId().replace(/:/g, '')
  const line = large && leaderShape === 'line'
  const rotated = turns % 2 !== 0
  const width = line ? rotated ? 100 : 300 : double ? rotated ? 100 : 200 : 200
  const height = line ? rotated ? 300 : 100 : double ? rotated ? 200 : 100 : 200
  const shape = line || double
    ? `M 10 1 H ${width - 10} L ${width - 1} 10 V ${height - 10} L ${width - 10} ${height - 1} H 10 L 1 ${height - 10} V 10 Z`
    : large ? LARGE_PATH : SINGLE_PATH
  const [light, dark] = MATERIAL_COLOR_STOPS[materialId]
  const gradient = `rune-block-gradient-${id}`
  const clip = `rune-block-clip-${id}`
  const grain = `rune-block-grain-${id}`
  const marble = `rune-block-marble-${id}`
  const rotation = `rotate(${line || double ? 0 : turns * 90} 100 100)`
  const bevelScale = large ? 0.5 : double ? 0.72 : 1

  return (
    <svg className={className} style={style} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none"
      data-rune-block={large ? 'large' : double ? 'double' : 'single'} data-material={materialId} data-shape={large ? leaderShape : double ? 'double' : 'single'} aria-hidden="true">
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor={light} />
          <stop offset="0.56" stopColor={light} />
          <stop offset="1" stopColor={dark} />
        </linearGradient>
        <clipPath id={clip}><path d={shape} transform={rotation} /></clipPath>
        <filter id={grain} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.07" numOctaves="3" seed="8" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <filter id={marble} x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency="0.025" numOctaves="2" seed="5" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="10" xChannelSelector="R" yChannelSelector="G" />
          <feGaussianBlur stdDeviation="3" />
        </filter>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect width={width} height={height} fill={`url(#${gradient})`} />
        <g transform={rotation}>
          <g fill="none" strokeLinecap="round" filter={`url(#${marble})`}>
            <path d="M -30 172 C 30 168 17 95 75 94 S 111 38 175 33 S 207 5 230 -8" stroke="#fff" strokeOpacity="0.24" strokeWidth="38" />
            <path d="M -25 180 C 25 163 37 118 79 116 S 119 61 176 61 S 213 31 228 15" stroke="#fff" strokeOpacity="0.12" strokeWidth="16" />
            <path d="M -20 56 C 25 60 41 22 76 25 S 110 -2 140 -12" stroke="#fff" strokeOpacity="0.12" strokeWidth="24" />
          </g>
          <rect width={width} height={height} filter={`url(#${grain})`} opacity="0.16" style={{ mixBlendMode: 'soft-light' }} />
        </g>
        <path d={shape} fill="none" stroke="#fff" strokeOpacity="0.24" strokeWidth={7 * bevelScale} transform={`translate(${2 * bevelScale} ${2 * bevelScale}) ${rotation}`} />
        <path d={shape} fill="none" stroke="#1b1630" strokeOpacity="0.28" strokeWidth={10 * bevelScale} transform={`translate(${-3 * bevelScale} ${-3 * bevelScale}) ${rotation}`} />
      </g>
    </svg>
  )
}
