import { isStoneOrnament } from '../data/stoneOrnaments'
import type { StoneOrnament } from '../data/stoneOrnaments'
import { isGlowType } from '../data/glowPowder'
import type { GlowType } from '../data/glowPowder'
import { isStoneFrame } from '../data/itemCrafting'
import type { StoneFrame } from '../data/itemCrafting'

export type RunePoint = [number, number]
export type RuneEffect = 'glow' | 'ward' | 'stable'
export type RunePlacement = { materialId: string; anchor: RunePoint; turns: number }
export type RunePath = { start: RunePoint; end: RunePoint }
export type RuneMark = { position: RunePoint; effect: RuneEffect }
export type RuneLeaderShape = 'corner' | 'line'
export type RuneOrnamentMark = { position: RunePoint; kind: StoneOrnament }
export type RuneFrameMark = { position: RunePoint; frame: StoneFrame }
export type RunePowderMark = { position: RunePoint; amount: 10 | 30 | 60 | 90; type?: GlowType }
export type RuneConnections = {
  light: { ids: [string, string]; position: RunePoint; kind: StoneOrnament } | null
  powder: { position: RunePoint; amount: RunePowderMark['amount'] } | null
}
export type RuneBoard = { size: number; placements: RunePlacement[]; effects: RuneEffect[]; paths: RunePath[]; version?: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9; leaderId?: string; leaderShape?: RuneLeaderShape; secondaryId?: string; mark?: RuneMark; frameMark?: RuneFrameMark; openCells?: RunePoint[]; ornamentMark?: RuneOrnamentMark | null; ornamentExtraMark?: RuneOrnamentMark; ornament?: StoneOrnament; ornamentStyle?: 'light'; powderMark?: RunePowderMark | null; powderAmount?: RunePowderMark['amount']; connections?: RuneConnections }
export type RunePuzzle = { size: 3 | 4; openCells: RunePoint[]; marks: [] | [RuneMark]; frameMark?: RuneFrameMark; ornament: RuneOrnamentMark | null; ornamentExtra?: RuneOrnamentMark; powder?: RunePowderMark | null; connections?: RuneConnections }
export const RUNE_PUZZLE_SETTINGS = { twoEffects: .2, powder: .6, rotationNeededAmongBoth: .3, blockedCellCost: 30 } as const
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
  board.version === 4 || board.version === 5 || board.version === 6 || board.version === 7 || board.version === 8 || board.version === 9 ? board.leaderShape : board.leaderId ? 'corner' : undefined

const SECONDARY_SHAPE: RunePoint[] = [[0, 0], [1, 0]]

export function getSecondPriorityMaterialId(materialIds: readonly string[], ratios: readonly number[], leaderId: string): string | undefined {
  return materialIds.map((id, index) => ({ id, ratio: ratios[index], index }))
    .filter(entry => entry.id !== leaderId)
    .sort((left, right) => right.ratio - left.ratio || left.index - right.index)[0]?.id
}

export function runeCells(placement: RunePlacement, leaderId?: string, leaderShape: RuneLeaderShape = 'corner', secondaryId?: string): RunePoint[] {
  const shape = leaderId
    ? placement.materialId === leaderId ? LEADER_SHAPES[leaderShape]
      : placement.materialId === secondaryId ? SECONDARY_SHAPE : [[0, 0]]
    : RUNE_SHAPES[placement.materialId] ?? [[0, 0]]
  return shape.map(([x, y]) => {
    for (let i = 0; i < placement.turns; i += 1) [x, y] = [-y, x]
    return [x + placement.anchor[0], y + placement.anchor[1]]
  })
}

