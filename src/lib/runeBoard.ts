import { isStoneOrnament } from '../data/stoneOrnaments'
import type { StoneOrnament } from '../data/stoneOrnaments'
import { isGlowType } from '../data/glowPowder'
import type { GlowType } from '../data/glowPowder'

export type RunePoint = [number, number]
export type RuneEffect = 'glow' | 'ward' | 'stable'
export type RunePlacement = { materialId: string; anchor: RunePoint; turns: number }
export type RunePath = { start: RunePoint; end: RunePoint }
export type RuneMark = { position: RunePoint; effect: RuneEffect }
export type RuneLeaderShape = 'corner' | 'line'
export type RuneOrnamentMark = { position: RunePoint; kind: StoneOrnament }
export type RunePowderMark = { position: RunePoint; amount: 10 | 30 | 60 | 90; type?: GlowType }
export type RuneBoard = { size: number; placements: RunePlacement[]; effects: RuneEffect[]; paths: RunePath[]; version?: 2 | 3 | 4 | 5 | 6; leaderId?: string; leaderShape?: RuneLeaderShape; mark?: RuneMark; openCells?: RunePoint[]; ornamentMark?: RuneOrnamentMark | null; ornament?: StoneOrnament; powderMark?: RunePowderMark | null; powderAmount?: RunePowderMark['amount'] }
export type RunePuzzle = { size: 3 | 4; openCells: RunePoint[]; marks: [RuneMark]; ornament: RuneOrnamentMark | null; powder?: RunePowderMark | null }
export const RUNE_PUZZLE_SETTINGS = { ornamentOnly: .3, powderOnly: .3, both: .3, rotationNeededAmongBoth: .3, blockedCellCost: 100 } as const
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
const LEADER_SHAPES: Record<RuneLeaderShape, RunePoint[]> = {
  corner: [[0, 0], [0, 1], [1, 1]],
  line: [[0, 0], [1, 0], [2, 0]],
}
export const getBoardLeaderShape = (board: RuneBoard): RuneLeaderShape | undefined =>
  board.version === 4 || board.version === 5 || board.version === 6 ? board.leaderShape : board.leaderId ? 'corner' : undefined

export function runeCells(placement: RunePlacement, leaderId?: string, leaderShape: RuneLeaderShape = 'corner'): RunePoint[] {
  const shape = leaderId ? placement.materialId === leaderId ? LEADER_SHAPES[leaderShape] : [[0, 0]] : RUNE_SHAPES[placement.materialId] ?? [[0, 0]]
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
  const occupied = placements.filter(piece => piece.materialId !== placement.materialId).flatMap(piece => runeCells(piece, leaderId, 'corner'))
  return runeCells(placement, leaderId, 'corner').every(point =>
    mold.some(cell => same(cell, point)) && !occupied.some(cell => same(cell, point)))
}

export function canPlaceOpenRune(placement: RunePlacement, placements: RunePlacement[], leaderId: string, leaderShape: RuneLeaderShape = 'corner', openCells?: readonly RunePoint[], size = 3): boolean {
  const occupied = placements.filter(piece => piece.materialId !== placement.materialId).flatMap(piece => runeCells(piece, leaderId, leaderShape))
  return runeCells(placement, leaderId, leaderShape).every(([x, y]) =>
    x >= 0 && x < size && y >= 0 && y < size && (!openCells || openCells.some(point => same(point, [x, y])))
    && !occupied.some(point => same(point, [x, y])))
}

export function createRuneMark(random = Math.random): RuneMark {
  const effects: RuneEffect[] = ['ward', 'glow', 'stable']
  const index = Math.floor(random() * 9)
  return { position: [index % 3, Math.floor(index / 3)], effect: effects[Math.floor(random() * effects.length)] }
}

type DualLayout = { cells: number; targets: number; ornaments: number }
const dualLayoutCache: Partial<Record<RuneLeaderShape, { easy: DualLayout[]; rotation: DualLayout[] }>> = {}

