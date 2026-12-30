import type { CSSProperties } from 'react'
import { getCrystalShape, getFacetedCrystalLighting } from '../data/crystal'
import type { CrystalPoint } from '../data/crystal'
import { MATERIAL_COLOR_STOPS } from '../data/materialColors'
import type { CraftRatios } from '../data/itemCrafting'
import { getSecondPriorityMaterialId } from '../lib/runeBoard'

type Props = {
  seed: number
  materialIds: [string, string, string]
  modifierMaterialId?: string
  craftRatios?: CraftRatios
  liquidSnapshot?: string
  id: string
  animated: boolean
  rock?: boolean
  simplifySparkles?: boolean
}

const points = (vertices: CrystalPoint[]) => vertices.map(point => point.join(',')).join(' ')
const between = (a: CrystalPoint, b: CrystalPoint, amount: number): CrystalPoint =>
  [a[0] + (b[0] - a[0]) * amount, a[1] + (b[1] - a[1]) * amount]
const mix = (a: string, b: string, amount: number) => {
  const channels = [1, 3, 5].map(offset => Math.round(
    parseInt(a.slice(offset, offset + 2), 16) * (1 - amount) + parseInt(b.slice(offset, offset + 2), 16) * amount,
  ).toString(16).padStart(2, '0'))
  return `#${channels.join('')}`
}
const vivid = (color: string) => {
  const channels = [1, 3, 5].map(offset => parseInt(color.slice(offset, offset + 2), 16))
  const min = Math.min(...channels)
  const range = Math.max(...channels) - min
  if (!range) return color
  const saturated = `#${channels.map(channel =>
    Math.round(channel * .45 + (channel - min) / range * 255 * .55).toString(16).padStart(2, '0'),
  ).join('')}`
  return mix(saturated, '#ffffff', .05)
}
const noise = (seed: number, index: number) => {
  const value = Math.sin((seed % 100003) * .013 + index * 127.1) * 43758.5453
  return value - Math.floor(value)
}
const sparkleStyle = (seed: number, particle: number): CSSProperties & { '--sparkle-low': number; '--sparkle-high': number } => ({
  '--sparkle-low': +(0.12 + noise(seed, 1000 + particle * 3) * .35).toFixed(3),
  '--sparkle-high': +(0.65 + noise(seed, 1001 + particle * 3) * .35).toFixed(3),
  animationDuration: `${(1.8 + (particle * 37 % 117) * .027).toFixed(3)}s`,
  animationDelay: `${(-noise(seed, 1002 + particle * 3) * 5).toFixed(3)}s`,
})