export function getRuneContacts(placements: RunePlacement[], leaderId: string, leaderShape: RuneLeaderShape, secondaryId?: string) {
  const cells = placements.map(piece => ({ id: piece.materialId, points: runeCells(piece, leaderId, leaderShape, secondaryId) }))
  const pairs: { ids: [string, string]; positions: RunePoint[] }[] = []
  for (let i = 0; i < cells.length; i++) for (let j = i + 1; j < cells.length; j++) {
    const positions: RunePoint[] = []
    for (const [x, y] of cells[i].points) for (const [otherX, otherY] of cells[j].points) {
      if (Math.abs(x - otherX) + Math.abs(y - otherY) === 1) positions.push([(x + otherX) / 2, (y + otherY) / 2])
    }
    if (positions.length) pairs.push({ ids: [cells[i].id, cells[j].id].sort() as [string, string], positions })
  }
  const vertices = new Map<string, Set<string>>()
  for (const piece of cells) for (const [x, y] of piece.points) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const key = `${x + dx},${y + dy}`
    if (!vertices.has(key)) vertices.set(key, new Set())
    vertices.get(key)!.add(piece.id)
  }
  const corners: RunePoint[] = [...vertices].filter(([, ids]) => ids.size === 3).map(([key]) => {
    const [x, y] = key.split(',').map(Number)
    return [x - .5, y - .5]
  })
  return { pairs, corners }
}

