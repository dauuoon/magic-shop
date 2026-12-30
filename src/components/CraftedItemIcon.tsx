import { useId, useState } from 'react'
import type { CSSProperties } from 'react'
import { CRAFTING_MATERIALS } from '../data/items'
import { MATERIAL_COLOR_STOPS } from '../data/materialColors'
import { STONE_FRAMES } from '../data/itemCrafting'
import type { CraftRatios, StoneFrame } from '../data/itemCrafting'
import { formatRuneEffects, getSecondPriorityMaterialId } from '../lib/runeBoard'
import type { RuneBoard } from '../lib/runeBoard'
import StoneEngraving from './StoneEngraving'
import { getOrnamentName, getOrnamentPlacement, ORNAMENT_SIZE, STONE_ORNAMENTS } from '../data/stoneOrnaments'
import type { OrnamentPosition } from '../data/stoneOrnaments'
import { GLOW_POWDERS, STONE_SURFACE_POLYGONS } from '../data/glowPowder'
import { LEGACY_GLOW_POINTS } from '../data/glowPowder'
import type { GlowPoint, GlowType } from '../data/glowPowder'
import StoneGlitter from './StoneGlitter'
import CrystalStone from './CrystalStone'
import FacetedCrystalStone from './FacetedCrystalStone'
import StoneLightEffect from './StoneLightEffect'
import { getCrystalShape, isFacetedCrystalSeed } from '../data/crystal'
import './CraftedItemIcon.css'

type Props = {
  materialIds: [string, string, string]
  modifierMaterialId: string
  craftRatios?: CraftRatios
  liquidSnapshot?: string
  crystalSeed?: number
  frame?: StoneFrame
  runeBoard?: RuneBoard
  ornamentPosition?: OrnamentPosition
  className?: string
  animateReveal?: boolean
  glowType?: GlowType | null
  glowPoints?: readonly GlowPoint[]
  animateGlow?: boolean
  showPaintGuide?: boolean
  disableCrystalRock?: boolean
  showLightEffect?: boolean
  simplifyFacets?: boolean
}

