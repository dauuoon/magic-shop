export type RunePoint = [number, number]
export type RuneEffect = 'glow' | 'ward' | 'stable'
export type RunePlacement = { materialId: string; anchor: RunePoint; turns: number }
export type RunePath = { start: RunePoint; end: RunePoint }
export type RuneMark = { position: RunePoint; effect: RuneEffect }
export type RuneBoard = { size: number; placements: RunePlacement[]; effects: RuneEffect[]; paths: RunePath[]; version?: 2 | 3; leaderId?: string; mark?: RuneMark }
export const RUNE_EFFECT_NAMES: Record<RuneEffect, string> = { glow: '광채', ward: '보호', stable: '안정' }
export function formatRuneEffects(board: RuneBoard): string {
  return [...board.effects.map(effect => RUNE_EFFECT_NAMES[effect]), ...(board.paths.length ? ['공명'] : [])].join(' · ') || '발현된 효과 없음'
}

export const RUNE_SHAPES: Record<string, RunePoint[]> = {
  flower: [[0, 0]],
  wind: [[0, 0], [0, -1], [1, 0]],
  star: [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]],
  moon: [[0, 0], [1, 0]],
}

export const RUNE_LEVELS = {
  free: { size: 4, seal: [1, 1] as RunePoint, rocks: [] as RunePoint[] },
  rock: { size: 4, seal: [2, 1] as RunePoint, rocks: [[0, 0], [3, 0], [3, 3]] as RunePoint[] },
  moon: { size: 5, seal: [2, 2] as RunePoint, rocks: [[0, 1], [0, 2], [0, 4], [1, 0], [1, 1], [1, 3], [2, 4], [3, 0], [3, 1], [4, 2]] as RunePoint[] },
} as const
export type RuneLevel = keyof typeof RUNE_LEVELS

const same = (a: RunePoint, b: RunePoint) => a[0] === b[0] && a[1] === b[1]
const LARGE_SHAPE: RunePoint[] = [[0, 0], [0, 1], [1, 1]]
export function runeCells(placement: RunePlacement, leaderId?: string): RunePoint[] {
  const shape = leaderId ? placement.materialId === leaderId ? LARGE_SHAPE : [[0, 0]] : RUNE_SHAPES[placement.materialId] ?? [[0, 0]]
  return shape.map(([x, y]) => {
    for (let i = 0; i < placement.turns; i += 1) [x, y] = [-y, x]
    return [x + placement.anchor[0], y + placement.anchor[1]]
  })
}

export function validateRuneMold(cells: RunePoint[]): boolean {
  if (cells.length !== 5 || cells.some(([x, y]) => !Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= 3 || y >= 3)
    || new Set(cells.map(point => point.join(','))).size !== 5) return false
  return cells.some(anchor => [0, 1, 2, 3].some(turns =>
    runeCells({ materialId: 'leader', anchor, turns }, 'leader').every(point => cells.some(cell => same(cell, point)))))
}

const defineMold = (cells: RunePoint[]): RunePoint[] => {
  if (!validateRuneMold(cells)) throw new Error('채울 수 없는 마법석 세공 틀입니다.')
  return cells
}
const DEFAULT_MOLD = defineMold([[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]])
const COMBINATION_MOLDS: Record<string, RunePoint[]> = {
  'ether|magic|wind': defineMold([[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]]),
}
export const runeCombinationKey = (ids: readonly string[]) => [...ids].sort().join('|')
export const getRuneMold = (ids: readonly string[]) => COMBINATION_MOLDS[runeCombinationKey(ids)] ?? DEFAULT_MOLD

export function canPlaceSocketRune(placement: RunePlacement, placements: RunePlacement[], materialIds: readonly string[], leaderId: string): boolean {
  const mold = getRuneMold(materialIds)
  const occupied = placements.filter(piece => piece.materialId !== placement.materialId).flatMap(piece => runeCells(piece, leaderId))
  return runeCells(placement, leaderId).every(point =>
    mold.some(cell => same(cell, point)) && !occupied.some(cell => same(cell, point)))
}

export function canPlaceOpenRune(placement: RunePlacement, placements: RunePlacement[], leaderId: string): boolean {
  const occupied = placements.filter(piece => piece.materialId !== placement.materialId).flatMap(piece => runeCells(piece, leaderId))
  return runeCells(placement, leaderId).every(([x, y]) =>
    x >= 0 && x < 3 && y >= 0 && y < 3 && !occupied.some(point => same(point, [x, y])))
}

export function createRuneMark(random = Math.random): RuneMark {
  const effects: RuneEffect[] = ['ward', 'glow', 'stable']
  const index = Math.floor(random() * 9)
  return { position: [index % 3, Math.floor(index / 3)], effect: effects[Math.floor(random() * effects.length)] }
}

export function evaluateMarkedBoard(placements: RunePlacement[], leaderId: string, mark: RuneMark): RuneBoard {
  const covered = placements.some(piece => runeCells(piece, leaderId).some(point => same(point, mark.position)))
  return { version: 3, size: 3, leaderId, mark, placements, effects: covered ? [mark.effect] : [], paths: [] }
}

