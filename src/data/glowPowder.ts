export type GlowType = 'starlight' | 'silver' | 'gold' | 'ripple' | 'ember'
export type GlowPoint = [number, number]
export type GlowPaint = { type: GlowType; points: GlowPoint[] }
export const MAX_GLOW_POINTS = 100
export const GLOW_POWDER_PERCENT_PER_POINT = 2
export const LEGACY_GLOW_POINTS: GlowPoint[] = [[250, 600], [320, 540], [390, 490], [460, 450], [530, 420], [600, 400], [670, 390], [740, 410]]

export function getGlowPowderPointLimit(capacity: number): number {
  return Math.floor(Math.min(Math.max(0, capacity), MAX_GLOW_POINTS) / GLOW_POWDER_PERCENT_PER_POINT)
}

export const STONE_SURFACE_POLYGONS = {
  classic: [[310, 50], [690, 50], [730, 60], [770, 90], [970, 440], [980, 500],
    [970, 560], [770, 910], [730, 940], [690, 950], [310, 950], [270, 940],
    [230, 910], [30, 560], [20, 500], [30, 440], [230, 90], [270, 60]],
  circle: [[470, 90], [500, 80], [530, 90], [910, 470], [920, 500], [910, 530],
    [530, 910], [500, 920], [470, 910], [90, 530], [80, 500], [90, 470]],
} as const

export const GLOW_POWDERS: Record<GlowType, { name: string; color: string }> = {
  starlight: { name: '오로라', color: '#ded1ff' },
  silver: { name: '실버', color: '#e5e9f2' },
  gold: { name: '골드', color: '#ffd36e' },
  ripple: { name: '사파이어', color: '#9cdbff' },
  ember: { name: '루비', color: '#ff8989' },
}

export const isGlowType = (value: unknown): value is GlowType =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(GLOW_POWDERS, value)

export function parseGlowPaint(value: unknown): GlowPaint | null {
  if (!value || typeof value !== 'object' || !('type' in value) || !isGlowType(value.type)
    || !('points' in value) || !Array.isArray(value.points) || value.points.length < 1 || value.points.length > MAX_GLOW_POINTS
    || !value.points.every((point: unknown) => Array.isArray(point) && point.length === 2
      && point.every(coordinate => Number.isInteger(coordinate) && coordinate >= 0 && coordinate <= 1000))) return null
  return { type: value.type, points: value.points.map(([x, y]: GlowPoint) => [x, y]) }
}

export function isStoneSurface(x: number, y: number, frame: 'classic' | 'rounded' | 'circle'): boolean {
  if (frame === 'rounded') {
    const dx = Math.max(.305 - x, 0, x - .695)
    const dy = Math.max(.305 - y, 0, y - .695)
    return dx * dx + dy * dy <= .23 ** 2
  }
  const polygon = STONE_SURFACE_POLYGONS[frame]
  const px = x * 1000
  const py = y * 1000
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i]
    const [xj, yj] = polygon[j]
    const cross = (px - xi) * (yj - yi) - (py - yi) * (xj - xi)
    if (Math.abs(cross) < 1e-7 && px >= Math.min(xi, xj) && px <= Math.max(xi, xj)
      && py >= Math.min(yi, yj) && py <= Math.max(yi, yj)) return true
    if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