export default function CraftedItemIcon({ materialIds, modifierMaterialId, craftRatios, liquidSnapshot, crystalSeed, frame = 'classic', runeBoard, ornamentPosition, className = '', animateReveal = false, glowType = null, glowPoints, animateGlow = false, showPaintGuide = false, disableCrystalRock = false, showLightEffect = true, simplifyFacets = false }: Props) {
  const gradientPrefix = useId().replace(/:/g, '')
  const [loadedFrame, setLoadedFrame] = useState<string | null>(null)
  const modifierMaterial = CRAFTING_MATERIALS.find((material) => material.id === modifierMaterialId)
  const otherMaterials = materialIds
    .filter((id) => id !== modifierMaterialId)
    .sort((left, right) => (
      (CRAFTING_MATERIALS.find((material) => material.id === left)?.name ?? '')
        .localeCompare(CRAFTING_MATERIALS.find((material) => material.id === right)?.name ?? '', 'ko')
    ))
  const placedMaterials = [modifierMaterialId, ...otherMaterials]
  const frameSrc = `${import.meta.env.BASE_URL}${STONE_FRAMES[frame].image}`
  const fallbackColors = placedMaterials.map(id => MATERIAL_COLOR_STOPS[id]?.[0] ?? '#a995c7')
  const secondId = craftRatios ? getSecondPriorityMaterialId(materialIds, craftRatios, modifierMaterialId) : undefined
  const effectMaterials = [modifierMaterialId, secondId ?? otherMaterials[0], ...materialIds.filter(id => id !== modifierMaterialId && id !== (secondId ?? otherMaterials[0]))]
  const effectColors: [string, string, string] = [
    MATERIAL_COLOR_STOPS[effectMaterials[0]]?.[0] ?? '#a995c7',
    MATERIAL_COLOR_STOPS[effectMaterials[1]]?.[0] ?? '#a995c7',
    MATERIAL_COLOR_STOPS[effectMaterials[2]]?.[0] ?? '#a995c7',
  ]
  const stoneStyle: CSSProperties & { '--stone-accent': string } = { '--stone-accent': MATERIAL_COLOR_STOPS[modifierMaterialId]?.[0] ?? '#a995c7' }
  const description = crystalSeed !== undefined ? '재료의 색을 담은 결정 마법석'
    : liquidSnapshot ? '저은 무늬가 담긴 마법석' : `재료 원 세 개가 겹친 아이콘, 위쪽: ${modifierMaterial?.name ?? '재료'}`
  const ornament = runeBoard?.ornament
  const placement = ornament ? getOrnamentPlacement(ornament, frame, ornamentPosition, crystalSeed) : undefined
  const crystalOutline = crystalSeed === undefined ? undefined : getCrystalShape(crystalSeed).outline.map(([x, y]) => `${x}% ${y}%`).join(', ')
  const crystalRock = crystalSeed !== undefined && isFacetedCrystalSeed(crystalSeed)
    && (animateReveal || animateGlow) && !showPaintGuide && !disableCrystalRock
  const effectDescription = crystalSeed === undefined && runeBoard?.effects.length ? `${description}, 세공 효과: ${formatRuneEffects(runeBoard)}` : description

  return (
    <div role="img" aria-label={`${effectDescription}${glowType ? `, ${GLOW_POWDERS[glowType].name} 광채` : ''}${ornament && (runeBoard?.ornamentStyle !== 'light' || showLightEffect) ? `, ${getOrnamentName(ornament, runeBoard?.ornamentStyle === 'light')}` : ''}`} className={`relative crafted-item-icon stone-frame-${frame} ${crystalOutline ? 'is-crystal' : ''} ${liquidSnapshot ? 'scale-90' : ''} ${className}`} style={{ ...stoneStyle, ...(crystalOutline ? { '--crystal-outline': `polygon(${crystalOutline})` } as CSSProperties : {}) }}>
      {showLightEffect && ornament && runeBoard?.ornamentStyle === 'light' && <StoneLightEffect kind={ornament} position={ornamentPosition} crystalSeed={crystalSeed} colors={effectColors} layer="back" className={`stone-light-aura${animateGlow || animateReveal ? ' is-animated' : ''}`} />}
      {crystalSeed !== undefined ? isFacetedCrystalSeed(crystalSeed)
        ? <FacetedCrystalStone seed={crystalSeed} materialIds={materialIds} modifierMaterialId={modifierMaterialId} craftRatios={craftRatios} liquidSnapshot={liquidSnapshot} id={gradientPrefix} animated={animateReveal || animateGlow} rock={crystalRock} simplifySparkles={simplifyFacets} />
        : <CrystalStone seed={crystalSeed} materialIds={materialIds} liquidSnapshot={liquidSnapshot}
          id={gradientPrefix} animated={animateReveal || animateGlow} /> : liquidSnapshot ? (
        <>
          <span aria-hidden className="stone-color stone-base" />
          <img
            src={liquidSnapshot}
            alt=""
            aria-hidden
            draggable={false}
            className="stone-color stone-liquid object-fill"
            onError={() => console.error('마법석 색결 이미지를 불러오지 못했습니다.')}
          />
        </>
      ) : (
        <svg
          viewBox="0 0 100 100"
          aria-hidden
          className="stone-color"
          style={{ background: `conic-gradient(${fallbackColors.join(', ')}, ${fallbackColors[0]})` }}
        >
          <defs>
            {placedMaterials.map((id) => {
              const [top, bottom] = MATERIAL_COLOR_STOPS[id] ?? ['#c2c7d1', '#626775']
              return (
                <linearGradient key={id} id={`${gradientPrefix}-${id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={top} />
                  <stop offset="100%" stopColor={bottom} />
                </linearGradient>
              )
            })}
          </defs>
          <circle cx="50" cy="35" r="28" fill={`url(#${gradientPrefix}-${modifierMaterialId})`} fillOpacity="0.88" stroke="#fff1d2" strokeOpacity="0.85" strokeWidth="2" />
          <circle cx="35" cy="62" r="28" fill={`url(#${gradientPrefix}-${otherMaterials[0]})`} fillOpacity="0.78" stroke="#fff1d2" strokeOpacity="0.72" strokeWidth="2" />
          <circle cx="65" cy="62" r="28" fill={`url(#${gradientPrefix}-${otherMaterials[1]})`} fillOpacity="0.78" stroke="#fff1d2" strokeOpacity="0.72" strokeWidth="2" />
        </svg>
      )}
      {crystalSeed === undefined && frame !== 'classic' && <span aria-hidden className="stone-inner-shadow" />}
      {crystalSeed === undefined && <span aria-hidden className={`stone-surface-gloss ${liquidSnapshot ? 'stone-surface-gloss-animated' : ''}`} />}
      {crystalSeed === undefined && <img
        src={frameSrc}
        alt=""
        aria-hidden
        draggable={false}
        className="stone-frame-image absolute inset-0 h-full w-full"
        onLoad={() => setLoadedFrame(frameSrc)}
        onError={() => console.error('마법석 프레임 이미지를 불러오지 못했습니다.', frameSrc)}
      />}
      {crystalSeed === undefined && animateReveal && loadedFrame === frameSrc && (
        <>
          <div
            aria-hidden
            className="stone-frame-reflection"
            style={{ maskImage: `url("${frameSrc}")`, WebkitMaskImage: `url("${frameSrc}")` }}
          >
            <span className="stone-frame-sweep" />
          </div>
          <div aria-hidden className="stone-frame-sparkles">
            <span className="stone-frame-sparkle stone-frame-sparkle-first" />
            <span className="stone-frame-sparkle stone-frame-sparkle-second" />
          </div>
        </>
      )}
      {crystalSeed === undefined && runeBoard && <StoneEngraving effects={runeBoard.effects} />}
      <span className={`stone-basic-sheen${crystalRock ? ' is-rocking' : ''}`} aria-hidden="true" />
      {glowType && <StoneGlitter type={glowType} points={glowPoints ?? LEGACY_GLOW_POINTS} animated={animateGlow} rock={crystalRock} />}
      {showLightEffect && ornament && runeBoard?.ornamentStyle === 'light' && <StoneLightEffect kind={ornament} position={ornamentPosition} crystalSeed={crystalSeed} colors={effectColors} layer="front" className={`stone-light-aura stone-light-front${animateGlow || animateReveal ? ' is-animated' : ''}`} />}
      {showPaintGuide && <svg viewBox="0 0 1000 1000" className="stone-paint-guide" aria-hidden="true">
        {crystalSeed !== undefined
          ? <polygon points={getCrystalShape(crystalSeed).outline.map(([x, y]) => `${x * 10},${y * 10}`).join(' ')} />
          : frame === 'rounded'
          ? <rect x="75" y="75" width="850" height="850" rx="230" />
          : <polygon points={STONE_SURFACE_POLYGONS[frame].map(point => point.join(',')).join(' ')} />}
      </svg>}
      {ornament && placement && runeBoard?.ornamentStyle !== 'light' && <img className={`stone-ornament stone-ornament-${ornament}`}
        style={{ left: `${placement.x * 100}%`, top: `${placement.y * 100}%`, width: `${ORNAMENT_SIZE * 100}%`, height: `${ORNAMENT_SIZE * 100}%`, '--ornament-angle': `${placement.angle}deg`, '--ornament-flip-x': placement.flipX ? -1 : 1 } as CSSProperties}
        src={`${import.meta.env.BASE_URL}${STONE_ORNAMENTS[ornament].image}`} alt="" aria-hidden draggable={false}
        onError={() => console.error('마법석 장식을 불러오지 못했습니다.', ornament)} />}
    </div>
  )
}