export function updateRuneConnections(
  previous: RuneConnections, oldPlacements: RunePlacement[], placements: RunePlacement[],
  leaderId: string, leaderShape: RuneLeaderShape, secondaryId?: string, random = Math.random,
): RuneConnections {
  const old = getRuneContacts(oldPlacements, leaderId, leaderShape, secondaryId)
  const next = getRuneContacts(placements, leaderId, leaderShape, secondaryId)
  const key = (ids: [string, string]) => ids.join('|')
  const newPairs = next.pairs.filter(pair => !old.pairs.some(entry => key(entry.ids) === key(pair.ids)))
  const previousPair = next.pairs.find(pair => previous.light && key(pair.ids) === key(previous.light.ids))
  const pair = newPairs.length ? pick(newPairs, random) : previousPair ?? (next.pairs.length ? pick(next.pairs, random) : undefined)
  const kinds: StoneOrnament[] = ['butterfly', 'feather', 'shell', 'vine']
  const samePair = pair && previous.light && key(pair.ids) === key(previous.light.ids) && !newPairs.length
  const light = pair ? {
    ids: pair.ids,
    position: samePair && previous.light && pair.positions.some(point => same(point, previous.light!.position))
      ? previous.light.position : pick(pair.positions, random),
    kind: samePair && previous.light ? previous.light.kind : pick(kinds.filter(kind => kind !== previous.light?.kind), random),
  } : null
  const powder = next.corners.length ? {
    position: previous.powder && next.corners.some(point => same(point, previous.powder!.position))
      ? previous.powder.position : pick(next.corners, random),
    amount: previous.powder && old.corners.length ? previous.powder.amount : pick([10, 30, 60, 90] as const, random),
  } : null
  return { light, powder }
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

export function canPlaceOpenRune(placement: RunePlacement, placements: RunePlacement[], leaderId: string, leaderShape: RuneLeaderShape = 'corner', openCells?: readonly RunePoint[], size = 3, secondaryId?: string): boolean {
  const occupied = placements.filter(piece => piece.materialId !== placement.materialId).flatMap(piece => runeCells(piece, leaderId, leaderShape, secondaryId))
  return runeCells(placement, leaderId, leaderShape, secondaryId).every(([x, y]) =>
    x >= 0 && x < size && y >= 0 && y < size && (!openCells || openCells.some(point => same(point, [x, y])))
    && !occupied.some(point => same(point, [x, y])))
}

export function createRuneMark(random = Math.random): RuneMark {
  const effects: RuneEffect[] = ['ward', 'glow', 'stable']
  const index = Math.floor(random() * 9)
  return { position: [index % 3, Math.floor(index / 3)], effect: effects[Math.floor(random() * effects.length)] }
}

const pick = <T>(values: readonly T[], random: () => number): T => values[Math.floor(random() * values.length)]

type PuzzleLayout = { leader: RunePlacement; secondary: RunePlacement; third: RunePlacement; cells: RunePoint[] }

function findPuzzleLayout(leaderShape: RuneLeaderShape, random: () => number, rotatedLeader: boolean): PuzzleLayout | null {
  const points = Array.from({ length: 16 }, (_, index): RunePoint => [index % 4, Math.floor(index / 4)])
  const leaders = points.flatMap(anchor => [0, 1, 2, 3].map(turns => ({ materialId: 'leader', anchor, turns })))
    .filter(piece => (piece.turns !== 0) === rotatedLeader
      && canPlaceOpenRune(piece, [], 'leader', leaderShape, undefined, 4, 'secondary'))
  for (let attempt = 0; attempt < 64; attempt++) {
    const leader = pick(leaders, random)
    const leaderCells = runeCells(leader, 'leader', leaderShape, 'secondary')
    const secondaryOptions = points.flatMap(anchor => [0, 1, 2, 3]
      .map(turns => ({ materialId: 'secondary', anchor, turns })))
      .filter(piece => canPlaceOpenRune(piece, [leader], 'leader', leaderShape, undefined, 4, 'secondary'))
    if (!secondaryOptions.length) continue
    const secondary = pick(secondaryOptions, random)
    const used = [...leaderCells, ...runeCells(secondary, 'leader', leaderShape, 'secondary')]
    const remaining = points.filter(point => !used.some(cell => same(cell, point)))
    if (!remaining.length) continue
    const third = { materialId: 'third', anchor: pick(remaining, random), turns: 0 }
    return { leader, secondary, third, cells: [...used, third.anchor] }
  }

  for (const leader of leaders) {
    const leaderCells = runeCells(leader, 'leader', leaderShape, 'secondary')
    const secondaryOptions = points.flatMap(anchor => [0, 1, 2, 3]
      .map(turns => ({ materialId: 'secondary', anchor, turns })))
      .filter(piece => canPlaceOpenRune(piece, [leader], 'leader', leaderShape, undefined, 4, 'secondary'))
    for (const secondary of secondaryOptions) {
      const used = [...leaderCells, ...runeCells(secondary, 'leader', leaderShape, 'secondary')]
      const third = points.find(point => !used.some(cell => same(cell, point)))
      if (third) return { leader, secondary, third: { materialId: 'third', anchor: third, turns: 0 }, cells: [...used, third] }
    }
  }
  return null
}

export function createRunePuzzle(leaderShape: RuneLeaderShape, random = Math.random): RunePuzzle {
  const twoEffects = random() < RUNE_PUZZLE_SETTINGS.twoEffects
  const powdered = random() < RUNE_PUZZLE_SETTINGS.powder
  const size = 4
  const points = Array.from({ length: size * size }, (_, index): RunePoint => [index % size, Math.floor(index / size)])
  const requireRotation = powdered && random() < RUNE_PUZZLE_SETTINGS.rotationNeededAmongBoth
  const layout = findPuzzleLayout(leaderShape, random, requireRotation)
    ?? findPuzzleLayout(leaderShape, random, false)
  if (!layout) throw new Error('세공판 배치를 생성하지 못했습니다.')
  const used = layout.cells
  const available = points.filter(point => !used.some(cell => same(cell, point)))
  const extraPairs = available.flatMap((point, index) => available.slice(index + 1)
    .filter(other => Math.abs(point[0] - other[0]) + Math.abs(point[1] - other[1]) === 1)
    .map(other => [point, other] as [RunePoint, RunePoint]))
  const extras = pick(extraPairs, random)
  const openCells = [...used, ...extras]
  const kinds = ['butterfly', 'feather', 'shell', 'vine'] as const
  const kind = pick(kinds, random)
  const ornamentPosition = twoEffects ? pick(used, random) : powdered ? extras[0] : pick(extras, random)
  const ornament: RuneOrnamentMark = { kind, position: ornamentPosition }
  const ornamentExtra: RuneOrnamentMark | undefined = twoEffects ? {
    kind: pick(kinds.filter(candidate => candidate !== kind), random),
    position: pick(used.filter(point => !same(point, ornamentPosition)), random),
  } : undefined
  const powderPosition = powdered ? twoEffects ? pick(extras, random) : extras[1] : undefined
  const powder: RunePowderMark | null = powdered ? {
    position: powderPosition!,
    amount: pick([10, 30, 60, 90] as const, random),
  } : null
  return { size, openCells, marks: [], ornament, ...(ornamentExtra ? { ornamentExtra } : {}), powder }
}

export function createConnectionRunePuzzle(leaderShape: RuneLeaderShape, random = Math.random): RunePuzzle {
  const { size, openCells } = createRunePuzzle(leaderShape, random)
  const disconnected: RunePoint[] = leaderShape === 'line'
    ? [[0, 0], [1, 0], [2, 0], [0, 3], [1, 3], [3, 2]]
    : [[0, 0], [0, 1], [1, 1], [2, 3], [3, 3], [3, 0]]
  const candidates = Array.from({ length: 8 }, (_, index) => disconnected.map(([x, y]): RunePoint => {
    if (index >= 4) x = size - 1 - x
    for (let turn = 0; turn < index % 4; turn += 1) [x, y] = [size - 1 - y, x]
    return [x, y]
  }))
  const additions = candidates
    .map(candidate => candidate.filter(point => !openCells.some(open => same(open, point))))
    .sort((left, right) => left.length - right.length)[0]
  return { size, openCells: [...openCells, ...additions], marks: [], ornament: null, connections: { light: null, powder: null } }
}

const isPoint = (value: unknown, size: number): value is RunePoint =>
  Array.isArray(value) && value.length === 2 && value.every(n => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < size)

function parseRuneConnections(value: unknown, size: number): RuneConnections | null {
  if (!value || typeof value !== 'object' || !('light' in value) || !('powder' in value)) return null
  const isContactPoint = (point: unknown): point is RunePoint => Array.isArray(point) && point.length === 2
    && point.every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n < size && Number.isInteger(n * 2))
  let light: RuneConnections['light'] = null
  if (value.light !== null) {
    const raw = value.light
    if (!raw || typeof raw !== 'object' || !('ids' in raw) || !Array.isArray(raw.ids) || raw.ids.length !== 2
      || !raw.ids.every(id => typeof id === 'string' && id.length > 0) || raw.ids[0] >= raw.ids[1]
      || !('position' in raw) || !isContactPoint(raw.position) || !('kind' in raw) || !isStoneOrnament(raw.kind)) return null
    light = { ids: [raw.ids[0], raw.ids[1]], position: [...raw.position], kind: raw.kind }
  }
  let powder: RuneConnections['powder'] = null
  if (value.powder !== null) {
    const raw = value.powder
    if (!raw || typeof raw !== 'object' || !('position' in raw) || !isContactPoint(raw.position)
      || !('amount' in raw) || (raw.amount !== 10 && raw.amount !== 30 && raw.amount !== 60 && raw.amount !== 90)) return null
    powder = { position: [...raw.position], amount: raw.amount }
  }
  return { light, powder }
}

