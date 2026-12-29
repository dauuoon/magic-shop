import { getCrystalShape } from '../data/crystal'
import type { CrystalPoint } from '../data/crystal'
import { MATERIAL_COLOR_STOPS } from '../data/materialColors'

type Props = {
  seed: number
  materialIds: [string, string, string]
  liquidSnapshot?: string
  id: string
  animated: boolean
}

const points = (vertices: CrystalPoint[]) => vertices.map(point => point.join(',')).join(' ')
const between = (a: CrystalPoint, b: CrystalPoint, t: number): CrystalPoint =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
const dustNoise = (seed: number, index: number) => {
  const value = Math.sin((seed % 100003) * .013 + index * 127.1) * 43758.5453
  return value - Math.floor(value)
}

export default function CrystalStone({ seed, materialIds, liquidSnapshot, id, animated }: Props) {
  const { outline, inner, center } = getCrystalShape(seed)
  const colors = materialIds.map(materialId => MATERIAL_COLOR_STOPS[materialId] ?? ['#a995c7', '#655282'])
  const clip = `${id}-crystal`
  const faceClip = `${id}-crystal-face`
  const body = `${id}-crystal-body`
  const depth = `${id}-crystal-depth`
  const gleam = `${id}-crystal-gleam`
  const rim = `${id}-crystal-rim`
  const refraction = `${id}-crystal-refraction`
  const glint = `${id}-crystal-glint`
  const coloredRim = `${id}-crystal-colored-rim`
  const facet = (index: number) => `${id}-crystal-facet-${index}`
  const flare = (index: number) => `${id}-crystal-flare-${index}`

  return <svg viewBox="0 0 100 100" aria-hidden="true" className={`crystal-stone${animated ? ' is-animated' : ''}`}>
    <defs>
      <clipPath id={clip}><polygon points={points(outline)} /></clipPath>
      <clipPath id={faceClip}><polygon points={points(inner)} /></clipPath>
      <linearGradient id={body} x1="0%" y1="0%" x2="95%" y2="100%">
        <stop offset="0%" stopColor="#f4f4ff" />
        <stop offset="22%" stopColor={colors[0][0]} />
        <stop offset="52%" stopColor={colors[1][0]} />
        <stop offset="80%" stopColor={colors[2][0]} />
        <stop offset="100%" stopColor={colors[2][1]} />
      </linearGradient>
      <radialGradient id={depth} cx="46%" cy="35%" r="70%">
        <stop offset="0%" stopColor="#efffff" stopOpacity=".1" />
        <stop offset="55%" stopColor="#28204d" stopOpacity=".08" />
        <stop offset="100%" stopColor="#130c34" stopOpacity=".72" />
      </radialGradient>
      <linearGradient id={gleam} x1="5%" y1="0%" x2="90%" y2="100%">
        <stop offset="0%" stopColor="#fff" stopOpacity=".8" />
        <stop offset="22%" stopColor="#e9fcff" stopOpacity=".2" />
        <stop offset="48%" stopColor="#fff" stopOpacity="0" />
        <stop offset="78%" stopColor="#221943" stopOpacity=".15" />
        <stop offset="100%" stopColor="#fff" stopOpacity=".55" />
      </linearGradient>
      <linearGradient id={rim} x1="0%" y1="0%" x2="85%" y2="100%">
        <stop offset="0%" stopColor="#fff" />
        <stop offset="32%" stopColor="#e8ffff" stopOpacity=".8" />
        <stop offset="67%" stopColor="#b8a7f5" stopOpacity=".5" />
        <stop offset="100%" stopColor="#fff" />
      </linearGradient>
      <linearGradient id={coloredRim} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor={colors[0][0]} />
        <stop offset="48%" stopColor={colors[1][0]} />
        <stop offset="100%" stopColor={colors[2][0]} />
      </linearGradient>
      <linearGradient id={refraction} x1="10%" y1="0%" x2="90%" y2="100%">
        <stop offset="0%" stopColor="#fff" stopOpacity=".95" />
        <stop offset="32%" stopColor="#e2fcff" stopOpacity=".65" />
        <stop offset="65%" stopColor={colors[1][0]} stopOpacity=".15" />
        <stop offset="100%" stopColor="#fff" stopOpacity=".75" />
      </linearGradient>
      <radialGradient id={glint}>
        <stop offset="0%" stopColor="#fff" stopOpacity=".95" />
        <stop offset="20%" stopColor="#fff" stopOpacity=".55" />
        <stop offset="100%" stopColor="#e1faff" stopOpacity="0" />
      </radialGradient>
      {outline.map((point, index) => {
        const next = (index + 1) % outline.length
        const outerMid = between(point, outline[next], .5)
        const innerMid = between(inner[index], inner[next], .5)
        const light = [0.85, 0.6, 0.25, 0.15, 0.55, 0.32, 0.2, 0.65][index]
        return <linearGradient key={index} id={facet(index)} gradientUnits="userSpaceOnUse"
          x1={outerMid[0]} y1={outerMid[1]} x2={innerMid[0]} y2={innerMid[1]}>
          <stop offset="0%" stopColor="#fff" stopOpacity={light} />
          <stop offset="22%" stopColor={colors[index % 3][0]} stopOpacity=".35" />
          <stop offset="70%" stopColor={colors[(index + 1) % 3][1]} stopOpacity=".25" />
          <stop offset="100%" stopColor="#1c123e" stopOpacity=".5" />
        </linearGradient>
      })}
      {colors.map(([color], index) => <radialGradient key={index} id={flare(index)}>
        <stop offset="0%" stopColor={color} stopOpacity=".8" />
        <stop offset="55%" stopColor={color} stopOpacity=".26" />
        <stop offset="100%" stopColor={color} stopOpacity="0" />
      </radialGradient>)}
    </defs>
    <g clipPath={`url(#${clip})`}>
      <rect width="100" height="100" fill={`url(#${body})`} />
      {liquidSnapshot && <image href={liquidSnapshot} width="100" height="100" preserveAspectRatio="none" opacity=".16"
        onError={() => console.error('결정의 재료 색결 이미지를 불러오지 못했습니다.')} />}
      <ellipse cx="22" cy="33" rx="43" ry="45" fill={`url(#${flare(0)})`} />
      <ellipse cx="78" cy="27" rx="43" ry="45" fill={`url(#${flare(1)})`} />
      <ellipse cx="55" cy="82" rx="50" ry="43" fill={`url(#${flare(2)})`} />
      <rect width="100" height="100" fill={`url(#${depth})`} />

      {outline.map((point, index) => {
        const next = (index + 1) % outline.length
        return <g key={index}>
          <polygon points={points([point, outline[next], inner[next], inner[index]])} fill={`url(#${facet(index)})`} />
          <path d={`M${point.join(' ')} L${inner[index].join(' ')}`} fill="none"
            stroke="#efffff" strokeOpacity=".36" strokeWidth=".45" />
        </g>
      })}
      <polygon points={points([outline[0], between(outline[0], outline[1], .23), inner[1], center])}
        fill={`url(#${refraction})`} opacity=".55" />
      <polygon points={points([outline[3], outline[4], inner[4], between(center, inner[3], .25)])}
        fill="#f3edff" fillOpacity=".18" />
      <polygon points={points([outline[5], outline[6], inner[6], between(center, inner[5], .4)])}
        fill="#dbffff" fillOpacity=".16" />

      <g clipPath={`url(#${faceClip})`}>
        <polygon points={points(inner)} fill="#161438" fillOpacity=".22" />
        <polygon points={points([inner[0], inner[1], inner[2], between(center, inner[2], .32), center])}
          fill="#dcfaff" fillOpacity=".36" />
        <polygon points={points([inner[2], inner[3], inner[4], between(center, inner[4], .32), center])}
          fill="#251747" fillOpacity=".42" />
        <polygon points={points([inner[4], inner[5], inner[6], between(center, inner[6], .28), center])}
          fill={colors[2][0]} fillOpacity=".34" />
        <polygon points={points([inner[6], inner[7], inner[0], center])}
          fill="#e1faff" fillOpacity=".27" />
        <polygon points={points([inner[0], between(inner[0], inner[1], .45), center, between(inner[4], center, .3)])}
          fill="#fff" fillOpacity=".19" />
        <polygon points={points([inner[2], center, inner[5], between(inner[5], inner[4], .42)])}
          fill="#eee7ff" fillOpacity=".22" />
        <polygon points={points([inner[0], between(inner[0], inner[1], .28), between(center, inner[2], .15), center])}
          fill={`url(#${refraction})`} opacity=".8" />
        <polygon points={points([between(inner[6], inner[7], .5), inner[7], center, between(inner[5], center, .3)])}
          fill="#dcffff" fillOpacity=".35" />
        <polygon points={points([center, between(inner[2], inner[3], .35), inner[3], inner[4]])}
          fill="#100b38" fillOpacity=".25" />
        <path d={`M${inner[0].join(' ')} L${center.join(' ')} L${inner[5].join(' ')}`}
          fill="none" stroke="#fff" strokeOpacity=".36" strokeWidth=".55" />
        <rect width="100" height="100" fill={`url(#${gleam})`} />
      </g>
      <polygon points={points(inner)} fill="none" stroke="#f4ffff" strokeOpacity=".36" strokeWidth=".5" strokeLinejoin="round" />
      <path d={`M${inner[0].join(' ')} L${center.join(' ')} L${inner[4].join(' ')} M${inner[2].join(' ')} L${center.join(' ')} L${inner[6].join(' ')}`}
        fill="none" stroke="#fff" strokeOpacity=".18" strokeWidth=".35" />
      <path d={`M${outline[7].join(' ')} L${outline[0].join(' ')} L${outline[1].join(' ')}`}
        fill="none" stroke="#fff" strokeOpacity=".8" strokeWidth="1.5" strokeLinecap="round" />
      <path d={`M${inner[7].join(' ')} L${inner[0].join(' ')} L${inner[1].join(' ')}`}
        fill="none" stroke="#fff" strokeOpacity=".65" strokeWidth=".7" strokeLinecap="round" />
      <ellipse cx="35" cy="64" rx="33" ry="28" fill={`url(#${flare(0)})`} opacity=".3" />
      <ellipse cx="67" cy="48" rx="29" ry="34" fill={`url(#${flare(1)})`} opacity=".26" />
      <ellipse cx="49" cy="80" rx="32" ry="20" fill={`url(#${flare(2)})`} opacity=".24" />
      {[0, 1, 2].map(phase => <g key={phase} className={`crystal-dust crystal-dust-${phase}`}>
        {Array.from({ length: 16 }, (_, index) => {
          const particle = phase * 16 + index
          const x = 12 + dustNoise(seed, particle * 4) * 76
          const y = 12 + dustNoise(seed, particle * 4 + 1) * 76
          const radius = .16 + dustNoise(seed, particle * 4 + 2) * .42
          const opacity = .35 + dustNoise(seed, particle * 4 + 3) * .55
          return <circle key={particle} cx={x.toFixed(2)} cy={y.toFixed(2)} r={radius.toFixed(2)}
            fill={particle % 4 === 0 ? colors[particle % 3][0] : '#fff'} opacity={opacity.toFixed(2)} />
        })}
      </g>)}
      <circle cx={center[0] - 13} cy={center[1] + 13} r="5" fill={`url(#${glint})`} opacity=".55" />
      <circle cx={center[0] + 12} cy={center[1] - 9} r="4" fill={`url(#${glint})`} opacity=".45" />
      <circle cx={inner[0][0]} cy={inner[0][1]} r="10" fill={`url(#${glint})`} opacity=".65" />
      <circle cx={inner[4][0]} cy={inner[4][1]} r="7" fill={`url(#${glint})`} opacity=".5" />
      <path className="crystal-sweep" d="M-50 0 L-30 0 L50 100 L30 100 Z" fill="#fff" opacity=".32" />
    </g>
    <polygon className="crystal-colored-rim" points={points(outline)} fill="none" stroke={`url(#${coloredRim})`} strokeWidth="3.5" strokeLinejoin="round" />
    <polygon points={points(outline)} fill="none" stroke={`url(#${rim})`} strokeWidth="1.1" strokeLinejoin="round" />
    <g className="crystal-sparkle" transform={`translate(${outline[1][0]} ${outline[1][1]})`}>
      <circle r="5" fill="#fff" opacity=".2" />
      <path d="M0 -9 Q.7 -.7 8 0 Q.7 .7 0 9 Q-.7 .7 -8 0 Q-.7 -.7 0 -9Z" fill="#fff" />
    </g>
  </svg>
}
