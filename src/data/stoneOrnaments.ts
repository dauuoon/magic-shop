// Visual centers account for the transparent padding in the PNGs.
export const STONE_ORNAMENTS = {
  butterfly: { name: '은빛 나비', image: 'assets/particle/ornament_butterfly.png', focus: { x: .5, y: .46 } },
  feather: { name: '은빛 깃털', image: 'assets/particle/ornament_feather.png', focus: { x: .6, y: .52 } },
  shell: { name: '자개 조개', image: 'assets/particle/ornament_shell.png', focus: { x: .58, y: .65 } },
  vine: { name: '은빛 덩굴', image: 'assets/particle/ornament_vine.png', focus: { x: .6, y: .53 } },
} as const

export type StoneOrnament = keyof typeof STONE_ORNAMENTS
export const isStoneOrnament = (value: unknown): value is StoneOrnament =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(STONE_ORNAMENTS, value)
