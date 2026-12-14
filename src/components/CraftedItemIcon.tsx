import { useId } from 'react'
import { CRAFTING_MATERIALS } from '../data/items'
import { MATERIAL_COLOR_STOPS } from '../data/materialColors'

type Props = {
  materialIds: [string, string, string]
  modifierMaterialId: string
  liquidSnapshot?: string
  className?: string
}

export default function CraftedItemIcon({ materialIds, modifierMaterialId, liquidSnapshot, className = '' }: Props) {
  const gradientPrefix = useId().replace(/:/g, '')
  const modifierMaterial = CRAFTING_MATERIALS.find((material) => material.id === modifierMaterialId)
  const otherMaterials = materialIds
    .filter((id) => id !== modifierMaterialId)
    .sort((left, right) => (
      (CRAFTING_MATERIALS.find((material) => material.id === left)?.name ?? '')
        .localeCompare(CRAFTING_MATERIALS.find((material) => material.id === right)?.name ?? '', 'ko')
    ))
  const placedMaterials = [modifierMaterialId, ...otherMaterials]

  if (liquidSnapshot) {
    return (
      <div role="img" aria-label="저은 무늬가 담긴 마법석" className={`relative scale-90 ${className}`}>
        <img
          src={liquidSnapshot}
          alt=""
          aria-hidden
          draggable={false}
          className="absolute left-[7.5%] top-[9.5%] h-[77%] w-[85%] rounded-[50%] object-fill"
        />
        <img
          src={`${import.meta.env.BASE_URL}assets/particle/stone_frame.png`}
          alt=""
          aria-hidden
          draggable={false}
          className="absolute inset-0 h-full w-full"
        />
      </div>
    )
  }

  return (
    <svg
      viewBox="0 0 100 100"
      role="img"
      aria-label={`재료 원 세 개가 겹친 아이콘, 위쪽: ${modifierMaterial?.name ?? '재료'}`}
      className={className}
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
  )
}