function getDualLayouts(shape: RuneLeaderShape) {
  const cached = dualLayoutCache[shape]
  if (cached) return cached
  const points = Array.from({ length: 16 }, (_, index): RunePoint => [index % 4, Math.floor(index / 4)])
  const masksFor = (turns: number) => points.map(anchor => ({ materialId: 'leader', anchor, turns }))
    .filter(piece => canPlaceOpenRune(piece, [], 'leader', shape, undefined, 4))
    .map(piece => runeCells(piece, 'leader', shape).reduce((mask, [x, y]) => mask | (1 << (y * 4 + x)), 0))
  const unrotated = masksFor(0)
  const rotated = masksFor(1)
  const layouts: { easy: DualLayout[]; rotation: DualLayout[] } = { easy: [], rotation: [] }
  for (let a = 0; a < 16; a++) for (let b = a + 1; b < 16; b++) for (let c = b + 1; c < 16; c++)
    for (let d = c + 1; d < 16; d++) for (let e = d + 1; e < 16; e++) for (let f = e + 1; f < 16; f++) {
      const cells = [a, b, c, d, e, f]
      const mask = cells.reduce((bits, cell) => bits | (1 << cell), 0)
      const free = unrotated.filter(piece => (piece & mask) === piece)
      if (!free.length) continue
      const once = rotated.filter(piece => (piece & mask) === piece)
      for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) for (let k = j + 1; k < 6; k++) {
        const targets = (1 << cells[i]) | (1 << cells[j]) | (1 << cells[k])
        const ornaments = [cells[i], cells[j], cells[k]].reduce((bits, cell) =>
          free.some(piece => !(piece & (1 << cell))) ? bits | (1 << cell) : bits, 0)
        if (!ornaments) continue
        if (free.some(piece => Boolean(piece & targets))) layouts.easy.push({ cells: mask, targets, ornaments })
        else if (once.some(piece => Boolean(piece & targets))) layouts.rotation.push({ cells: mask, targets, ornaments })
      }
    }
  if (!layouts.easy.length || !layouts.rotation.length) throw new Error('세공판 배치를 생성하지 못했습니다.')
  dualLayoutCache[shape] = layouts
  return layouts
}

const pointsFromMask = (mask: number): RunePoint[] => Array.from({ length: 16 }, (_, index) => index)
  .filter(index => mask & (1 << index)).map(index => [index % 4, Math.floor(index / 4)])
const pick = <T>(values: readonly T[], random: () => number): T => values[Math.floor(random() * values.length)]

export function createRunePuzzle(leaderShape: RuneLeaderShape, random = Math.random): RunePuzzle {
  const roll = random()
  const powderStart = RUNE_PUZZLE_SETTINGS.ornamentOnly
  const bothStart = powderStart + RUNE_PUZZLE_SETTINGS.powderOnly
  const basicStart = bothStart + RUNE_PUZZLE_SETTINGS.both
  const decorated = roll < powderStart || (roll >= bothStart && roll < basicStart)
  const powdered = roll >= powderStart && roll < basicStart
  const size = 4
  const points = Array.from({ length: size * size }, (_, index): RunePoint => [index % size, Math.floor(index / size)])
  const leaders = points.map(anchor => ({ materialId: 'leader', anchor, turns: 0 }))
    .filter(piece => canPlaceOpenRune(piece, [], 'leader', leaderShape, undefined, size))
  const leader = pick(leaders, random)
  const leaderCells = runeCells(leader, 'leader', leaderShape)
  const remaining = points.filter(point => !leaderCells.some(cell => same(cell, point)))
  const extras = Array.from({ length: 3 }, () => remaining.splice(Math.floor(random() * remaining.length), 1)[0])
  let openCells = [...leaderCells, ...extras]
  let ornamentPosition: RunePoint | undefined
  let markPosition: RunePoint
  let powderPosition: RunePoint | undefined
  if (decorated && powdered) {
    const layouts = getDualLayouts(leaderShape)
    const layout = pick(random() < RUNE_PUZZLE_SETTINGS.rotationNeededAmongBoth ? layouts.rotation : layouts.easy, random)
    openCells = pointsFromMask(layout.cells)
    const selectedOrnament = pick(pointsFromMask(layout.ornaments), random)
    ornamentPosition = selectedOrnament
    const others = pointsFromMask(layout.targets).filter(point => !same(point, selectedOrnament))
    markPosition = pick(others, random)
    powderPosition = others.find(point => !same(point, markPosition))!
  } else {
    ornamentPosition = decorated ? pick(extras, random) : undefined
    const positions = openCells.filter(point => !ornamentPosition || !same(point, ornamentPosition))
    markPosition = pick(positions, random)
    if (powdered) powderPosition = pick(positions.filter(point => !same(point, markPosition)), random)
  }
  const ornament: RuneOrnamentMark | null = decorated ? {
    kind: pick(['butterfly', 'feather', 'shell', 'vine'] as const, random),
    position: ornamentPosition!,
  } : null
  const effects: RuneEffect[] = ['glow', 'ward', 'stable']
  const mark = { position: markPosition, effect: pick(effects, random) }
  const powder: RunePowderMark | null = powdered ? {
    position: powderPosition!,
    amount: pick([10, 30, 60, 90] as const, random),
  } : null
  return { size, openCells, marks: [mark], ornament, powder }
}