export function validRuneConnections(connections: RuneConnections, placements: RunePlacement[], leaderId: string, leaderShape: RuneLeaderShape, secondaryId?: string): boolean {
  const { pairs, corners } = getRuneContacts(placements, leaderId, leaderShape, secondaryId)
  const light = connections.light
  return Boolean(light) === (pairs.length > 0)
    && (!light || pairs.some(pair => pair.ids[0] === light.ids[0] && pair.ids[1] === light.ids[1]
      && pair.positions.some(position => same(position, light.position))))
    && Boolean(connections.powder) === (corners.length > 0)
    && (!connections.powder || corners.some(position => same(position, connections.powder!.position)))
}

function hasPuzzleSolution(openCells: readonly RunePoint[], size: number, leaderShape: RuneLeaderShape, mark: RuneMark, frameMark: RuneFrameMark): boolean {
  const points = Array.from({ length: size * size }, (_, index): RunePoint => [index % size, Math.floor(index / size)])
  const leaders = points.flatMap(anchor => [0, 1, 2, 3]
    .map(turns => ({ materialId: 'leader', anchor, turns })))
  for (const leader of leaders) {
    if (!canPlaceOpenRune(leader, [], 'leader', leaderShape, openCells, size, 'secondary')) continue
    const leaderCells = runeCells(leader, 'leader', leaderShape, 'secondary')
    const secondaryOptions = points.flatMap(anchor => [0, 1, 2, 3]
      .map(turns => ({ materialId: 'secondary', anchor, turns })))
    for (const secondary of secondaryOptions) {
      if (!canPlaceOpenRune(secondary, [leader], 'leader', leaderShape, openCells, size, 'secondary')) continue
      const occupied = [...leaderCells, ...runeCells(secondary, 'leader', leaderShape, 'secondary')]
      for (const third of openCells) {
        if (occupied.some(point => same(point, third))) continue
        if ([...occupied, third].some(point => same(point, mark.position))
          && [...occupied, third].some(point => same(point, frameMark.position))) return true
      }
    }
  }
  return false
}