export default function FacetedCrystalStone({ seed, materialIds, modifierMaterialId, craftRatios, liquidSnapshot, id, animated, rock = true, simplifySparkles = false }: Props) {
  const { outline, inner, center } = getCrystalShape(seed)
  const { brightFace, darkFace } = getFacetedCrystalLighting(seed)
  const secondId = craftRatios && modifierMaterialId
    ? getSecondPriorityMaterialId(materialIds, craftRatios, modifierMaterialId) : undefined
  const ranked = craftRatios && modifierMaterialId && secondId
    ? [modifierMaterialId, secondId, ...materialIds.filter(id => id !== modifierMaterialId && id !== secondId)]
      .map(materialId => ({ materialId, ratio: craftRatios[materialIds.indexOf(materialId)] }))
    : undefined
  const materialColors = (ranked ? ranked.map(entry => entry.materialId) : materialIds)
    .map(materialId => MATERIAL_COLOR_STOPS[materialId] ?? ['#a995c7', '#655282'])
  const multiColor = new Set(materialColors.map(stops => stops.join(','))).size > 1
  const colors = materialColors.map(stops => stops.map(vivid))
  const mainColor = ranked ? mix(colors[0][0], '#000000', .14) : colors[0][0]
  const facetId = (face: number, innerFace: boolean) => `${id}-facet-${innerFace ? 'inner' : 'outer'}-${face}`
  const clipped = `${id}-faceted-clip`
  const gleam = `${id}-facet-gleam`
  const cloud = (index: number) => `${id}-facet-cloud-${index}`
  const shadow = `${id}-facet-shadow`
  const light = `${id}-facet-light`
  const bands = `${id}-facet-bands`
  const softRefraction = `${id}-facet-soft-refraction`
  const softShadow = `${id}-facet-soft-shadow`
  const glassLight = `${id}-facet-glass-light`
  const interiorShadow = Boolean(ranked) && noise(seed, 250) > .5
  const sparklePhases = simplifySparkles ? [0, 4, 8] : Array.from({ length: 9 }, (_, phase) => phase)
  const shadowStart = interiorShadow ? between(outline[darkFace], center, .25) : outline[darkFace]
  const shadowEnd = center
  const shadowColor = ranked ? colors[1] : colors[(darkFace + 1) % 3]
  const lightColor = ranked ? colors[2] : colors[(brightFace + 1) % 3]
  const ribbon = (face: number, phase: number, inset = 0) => {
    const edge = outline.map(point => between(point, center, inset))
    const previous = edge[(face + 7) % 8]
    const next = edge[(face + 1) % 8]
    const far = edge[(face + 2) % 8]
    const inward = between(center, edge[face], .25 + noise(seed, phase) * .2)
    const inwardNext = between(center, next, .35 + noise(seed, phase + 1) * .2)
    const inwardPrevious = between(center, previous, .3 + noise(seed, phase + 2) * .25)
    return `M${previous.join(' ')} L${edge[face].join(' ')} L${next.join(' ')} Q${far.join(' ')} ${inwardNext.join(' ')} Q${inward.join(' ')} ${inwardPrevious.join(' ')} Z`
  }
  const highlightStart = between(outline[brightFace], outline[(brightFace + 1) % 8], .18)
  const highlightEnd = between(outline[brightFace], outline[(brightFace + 1) % 8], .68)
  const stripeStart = between(inner[brightFace], center, .3)
  const stripeEnd = between(inner[(brightFace + 1) % 8], center, .35)
  const shadowPath = ribbon(darkFace, 200, interiorShadow ? .25 : 0)
  const backCenter = between(center, outline[(darkFace + 3) % 8], .18)
  const backInner = outline.map((point, index) => between(point, backCenter, .48 + noise(seed, 800 + index) * .08))
  const glassCenter = between(between(outline[brightFace], outline[(brightFace + 1) % 8], .45), center, .38)

  return <svg viewBox="0 0 100 100" aria-hidden="true" data-color-mode={multiColor ? 'multi' : 'single'} className={`crystal-stone crystal-faceted${animated ? ' is-animated' : ''}${animated && rock ? ' is-rocking' : ''}`}>
    <defs>
      <clipPath id={clipped}><polygon points={points(outline)} /></clipPath>
      <linearGradient id={gleam} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
        <stop offset="48%" stopColor="#ffffff" stopOpacity=".7" />
        <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
      </linearGradient>
      <radialGradient id={glassLight} gradientUnits="userSpaceOnUse" cx={glassCenter[0]} cy={glassCenter[1]} r="28">
        <stop offset="0%" stopColor="#ffffff" stopOpacity=".78" />
        <stop offset="35%" stopColor="#f8ffff" stopOpacity=".46" />
        <stop offset="100%" stopColor="#f4fbff" stopOpacity="0" />
      </radialGradient>
      {multiColor && <linearGradient id={bands} gradientUnits="userSpaceOnUse" x1="20" y1="15" x2="80" y2="85">
        {ranked ? <>
          <stop offset="0%" stopColor={mix(colors[1][1], '#000000', .25)} />
          <stop offset={`${ranked[1].ratio * .6}%`} stopColor={colors[1][1]} />
          <stop offset={`${ranked[1].ratio + ranked[0].ratio * .15}%`} stopColor={mainColor} />
          <stop offset={`${ranked[1].ratio + ranked[0].ratio * .85}%`} stopColor={mainColor} />
          <stop offset={`${100 - ranked[2].ratio * .6}%`} stopColor={mix(colors[2][0], '#ffffff', .2)} />
          <stop offset="100%" stopColor={mix(colors[2][0], '#ffffff', .28)} />
        </> : <>
          <stop offset="0%" stopColor={colors[0][0]} />
          <stop offset="22%" stopColor={colors[0][0]} />
          <stop offset="44%" stopColor={colors[1][0]} />
          <stop offset="56%" stopColor={colors[1][0]} />
          <stop offset="78%" stopColor={colors[2][0]} />
          <stop offset="100%" stopColor={colors[2][0]} />
        </>}
      </linearGradient>}
      {colors.map(([color], index) => {
        const tint = ranked && !multiColor ? mix(color, '#000000', .14) : color
        return <radialGradient key={index} id={cloud(index)}>
          <stop offset="0%" stopColor={mix(tint, '#ffffff', .32)} stopOpacity=".95" />
          <stop offset="52%" stopColor={tint} stopOpacity=".75" />
          <stop offset="100%" stopColor={tint} stopOpacity="0" />
        </radialGradient>
      })}
      <filter id={softRefraction} x="-35%" y="-35%" width="170%" height="170%">
        <feGaussianBlur stdDeviation="2" />
      </filter>
      <filter id={softShadow} x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="4.5" />
      </filter>
      <linearGradient id={shadow} gradientUnits="userSpaceOnUse" x1={shadowStart[0]} y1={shadowStart[1]} x2={shadowEnd[0]} y2={shadowEnd[1]}>
        <stop offset="0%" stopColor={mix(shadowColor[1], multiColor ? '#070a1c' : '#000000', .8)} stopOpacity=".99" />
        <stop offset="30%" stopColor={mix(shadowColor[1], multiColor ? '#070a1c' : '#000000', .76)} stopOpacity=".96" />
        <stop offset="75%" stopColor={shadowColor[1]} stopOpacity=".48" />
        <stop offset="100%" stopColor={shadowColor[0]} stopOpacity="0" />
      </linearGradient>
      <linearGradient id={light} gradientUnits="userSpaceOnUse" x1={outline[brightFace][0]} y1={outline[brightFace][1]} x2={center[0]} y2={center[1]}>
        <stop offset="0%" stopColor={mix(lightColor[0], '#ffffff', .75)} stopOpacity=".98" />
        <stop offset="35%" stopColor={mix(lightColor[0], '#ffffff', .55)} stopOpacity=".85" />
        <stop offset="100%" stopColor={lightColor[0]} stopOpacity="0" />
      </linearGradient>
      {outline.flatMap((_, face) => (face % 2 === 0 ? [false, true] : [false]).map(innerFace => {
        const base = colors[face === (brightFace + 2) % 8 ? 0 : 1 + (face + brightFace) % 2]
        const isDark = !innerFace && face === darkFace
        const isBright = !innerFace && (face === brightFace || face === (brightFace + 1) % 8)
        const from = isDark ? mix(base[1], multiColor ? '#272052' : '#000000', .2)
          : isBright ? mix(base[0], '#ffffff', .48)
            : base[0]
        const to = isDark ? mix(base[0], base[1], .45)
          : isBright ? mix(base[0], '#ffffff', .2)
            : mix(colors[(face + 1) % 3][0], base[0], .25)
        return <linearGradient key={`${face}-${innerFace}`} id={facetId(face, innerFace)} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={from} />
          <stop offset="100%" stopColor={to} />
        </linearGradient>
      }))}
    </defs>
    <g clipPath={`url(#${clipped})`}>
      <polygon points={points(outline)} fill={multiColor ? mainColor : colors[1][0]} />
      {multiColor ? <>
        <g className="faceted-color-layer faceted-color-layer-first">
          <rect x="-15" y="-15" width="130" height="130" fill={`url(#${bands})`} />
        </g>
        <g className="faceted-color-layer faceted-color-layer-second" filter={`url(#${softRefraction})`}>
          <path d={ribbon((brightFace + 2) % 8, 220)} fill={mainColor} opacity=".4" />
          {ranked && <path d={ribbon((brightFace + 6) % 8, 240)} fill={colors[1][1]} opacity=".45" />}
          <path d={ribbon((brightFace + 5) % 8, 230)} fill={colors[2][0]} opacity=".38" />
        </g>
      </> : <>
        <g className="faceted-color-layer faceted-color-layer-first">
          <ellipse cx="26" cy="29" rx="35" ry="32" fill={`url(#${cloud(0)})`} />
          <ellipse cx="65" cy="34" rx="46" ry="43" fill={`url(#${cloud(1)})`} />
        </g>
        <g className="faceted-color-layer faceted-color-layer-second">
          <ellipse cx="43" cy="71" rx="47" ry="40" fill={`url(#${cloud(2)})`} />
          <ellipse cx="63" cy="57" rx="34" ry="33" fill={`url(#${cloud(1)})`} opacity=".6" />
        </g>
      </>}
      <g className="faceted-back-faces">
        {outline.map((point, face) => {
          const next = (face + 1) % 8
          return <polygon key={face} points={points([point, outline[next], backInner[next], backInner[face]])}
            fill={face % 3 === 0 ? '#ffffff' : colors[(face + 1) % 3][0]}
            fillOpacity={face % 3 === 0 ? '.11' : '.07'} />
        })}
        {backInner.filter((_, face) => face % 2 === 0).map((point, index) => <polygon key={index}
          points={points([point, backInner[index * 2 + 1], backCenter])}
          fill={index % 2 ? colors[1][1] : '#ffffff'} fillOpacity={index % 2 ? '.1' : '.12'} />)}
      </g>
      <polygon points={points(inner)} fill={ranked ? mainColor : colors[1][0]} fillOpacity=".12" />
      {outline.map((point, face) => {
        const next = (face + 1) % 8
        return <g key={face}>
          <polygon points={points([point, outline[next], inner[next], inner[face]])} fill={`url(#${facetId(face, false)})`}
            fillOpacity={ranked ? '.14' : face === brightFace || face === (brightFace + 1) % 8 ? '.42' : '.23'} />
          {face % 2 === 0 && <polygon points={points([inner[face], inner[next], inner[(face + 2) % 8], center])}
            fill={`url(#${facetId(face, true)})`} fillOpacity=".1" />}
        </g>
      })}
      <g className="faceted-face-reflections" filter={`url(#${softRefraction})`}>
        {outline.map((point, face) => {
          const next = (face + 1) % 8
          const dim = .04 + noise(seed, 700 + face * 2) * .08
          const bright = .3 + noise(seed, 701 + face * 2) * .25
          const facingLight = (face - brightFace + 8) % 8 < 4
          const reflectionStyle: CSSProperties & { '--facet-start': number; '--facet-end': number } = {
            '--facet-start': facingLight ? dim : bright, '--facet-end': facingLight ? bright : dim,
          }
          return <polygon key={face} className="faceted-face-reflection" points={points([point, outline[next], inner[next], inner[face]])}
            fill={`url(#${gleam})`} opacity=".1" style={reflectionStyle} />
        })}
      </g>
      <g filter={`url(#${softShadow})`}>
        <path className="faceted-shadow-refraction" d={shadowPath} fill={`url(#${shadow})`} />
      </g>
      <g filter={`url(#${softRefraction})`}>
        <path className="faceted-light-refraction" d={ribbon(brightFace, 210)} fill={`url(#${light})`} />
      </g>
      {liquidSnapshot && <image href={liquidSnapshot} width="100" height="100" preserveAspectRatio="none" opacity=".08"
        onError={() => console.error('결정의 재료 색결 이미지를 불러오지 못했습니다.')} />}
      <polygon className="faceted-glass-light" points={points([
        between(outline[brightFace], outline[(brightFace + 1) % 8], .08),
        between(outline[brightFace], outline[(brightFace + 1) % 8], .88),
        between(inner[(brightFace + 1) % 8], center, .45),
        between(inner[brightFace], center, .48),
      ])} fill={`url(#${glassLight})`} />
      <path d={`M${stripeStart.join(' ')} L${inner[brightFace].join(' ')} L${inner[(brightFace + 1) % 8].join(' ')} L${stripeEnd.join(' ')} Z`}
        fill={`url(#${gleam})`} opacity=".55" />
      <path d={`M${between(outline[brightFace], outline[(brightFace + 1) % 8], .18).join(' ')} L${between(outline[brightFace], outline[(brightFace + 1) % 8], .45).join(' ')} L${between(inner[(brightFace + 1) % 8], center, .45).join(' ')} L${between(inner[brightFace], center, .15).join(' ')} Z`}
        fill={`url(#${gleam})`} opacity=".32" />
      <path className="faceted-gloss" d={`M${highlightStart.join(' ')} Q${inner[brightFace].join(' ')} ${stripeStart.join(' ')} Q${between(center, inner[(brightFace + 1) % 8], .55).join(' ')} ${stripeEnd.join(' ')} Q${inner[(brightFace + 1) % 8].join(' ')} ${highlightEnd.join(' ')} Z`}
        fill={`url(#${gleam})`} filter={`url(#${softRefraction})`} opacity=".3" />
      <path d={`M${inner[(darkFace + 4) % 8].join(' ')} L${center.join(' ')} L${inner[(darkFace + 5) % 8].join(' ')}`}
        fill="none" stroke={mix(colors[(darkFace + 1) % 3][0], '#ffffff', .38)} strokeWidth=".35" strokeOpacity=".35" />
      <g className="faceted-facet-lines">
        {[0, 3, 5].map((offset, index) => {
          const face = (brightFace + offset) % 8
          const outer = between(outline[face], outline[(face + 1) % 8], .25 + noise(seed, 260 + index) * .5)
          const start = between(outer, inner[face], .1)
          const end = between(outer, inner[face], .7)
          return <path key={face} d={`M${start.join(' ')} L${end.join(' ')}`} fill="none"
            stroke={`url(#${gleam})`} strokeWidth={.2 + noise(seed, 270 + index) * .35} strokeOpacity=".7" strokeLinecap="round" />
        })}
      </g>
      {sparklePhases.map(phase => <g key={phase} className={`faceted-sparkles faceted-sparkles-${phase}`}>
        {Array.from({ length: 12 }, (_, index) => {
          const particle = index * 9 + phase
          const cell = (particle * 37) % 108
          const column = cell % 12
          const row = Math.floor(cell / 12)
          const x = 10 + (column + .5 + (noise(seed, particle * 4) - .5) * .8) * 80 / 12
          const y = 10 + (row + .5 + (noise(seed, particle * 4 + 1) - .5) * .8) * 80 / 9
          const radius = .14 + noise(seed, particle * 4 + 2) ** 1.5 * .3
          const opacity = .65 + noise(seed, particle * 4 + 3) * .35
          return <circle key={particle} cx={x.toFixed(2)} cy={y.toFixed(2)} r={radius.toFixed(2)}
            className="faceted-speck" fill="#fff" opacity={opacity.toFixed(2)} style={sparkleStyle(seed, particle)} />
        })}
        {(() => {
          const x = 25 + noise(seed, 500 + phase * 3) * 50
          const y = 25 + noise(seed, 501 + phase * 3) * 50
          const size = .5 + noise(seed, 502 + phase * 3) * .25
          return <path className="faceted-speck" d={`M${x} ${y - size} Q${x + size * .12} ${y - size * .12} ${x + size * .65} ${y} Q${x + size * .12} ${y + size * .12} ${x} ${y + size} Q${x - size * .12} ${y + size * .12} ${x - size * .65} ${y} Q${x - size * .12} ${y - size * .12} ${x} ${y - size}Z`}
            fill="#fff" opacity=".9" style={sparkleStyle(seed, 108 + phase)} />
        })()}
      </g>)}
    </g>
    <polygon points={points(outline)} fill="none" stroke="#181328" strokeOpacity=".55" strokeWidth=".45" strokeLinejoin="round" />
  </svg>
}