const isPoint = (value: unknown, size: number): value is RunePoint =>
  Array.isArray(value) && value.length === 2 && value.every(n => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < size)

export function parseRunePuzzle(value: unknown, leaderShape: RuneLeaderShape): RunePuzzle | null {
  if (!value || typeof value !== 'object' || !('size' in value) || (value.size !== 3 && value.size !== 4)
    || !('openCells' in value) || !Array.isArray(value.openCells) || value.openCells.length < 6 || value.openCells.length > value.size ** 2
    || !('marks' in value) || !Array.isArray(value.marks) || value.marks.length !== 1) return null
  const size = value.size
  if (!value.openCells.every((point: unknown) => isPoint(point, size))
    || new Set(value.openCells.map((point: RunePoint) => point.join(','))).size !== value.openCells.length) return null
  const openCells: RunePoint[] = value.openCells.map((point: RunePoint) => [...point])
  const raw: unknown = value.marks[0]
  if (!raw || typeof raw !== 'object' || !('position' in raw) || !isPoint(raw.position, size) || !('effect' in raw)
    || (raw.effect !== 'glow' && raw.effect !== 'ward' && raw.effect !== 'stable')) return null
  const mark: RuneMark = { position: [...raw.position], effect: raw.effect }
  if (!openCells.some(point => same(point, mark.position))) return null
  if (!('ornament' in value)) return null
  let ornament: RuneOrnamentMark | null = null
  if (value.ornament !== null) {
    const candidate = value.ornament
    if (size !== 4 || !candidate || typeof candidate !== 'object' || !('kind' in candidate) || !isStoneOrnament(candidate.kind)
      || !('position' in candidate) || !isPoint(candidate.position, size) || same(mark.position, candidate.position)) return null
    ornament = { kind: candidate.kind, position: [...candidate.position] }
    const position = ornament.position
    if (!openCells.some(point => same(point, position))) return null
  }
  let powder: RunePowderMark | null = null
  if ('powder' in value && value.powder != null) {
    const candidate = value.powder
    if (typeof candidate !== 'object' || !('position' in candidate) || !isPoint(candidate.position, size)
      || !('amount' in candidate) || (candidate.amount !== 10 && candidate.amount !== 30 && candidate.amount !== 60 && candidate.amount !== 90)) return null
    const position = candidate.position
    if (!openCells.some(point => same(point, position))
      || same(position, mark.position) || Boolean(ornament && same(position, ornament.position))) return null
    const type = 'type' in candidate ? candidate.type : undefined
    if (type !== undefined && !isGlowType(type)) return null
    powder = { position: [...position], amount: candidate.amount, ...(type !== undefined ? { type } : {}) }
  }
  const optionalPosition = ornament?.position
  const solvable = openCells.some(anchor => [0, 1, 2, 3].some(turns => {
    const piece = { materialId: 'leader', anchor, turns }
    return canPlaceOpenRune(piece, [], 'leader', leaderShape, openCells, size)
      && (!optionalPosition || !runeCells(piece, 'leader', leaderShape).some(point => same(point, optionalPosition)))
  }))
  return solvable ? { size, openCells, marks: [mark], ornament, ...('powder' in value ? { powder } : {}) } : null
}