export function parseRunePuzzle(value: unknown, leaderShape: RuneLeaderShape): RunePuzzle | null {
  if (!value || typeof value !== 'object' || !('size' in value) || (value.size !== 3 && value.size !== 4)
    || !('openCells' in value) || !Array.isArray(value.openCells) || value.openCells.length < 6 || value.openCells.length > value.size ** 2
    || !('marks' in value) || !Array.isArray(value.marks) || value.marks.length > 1) return null
  const size = value.size
  const connections = 'connections' in value ? parseRuneConnections(value.connections, size) : undefined
  if ('connections' in value && !connections) return null
  if (!value.openCells.every((point: unknown) => isPoint(point, size))
    || new Set(value.openCells.map((point: RunePoint) => point.join(','))).size !== value.openCells.length) return null
  const openCells: RunePoint[] = value.openCells.map((point: RunePoint) => [...point])
  const raw: unknown = value.marks[0]
  let mark: RuneMark | undefined
  if (value.marks.length) {
    if (!raw || typeof raw !== 'object' || !('position' in raw) || !isPoint(raw.position, size) || !('effect' in raw)
      || (raw.effect !== 'glow' && raw.effect !== 'ward' && raw.effect !== 'stable')) return null
    mark = { position: [...raw.position], effect: raw.effect }
    if (!openCells.some(point => same(point, mark!.position))) return null
  }
  let frameMark: RuneFrameMark | undefined
  if ('frameMark' in value) {
    const candidate = value.frameMark
    if (!candidate || typeof candidate !== 'object' || !('position' in candidate) || !isPoint(candidate.position, size)
      || !('frame' in candidate) || !isStoneFrame(candidate.frame)
      || Boolean(mark && same(mark.position, candidate.position))) return null
    frameMark = { position: [...candidate.position], frame: candidate.frame }
    if (!openCells.some(point => same(point, frameMark!.position))) return null
  }
  if (!('ornament' in value)) return null
  let ornament: RuneOrnamentMark | null = null
  if (value.ornament !== null) {
    const candidate = value.ornament
    if (size !== 4 || !candidate || typeof candidate !== 'object' || !('kind' in candidate) || !isStoneOrnament(candidate.kind)
      || !('position' in candidate) || !isPoint(candidate.position, size) || Boolean(mark && same(mark.position, candidate.position))
      || Boolean(frameMark && same(frameMark.position, candidate.position))) return null
    ornament = { kind: candidate.kind, position: [...candidate.position] }
    const position = ornament.position
    if (!openCells.some(point => same(point, position))) return null
  }
  let ornamentExtra: RuneOrnamentMark | undefined
  if ('ornamentExtra' in value && value.ornamentExtra !== undefined) {
    const candidate = value.ornamentExtra
    if (!ornament || size !== 4 || !candidate || typeof candidate !== 'object'
      || !('kind' in candidate) || !isStoneOrnament(candidate.kind) || candidate.kind === ornament.kind
      || !('position' in candidate) || !isPoint(candidate.position, size)) return null
    const position = candidate.position
    if (!openCells.some(point => same(point, position)) || same(position, ornament.position)
      || Boolean(mark && same(mark.position, position)) || Boolean(frameMark && same(frameMark.position, position))) return null
    ornamentExtra = { kind: candidate.kind, position: [...position] }
  }
  let powder: RunePowderMark | null = null
  if ('powder' in value && value.powder != null) {
    const candidate = value.powder
    if (typeof candidate !== 'object' || !('position' in candidate) || !isPoint(candidate.position, size)
      || !('amount' in candidate) || (candidate.amount !== 10 && candidate.amount !== 30 && candidate.amount !== 60 && candidate.amount !== 90)) return null
    const position = candidate.position
    if (!openCells.some(point => same(point, position))
      || Boolean(mark && same(position, mark.position)) || Boolean(frameMark && same(position, frameMark.position))
      || Boolean(ornament && same(position, ornament.position))
      || Boolean(ornamentExtra && same(position, ornamentExtra.position))) return null
    const type = 'type' in candidate ? candidate.type : undefined
    if (type !== undefined && !isGlowType(type)) return null
    powder = { position: [...position], amount: candidate.amount, ...(type !== undefined ? { type } : {}) }
  }
  const optionalPosition = ornamentExtra ? undefined : ornament?.position
  if (connections && (mark || frameMark || ornament || ornamentExtra || powder)) return null
  const solvable = frameMark && mark
    ? size === 4 && openCells.length >= 8 && hasPuzzleSolution(openCells, size, leaderShape, mark, frameMark)
    : openCells.some(anchor => [0, 1, 2, 3].some(turns => {
      const piece = { materialId: 'leader', anchor, turns }
      return canPlaceOpenRune(piece, [], 'leader', leaderShape, openCells, size)
        && (!optionalPosition || !runeCells(piece, 'leader', leaderShape).some(point => same(point, optionalPosition)))
    }))
  return solvable ? { size, openCells, marks: mark ? [mark] : [], ...(frameMark ? { frameMark } : {}), ornament,
    ...(ornamentExtra ? { ornamentExtra } : {}), ...('powder' in value ? { powder } : {}),
    ...(connections ? { connections } : {}) } : null
}

