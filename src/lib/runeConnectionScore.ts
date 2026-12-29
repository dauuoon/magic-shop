import { getRuneContacts, RUNE_SHAPES, runeCells } from './runeBoard'
import type { RuneLeaderShape, RunePlacement, RunePoint } from './runeBoard'

const cellsTouch = (first: RunePoint[], second: RunePoint[]) =>
  first.some(([x, y]) => second.some(([otherX, otherY]) =>
    Math.abs(x - otherX) + Math.abs(y - otherY) === 1))

export function getNewRuneConnections(
  placements: RunePlacement[], piece: RunePlacement, leaderId: string, leaderShape: RuneLeaderShape, secondaryId?: string,
): string[] {
  const previous = placements.find(entry => entry.materialId === piece.materialId)
  const cells = runeCells(piece, leaderId, leaderShape, secondaryId)
  const previousCells = previous && runeCells(previous, leaderId, leaderShape, secondaryId)
  return placements.filter(entry => entry.materialId !== piece.materialId).filter(entry => {
    const otherCells = runeCells(entry, leaderId, leaderShape, secondaryId)
    return cellsTouch(cells, otherCells) && (!previousCells || !cellsTouch(previousCells, otherCells))
  }).map(entry => entry.materialId)
}

/** Returns the connection score for the pieces currently on the board. */
export function getRuneConnectionScore(board: unknown): 0 | 1 | 2 {
  if (!board || typeof board !== 'object' || !('placements' in board)
    || !Array.isArray(board.placements) || board.placements.length < 1 || board.placements.length > 3
    || !('size' in board) || !Number.isSafeInteger(board.size) || (board.size as number) < 1) return 0

  const version = 'version' in board ? board.version : undefined
  if (version !== undefined && version !== 2 && version !== 3 && version !== 4 && version !== 5 && version !== 6 && version !== 7 && version !== 8 && version !== 9) return 0
  const leaderId = version === undefined ? undefined : 'leaderId' in board ? board.leaderId : undefined
  if (version !== undefined && (typeof leaderId !== 'string' || !leaderId)) return 0
  const secondaryId = (version === 7 || version === 8 || version === 9) && 'secondaryId' in board ? board.secondaryId : undefined
  if ((version === 7 || version === 8 || version === 9) && (typeof secondaryId !== 'string' || !secondaryId || secondaryId === leaderId)) return 0
  const leaderShape = version === 4 || version === 5 || version === 6 || version === 7 || version === 8 || version === 9 ? ('leaderShape' in board ? board.leaderShape : undefined) : 'corner'
  if (leaderShape !== 'corner' && leaderShape !== 'line') return 0

  const ids = new Set<string>()
  const occupied = new Set<string>()
  const pieces: RunePoint[][] = []
  for (const raw of board.placements) {
    if (!raw || typeof raw !== 'object' || typeof raw.materialId !== 'string' || !raw.materialId
      || ids.has(raw.materialId) || !Number.isInteger(raw.turns) || raw.turns < 0 || raw.turns > 3
      || !Array.isArray(raw.anchor) || raw.anchor.length !== 2 || !raw.anchor.every(Number.isSafeInteger)
      || (!leaderId && raw.materialId in RUNE_SHAPES && !Object.prototype.hasOwnProperty.call(RUNE_SHAPES, raw.materialId))) return 0
    ids.add(raw.materialId)
    const placement: RunePlacement = { materialId: raw.materialId, anchor: [raw.anchor[0], raw.anchor[1]], turns: raw.turns }
    const cells = runeCells(placement, leaderId as string | undefined, leaderShape as RuneLeaderShape, secondaryId as string | undefined)
    for (const [x, y] of cells) {
      const key = `${x},${y}`
      if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y) || x < 0 || y < 0
        || x >= (board.size as number) || y >= (board.size as number) || occupied.has(key)) return 0
      occupied.add(key)
    }
    pieces.push(cells)
  }
  if (leaderId && pieces.length === 3 && (!ids.has(leaderId as string) || (secondaryId && !ids.has(secondaryId as string)))) return 0

  if (version === 9 && typeof leaderId === 'string') {
    const contacts = getRuneContacts(board.placements as RunePlacement[], leaderId, leaderShape, secondaryId as string | undefined)
    return contacts.corners.length ? 2 : contacts.pairs.length ? 1 : 0
  }
  let edges = 0
  for (let i = 0; i < pieces.length; i += 1) {
    for (let j = i + 1; j < pieces.length; j += 1) {
      if (cellsTouch(pieces[i], pieces[j])) edges += 1
    }
  }
  return edges >= 2 ? 2 : edges === 1 ? 1 : 0
}