export function canPlaceRune(placement: RunePlacement, placements: RunePlacement[], level: RuneLevel): boolean {
  const { size, rocks } = RUNE_LEVELS[level]
  const occupied = placements.filter(piece => piece.materialId !== placement.materialId).flatMap(piece => runeCells(piece))
  return runeCells(placement).every(([x, y]) =>
    x >= 0 && y >= 0 && x < size && y < size
    && !rocks.some(point => same(point, [x, y]))
    && !occupied.some(point => same(point, [x, y])))
}

function boardEffects(placements: RunePlacement[], seal: RunePoint, leaderId?: string) {
  const cells = (piece: RunePlacement) => runeCells(piece, leaderId)
  const flower = placements.find(piece => piece.materialId === 'flower')
  const wind = placements.find(piece => piece.materialId === 'wind')
  const star = placements.find(piece => piece.materialId === 'star')
  const effects: RuneEffect[] = []
  if (star && same(star.anchor, seal)) effects.push('glow')
  if (flower && star && cells(star).some(([x, y]) => Math.abs(x - flower.anchor[0]) + Math.abs(y - flower.anchor[1]) === 1)) effects.push('ward')
  if (flower && wind) {
    const square = [...cells(wind), ...cells(flower)]
    if (square.length === 4 && [0, 1].every(axis => Math.max(...square.map(point => point[axis])) - Math.min(...square.map(point => point[axis])) === 1)) effects.push('stable')
  }
  const paths: RunePath[] = []
  if (flower && wind && star) {
    const [x, y] = flower.anchor
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const start: RunePoint = [x - dx, y - dy]
      const end: RunePoint = [x + dx, y + dy]
      if (cells(star).some(point => same(point, start)) && cells(wind).some(point => same(point, end))) paths.push({ start, end })
    }
  }
  return { effects, paths }
}

export function evaluateRuneBoard(placements: RunePlacement[], level: RuneLevel): RuneBoard {
  const { size, seal } = RUNE_LEVELS[level]
  return { size, placements, ...boardEffects(placements, seal) }
}

export function evaluateSocketBoard(placements: RunePlacement[], leaderId: string): RuneBoard {
  return { version: 2, size: 3, leaderId, placements, ...boardEffects(placements, [1, 1], leaderId) }
}

export function parseCraftRuneBoard(value: unknown, materialIds: readonly string[], modifierId?: string): RuneBoard | null {
  if (!value || typeof value !== 'object' || !('placements' in value) || !Array.isArray(value.placements) || value.placements.length !== 3) return null
  const version = 'version' in value ? value.version : undefined
  if (version !== undefined && version !== 2 && version !== 3) return null
  const leaderId = (version === 2 || version === 3) && 'leaderId' in value && typeof value.leaderId === 'string' ? value.leaderId : undefined
  if ((version === 2 || version === 3) && (!leaderId || !materialIds.includes(leaderId) || (modifierId !== undefined && leaderId !== modifierId))) return null
  let mark: RuneMark | undefined
  if (version === 3) {
    if (!('size' in value) || value.size !== 3 || !('mark' in value) || !value.mark || typeof value.mark !== 'object'
      || !('effect' in value.mark) || (value.mark.effect !== 'ward' && value.mark.effect !== 'glow' && value.mark.effect !== 'stable')
      || !('position' in value.mark) || !Array.isArray(value.mark.position) || value.mark.position.length !== 2
      || !value.mark.position.every((coordinate: unknown) => typeof coordinate === 'number' && Number.isInteger(coordinate) && coordinate >= 0 && coordinate < 3)) return null
    mark = { effect: value.mark.effect, position: [value.mark.position[0], value.mark.position[1]] }
  }
  const placements: RunePlacement[] = []
  for (const raw of value.placements) {
    if (!raw || typeof raw !== 'object' || typeof raw.materialId !== 'string'
      || !materialIds.includes(raw.materialId) || placements.some(piece => piece.materialId === raw.materialId)
      || !Number.isInteger(raw.turns) || raw.turns < 0 || raw.turns > 3
      || !Array.isArray(raw.anchor) || raw.anchor.length !== 2 || !raw.anchor.every(Number.isInteger)) return null
    const piece: RunePlacement = { materialId: raw.materialId, turns: raw.turns, anchor: [raw.anchor[0], raw.anchor[1]] }
    const valid = leaderId
      ? version === 3 ? canPlaceOpenRune(piece, placements, leaderId) : canPlaceSocketRune(piece, placements, materialIds, leaderId)
      : canPlaceRune(piece, placements, 'free')
    if (!valid) return null
    placements.push(piece)
  }
  if (leaderId && mark) {
    const board = evaluateMarkedBoard(placements, leaderId, mark)
    return board.effects.length === 1 ? board : null
  }
  return leaderId ? evaluateSocketBoard(placements, leaderId) : evaluateRuneBoard(placements, 'free')
}