export function parsePuzzlePlacements(value: unknown, materialIds: readonly string[], leaderId: string, leaderShape: RuneLeaderShape, puzzle: RunePuzzle): RunePlacement[] | null {
  if (!Array.isArray(value) || value.length > 3) return null
  const placements: RunePlacement[] = []
  for (const raw of value) {
    if (!raw || typeof raw !== 'object' || !materialIds.includes(raw.materialId)
      || placements.some(piece => piece.materialId === raw.materialId) || !Number.isInteger(raw.turns) || raw.turns < 0 || raw.turns > 3
      || !isPoint(raw.anchor, puzzle.size)) return null
    const piece: RunePlacement = { materialId: raw.materialId, anchor: [raw.anchor[0], raw.anchor[1]], turns: raw.turns }
    if (!canPlaceOpenRune(piece, placements, leaderId, leaderShape, puzzle.openCells, puzzle.size)) return null
    placements.push(piece)
  }
  return placements
}

export function coversRunePoint(placements: RunePlacement[], leaderId: string, leaderShape: RuneLeaderShape, position: RunePoint): boolean {
  return placements.some(piece => runeCells(piece, leaderId, leaderShape).some(point => same(point, position)))
}

export function evaluateCraftBoard(placements: RunePlacement[], leaderId: string, leaderShape: RuneLeaderShape, puzzle: RunePuzzle): RuneBoard {
  const mark = puzzle.marks[0]
  const ornament = puzzle.ornament
  return {
    version: 6, size: puzzle.size, leaderId, leaderShape, openCells: puzzle.openCells, mark,
    ornamentMark: ornament, placements, effects: coversRunePoint(placements, leaderId, leaderShape, mark.position) ? [mark.effect] : [], paths: [],
    ...(ornament && coversRunePoint(placements, leaderId, leaderShape, ornament.position) ? { ornament: ornament.kind } : {}),
    ...('powder' in puzzle ? { powderMark: puzzle.powder ?? null } : {}),
    ...(puzzle.powder && coversRunePoint(placements, leaderId, leaderShape, puzzle.powder.position) ? { powderAmount: puzzle.powder.amount } : {}),
  }
}

export function rerollRuneMark(mark: RuneMark, random = Math.random): RuneMark {
  const alternatives: RuneEffect[] = (['ward', 'glow', 'stable'] as RuneEffect[]).filter(effect => effect !== mark.effect)
  return { ...mark, effect: alternatives[Math.floor(random() * alternatives.length)] }
}

export function rerollRuneMarks(marks: RuneMark[], random = Math.random): RuneMark[] {
  if (marks.length === 1) return [rerollRuneMark(marks[0], random)]
  const first = Math.floor(random() * marks.length)
  const second = (first + 1 + Math.floor(random() * (marks.length - 1))) % marks.length
  return marks.map((mark, index) => ({
    ...mark,
    effect: index === first ? marks[second].effect : index === second ? marks[first].effect : mark.effect,
  }))
}