export function upgradeRunePuzzle(value: unknown, leaderShape: RuneLeaderShape, fallbackFrame: StoneFrame = 'classic'): RunePuzzle | null {
  const puzzle = parseRunePuzzle(value, leaderShape)
  if (!puzzle) return null
  if (!puzzle.marks.length) return puzzle
  if (puzzle.frameMark) return puzzle
  if (!isStoneFrame(fallbackFrame)) return null
  if (puzzle.size !== 4) {
    return createRunePuzzle(leaderShape, () => 0)
  }
  const mark = puzzle.marks[0]
  const excluded = [mark.position, ...(puzzle.ornament ? [puzzle.ornament.position] : []),
    ...(puzzle.powder ? [puzzle.powder.position] : [])]
  const positions = Array.from({ length: puzzle.size ** 2 }, (_, index): RunePoint => [index % puzzle.size, Math.floor(index / puzzle.size)])
    .filter(point => !excluded.some(target => same(target, point)))
    .sort((left, right) => Number(!puzzle.openCells.some(point => same(point, left))) - Number(!puzzle.openCells.some(point => same(point, right))))
  const additions = positions.filter(point => !puzzle.openCells.some(open => same(open, point)))
  for (const position of positions) {
    const frameMark: RuneFrameMark = { position, frame: fallbackFrame }
    const openCells = [...puzzle.openCells]
    if (!openCells.some(point => same(point, position))) openCells.push(position)
    if (openCells.length >= 8 && hasPuzzleSolution(openCells, puzzle.size, leaderShape, mark, frameMark)) {
      return { ...puzzle, openCells, frameMark }
    }
    for (const addition of additions) {
      if (!openCells.some(point => same(point, addition))) openCells.push(addition)
      if (openCells.length >= 8 && hasPuzzleSolution(openCells, puzzle.size, leaderShape, mark, frameMark)) {
        return { ...puzzle, openCells, frameMark }
      }
    }
  }
  return null
}

export function parsePuzzlePlacements(value: unknown, materialIds: readonly string[], leaderId: string, leaderShape: RuneLeaderShape, puzzle: RunePuzzle, secondaryId?: string): RunePlacement[] | null {
  if (!Array.isArray(value) || value.length > 3) return null
  const placements: RunePlacement[] = []
  for (const raw of value) {
    if (!raw || typeof raw !== 'object' || !materialIds.includes(raw.materialId)
      || placements.some(piece => piece.materialId === raw.materialId) || !Number.isInteger(raw.turns) || raw.turns < 0 || raw.turns > 3
      || !isPoint(raw.anchor, puzzle.size)) return null
    const piece: RunePlacement = { materialId: raw.materialId, anchor: [raw.anchor[0], raw.anchor[1]], turns: raw.turns }
    if (!canPlaceOpenRune(piece, placements, leaderId, leaderShape, puzzle.openCells, puzzle.size, secondaryId)) return null
    placements.push(piece)
  }
  return placements
}

