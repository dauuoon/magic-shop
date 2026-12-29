import type { StoneFrame } from './itemCrafting'
import { getCrystalShape } from './crystal'

// Visual centers account for the transparent padding in the PNGs.
export const STONE_ORNAMENTS = {
  butterfly: { name: '은빛 나비', image: 'assets/particle/ornament_butterfly.png', focus: { x: .5, y: .46 } },
  feather: { name: '은빛 깃털', image: 'assets/particle/ornament_feather.png', focus: { x: .6, y: .52 } },
  shell: { name: '자개 조개', image: 'assets/particle/ornament_shell.png', focus: { x: .58, y: .65 } },
  vine: { name: '은빛 덩굴', image: 'assets/particle/ornament_vine.png', focus: { x: .6, y: .53 } },
} as const

export type StoneOrnament = keyof typeof STONE_ORNAMENTS
export const STONE_LIGHT_EFFECTS: Record<StoneOrnament, { name: string; color: string }> = {
  butterfly: { name: '링', color: '#bd8bff' },
  feather: { name: '빔', color: '#b28bff' },
  shell: { name: '샤인', color: '#8de8d1' },
  vine: { name: '스타', color: '#d38fff' },
}
export const getOrnamentName = (kind: StoneOrnament, light: boolean) =>
  light ? `${STONE_LIGHT_EFFECTS[kind].name} 빛 효과` : `${STONE_ORNAMENTS[kind].name} 장식`
export const isStoneOrnament = (value: unknown): value is StoneOrnament =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(STONE_ORNAMENTS, value)

export const ORNAMENT_POSITIONS = ['top', 'right', 'bottom', 'left'] as const
export type OrnamentPosition = typeof ORNAMENT_POSITIONS[number]
export const ORNAMENT_POSITION_NAMES: Record<OrnamentPosition, string> = {
  top: '위쪽', right: '오른쪽', bottom: '아래쪽', left: '왼쪽',
}
export const ORNAMENT_SIZE = .66
export const isOrnamentPosition = (value: unknown): value is OrnamentPosition =>
  typeof value === 'string' && ORNAMENT_POSITIONS.some(position => position === value)

type Placement = { x: number; y: number; angle: number; flipX?: boolean }
const LEGACY_PLACEMENTS: Record<StoneFrame, Record<StoneOrnament, Placement>> = {
  classic: {
    butterfly: { x: .5, y: .08, angle: 0 }, feather: { x: .86, y: .44, angle: 18 },
    shell: { x: .78, y: .75, angle: -12 }, vine: { x: .85, y: .57, angle: 12 },
  },
  rounded: {
    butterfly: { x: .5, y: .1, angle: 0 }, feather: { x: .88, y: .43, angle: 5 },
    shell: { x: .8, y: .76, angle: -5 }, vine: { x: .88, y: .57, angle: 0 },
  },
  circle: {
    butterfly: { x: .5, y: .09, angle: -8 }, feather: { x: .8, y: .43, angle: -20 },
    shell: { x: .68, y: .68, angle: -25 }, vine: { x: .78, y: .58, angle: -18 },
  },
}
const FRAME_EDGES: Record<StoneFrame, { inset: number; angle: number }> = {
  classic: { inset: .065, angle: 0 }, rounded: { inset: .08, angle: 0 }, circle: { inset: .075, angle: -8 },
}
const TOP_ANGLES: Record<StoneOrnament, number> = { butterfly: 0, feather: -72, shell: -135, vine: -78 }

export function getOrnamentAnchor(frame: StoneFrame, position: OrnamentPosition, crystalSeed?: number): Placement {
  if (crystalSeed !== undefined) {
    const outline = getCrystalShape(crystalSeed).outline
    const index = { top: 0, right: 2, bottom: 4, left: 6 }[position]
    return { x: outline[index][0] / 100, y: outline[index][1] / 100, angle: index * 45 }
  }
  const { inset, angle } = FRAME_EDGES[frame]
  switch (position) {
    case 'top': return { x: .5, y: inset, angle }
    case 'right': return { x: 1 - inset, y: .5, angle: angle + 90 }
    case 'bottom': return { x: .5, y: 1 - inset, angle: angle + 180 }
    case 'left': return { x: inset, y: .5, angle: angle + 270 }
  }
}

export function getOrnamentPlacement(kind: StoneOrnament, frame: StoneFrame, position?: OrnamentPosition, crystalSeed?: number): Placement {
  if (!position) return LEGACY_PLACEMENTS[frame][kind]
  const anchor = getOrnamentAnchor(frame, position, crystalSeed)
  const flipX = position === 'left'
  const angle = flipX
    ? -(getOrnamentAnchor(frame, 'right', crystalSeed).angle + TOP_ANGLES[kind])
    : anchor.angle + TOP_ANGLES[kind]
  const radians = angle * Math.PI / 180
  const focus = STONE_ORNAMENTS[kind].focus
  const dx = (focus.x - .5) * ORNAMENT_SIZE * (flipX ? -1 : 1)
  const dy = (focus.y - .5) * ORNAMENT_SIZE
  return {
    x: anchor.x - dx * Math.cos(radians) + dy * Math.sin(radians),
    y: anchor.y - dx * Math.sin(radians) - dy * Math.cos(radians),
    angle,
    ...(flipX ? { flipX } : {}),
  }
}

export function findOrnamentPosition(x: number, y: number, frame: StoneFrame, crystalSeed?: number): OrnamentPosition | null {
  let closest: OrnamentPosition | null = null
  let distance = .24
  for (const position of ORNAMENT_POSITIONS) {
    const anchor = getOrnamentAnchor(frame, position, crystalSeed)
    const next = Math.hypot(x - anchor.x, y - anchor.y)
    if (next <= distance) { closest = position; distance = next }
  }
  return closest
}

export function getOrnamentFocus(kind: StoneOrnament, frame: StoneFrame, position?: OrnamentPosition, crystalSeed?: number): { x: number; y: number } {
  const placement = getOrnamentPlacement(kind, frame, position, crystalSeed)
  const radians = placement.angle * Math.PI / 180
  const focus = STONE_ORNAMENTS[kind].focus
  const dx = (focus.x - .5) * ORNAMENT_SIZE * (placement.flipX ? -1 : 1)
  const dy = (focus.y - .5) * ORNAMENT_SIZE
  return { x: placement.x + dx * Math.cos(radians) - dy * Math.sin(radians),
    y: placement.y + dx * Math.sin(radians) + dy * Math.cos(radians) }
}