export function evaluateMarkedBoard(placements: RunePlacement[], leaderId: string, mark: RuneMark, leaderShape: RuneLeaderShape = 'corner', openCells?: RunePoint[]): RuneBoard {
  const covered = placements.some(piece => runeCells(piece, leaderId, leaderShape).some(point => same(point, mark.position)))
  return { version: openCells ? 5 : 4, size: 3, leaderId, leaderShape, ...(openCells ? { openCells } : {}), mark, placements, effects: covered ? [mark.effect] : [], paths: [] }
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
  const cells = (piece: RunePlacement) => runeCells(piece, leaderId, leaderId ? 'corner' : undefined)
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
  if (version === 6) {
    if (!('leaderId' in value) || typeof value.leaderId !== 'string' || !materialIds.includes(value.leaderId)
      || (modifierId !== undefined && value.leaderId !== modifierId)
      || !('leaderShape' in value) || (value.leaderShape !== 'corner' && value.leaderShape !== 'line')) return null
    const puzzle = parseRunePuzzle({
      size: 'size' in value ? value.size : undefined, openCells: 'openCells' in value ? value.openCells : undefined,
      marks: ['mark' in value ? value.mark : undefined], ornament: 'ornamentMark' in value ? value.ornamentMark : undefined,
      ...('powderMark' in value ? { powder: value.powderMark } : {}),
    }, value.leaderShape)
    if (!puzzle) return null
    const placements = parsePuzzlePlacements(value.placements, materialIds, value.leaderId, value.leaderShape, puzzle)
    if (!placements || placements.length !== 3) return null
    const board = evaluateCraftBoard(placements, value.leaderId, value.leaderShape, puzzle)
    return board.effects.length === 1 ? board : null
  }
  if (version !== undefined && version !== 2 && version !== 3 && version !== 4 && version !== 5) return null
  const leaderId = version !== undefined && 'leaderId' in value && typeof value.leaderId === 'string' ? value.leaderId : undefined
  if (version !== undefined && (!leaderId || !materialIds.includes(leaderId) || (modifierId !== undefined && leaderId !== modifierId))) return null
  const leaderShape = version === 4 || version === 5 ? ('leaderShape' in value ? value.leaderShape : undefined) : 'corner'
  if (leaderShape !== 'corner' && leaderShape !== 'line') return null
  let openCells: RunePoint[] | undefined
  if (version === 5) {
    if (!('openCells' in value) || !Array.isArray(value.openCells) || value.openCells.length !== 6
      || !value.openCells.every((point: unknown) => Array.isArray(point) && point.length === 2
        && point.every((coordinate: unknown) => typeof coordinate === 'number' && Number.isInteger(coordinate) && coordinate >= 0 && coordinate < 3))
      || new Set(value.openCells.map((point: number[]) => point.join(','))).size !== 6) return null
    openCells = value.openCells.map((point: number[]): RunePoint => [point[0], point[1]])
  }
  let mark: RuneMark | undefined
  if (version === 3 || version === 4 || version === 5) {
    if (!('size' in value) || value.size !== 3 || !('mark' in value) || !value.mark || typeof value.mark !== 'object'
      || !('effect' in value.mark) || (value.mark.effect !== 'ward' && value.mark.effect !== 'glow' && value.mark.effect !== 'stable')
      || !('position' in value.mark) || !Array.isArray(value.mark.position) || value.mark.position.length !== 2
      || !value.mark.position.every((coordinate: unknown) => typeof coordinate === 'number' && Number.isInteger(coordinate) && coordinate >= 0 && coordinate < 3)) return null
    const position: RunePoint = [value.mark.position[0], value.mark.position[1]]
    if (openCells && !openCells.some(point => same(point, position))) return null
    mark = { effect: value.mark.effect, position }
  }
  const placements: RunePlacement[] = []
  for (const raw of value.placements) {
    if (!raw || typeof raw !== 'object' || typeof raw.materialId !== 'string'
      || !materialIds.includes(raw.materialId) || placements.some(piece => piece.materialId === raw.materialId)
      || !Number.isInteger(raw.turns) || raw.turns < 0 || raw.turns > 3
      || !Array.isArray(raw.anchor) || raw.anchor.length !== 2 || !raw.anchor.every(Number.isInteger)) return null
    const piece: RunePlacement = { materialId: raw.materialId, turns: raw.turns, anchor: [raw.anchor[0], raw.anchor[1]] }
    const valid = leaderId
      ? version === 3 || version === 4 || version === 5 ? canPlaceOpenRune(piece, placements, leaderId, leaderShape, openCells) : canPlaceSocketRune(piece, placements, materialIds, leaderId)
      : canPlaceRune(piece, placements, 'free')
    if (!valid) return null
    placements.push(piece)
  }
  if (leaderId && mark) {
    const board = evaluateMarkedBoard(placements, leaderId, mark, leaderShape, openCells)
    if (version === 3) {
      delete board.leaderShape
      board.version = 3
    }
    return board.effects.length === 1 ? board : null
  }
  return leaderId ? evaluateSocketBoard(placements, leaderId) : evaluateRuneBoard(placements, 'free')
}