export function coversRunePoint(placements: RunePlacement[], leaderId: string, leaderShape: RuneLeaderShape, position: RunePoint, secondaryId?: string): boolean {
  return placements.some(piece => runeCells(piece, leaderId, leaderShape, secondaryId).some(point => same(point, position)))
}

export function getCoveredOrnaments(placements: RunePlacement[], leaderId: string, leaderShape: RuneLeaderShape, puzzle: RunePuzzle, secondaryId?: string): RuneOrnamentMark[] {
  return [puzzle.ornament, puzzle.ornamentExtra].filter((mark): mark is RuneOrnamentMark =>
    Boolean(mark && coversRunePoint(placements, leaderId, leaderShape, mark.position, secondaryId)))
}

export function evaluateCraftBoard(placements: RunePlacement[], leaderId: string, leaderShape: RuneLeaderShape, puzzle: RunePuzzle, secondaryId?: string, selectedOrnament?: StoneOrnament): RuneBoard {
  if (puzzle.connections && secondaryId) return {
    version: 9, size: puzzle.size, leaderId, leaderShape, secondaryId, openCells: puzzle.openCells,
    placements, effects: [], paths: [], connections: puzzle.connections,
    ...(puzzle.connections.light ? { ornament: puzzle.connections.light.kind, ornamentStyle: 'light' as const } : {}),
    powderMark: puzzle.connections.powder,
    ...(puzzle.connections.powder ? { powderAmount: puzzle.connections.powder.amount } : {}),
  }
  const mark = puzzle.marks[0]
  const ornament = puzzle.ornament
  const covered = getCoveredOrnaments(placements, leaderId, leaderShape, puzzle, secondaryId)
  const chosen = covered.length === 1 ? covered[0].kind : covered.find(entry => entry.kind === selectedOrnament)?.kind
  if (!mark && secondaryId) return {
    version: 8, size: puzzle.size, leaderId, leaderShape, secondaryId, openCells: puzzle.openCells,
    ornamentMark: ornament, placements, effects: [], paths: [],
    ...(puzzle.ornamentExtra ? { ornamentExtraMark: puzzle.ornamentExtra } : {}),
    ...(chosen ? { ornament: chosen } : {}),
    ...('powder' in puzzle ? { powderMark: puzzle.powder ?? null } : {}),
    ...(puzzle.powder && coversRunePoint(placements, leaderId, leaderShape, puzzle.powder.position, secondaryId) ? { powderAmount: puzzle.powder.amount } : {}),
  }
  if (!mark) throw new Error('재료 블록 정보가 올바르지 않습니다.')
  const version = puzzle.frameMark && secondaryId ? 7 : 6
  return {
    version, size: puzzle.size, leaderId, leaderShape, ...(version === 7 ? { secondaryId, frameMark: puzzle.frameMark } : {}), openCells: puzzle.openCells, mark,
    ornamentMark: ornament, placements, effects: coversRunePoint(placements, leaderId, leaderShape, mark.position, secondaryId) ? [mark.effect] : [], paths: [],
    ...(ornament && coversRunePoint(placements, leaderId, leaderShape, ornament.position, secondaryId) ? { ornament: ornament.kind } : {}),
    ...('powder' in puzzle ? { powderMark: puzzle.powder ?? null } : {}),
    ...(puzzle.powder && coversRunePoint(placements, leaderId, leaderShape, puzzle.powder.position, secondaryId) ? { powderAmount: puzzle.powder.amount } : {}),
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
  if (version === 9) {
    if (!('leaderId' in value) || typeof value.leaderId !== 'string' || !materialIds.includes(value.leaderId)
      || (modifierId !== undefined && value.leaderId !== modifierId)
      || !('secondaryId' in value) || typeof value.secondaryId !== 'string' || !materialIds.includes(value.secondaryId)
      || value.secondaryId === value.leaderId
      || !('leaderShape' in value) || (value.leaderShape !== 'corner' && value.leaderShape !== 'line')) return null
    const puzzle = parseRunePuzzle({
      size: 'size' in value ? value.size : undefined, openCells: 'openCells' in value ? value.openCells : undefined,
      marks: [], ornament: null, connections: 'connections' in value ? value.connections : undefined,
    }, value.leaderShape)
    if (!puzzle?.connections) return null
    const placements = parsePuzzlePlacements(value.placements, materialIds, value.leaderId, value.leaderShape, puzzle, value.secondaryId)
    if (!placements || placements.length !== 3 || !validRuneConnections(puzzle.connections, placements, value.leaderId, value.leaderShape, value.secondaryId)) return null
    return evaluateCraftBoard(placements, value.leaderId, value.leaderShape, puzzle, value.secondaryId)
  }
  if (version === 8) {
    if (!('leaderId' in value) || typeof value.leaderId !== 'string' || !materialIds.includes(value.leaderId)
      || (modifierId !== undefined && value.leaderId !== modifierId)
      || !('secondaryId' in value) || typeof value.secondaryId !== 'string' || !materialIds.includes(value.secondaryId)
      || value.secondaryId === value.leaderId
      || !('leaderShape' in value) || (value.leaderShape !== 'corner' && value.leaderShape !== 'line')) return null
    const puzzle = parseRunePuzzle({
      size: 'size' in value ? value.size : undefined, openCells: 'openCells' in value ? value.openCells : undefined,
      marks: [], ornament: 'ornamentMark' in value ? value.ornamentMark : undefined,
      ...('ornamentExtraMark' in value ? { ornamentExtra: value.ornamentExtraMark } : {}),
      ...('powderMark' in value ? { powder: value.powderMark } : {}),
    }, value.leaderShape)
    if (!puzzle) return null
    const placements = parsePuzzlePlacements(value.placements, materialIds, value.leaderId, value.leaderShape, puzzle, value.secondaryId)
    if (!placements || placements.length !== 3) return null
    const selected = 'ornament' in value && isStoneOrnament(value.ornament) ? value.ornament : undefined
    const covered = getCoveredOrnaments(placements, value.leaderId, value.leaderShape, puzzle, value.secondaryId)
    if (puzzle.ornamentExtra && ((covered.length === 2 && !selected)
      || (selected && !covered.some(mark => mark.kind === selected))
      || ('ornament' in value && !selected))) return null
    const board = evaluateCraftBoard(placements, value.leaderId, value.leaderShape, puzzle, value.secondaryId, selected)
    return 'ornamentStyle' in value && value.ornamentStyle === 'light' && board.ornament
      ? { ...board, ornamentStyle: 'light' } : board
  }
  if (version === 7) {
    if (!('leaderId' in value) || typeof value.leaderId !== 'string' || !materialIds.includes(value.leaderId)
      || (modifierId !== undefined && value.leaderId !== modifierId)
      || !('secondaryId' in value) || typeof value.secondaryId !== 'string' || !materialIds.includes(value.secondaryId)
      || value.secondaryId === value.leaderId
      || !('leaderShape' in value) || (value.leaderShape !== 'corner' && value.leaderShape !== 'line')) return null
    const puzzle = parseRunePuzzle({
      size: 'size' in value ? value.size : undefined, openCells: 'openCells' in value ? value.openCells : undefined,
      marks: ['mark' in value ? value.mark : undefined], frameMark: 'frameMark' in value ? value.frameMark : undefined,
      ornament: 'ornamentMark' in value ? value.ornamentMark : undefined,
      ...('powderMark' in value ? { powder: value.powderMark } : {}),
    }, value.leaderShape)
    if (!puzzle?.frameMark) return null
    const placements = parsePuzzlePlacements(value.placements, materialIds, value.leaderId, value.leaderShape, puzzle, value.secondaryId)
    if (!placements || placements.length !== 3) return null
    const board = evaluateCraftBoard(placements, value.leaderId, value.leaderShape, puzzle, value.secondaryId)
    return board.effects.length === 1 && coversRunePoint(placements, value.leaderId, value.leaderShape, puzzle.frameMark.position, value.secondaryId) ? board : null
  }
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
