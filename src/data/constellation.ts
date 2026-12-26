import type { RegionDropTableEntry } from '../types/game'
import type { ExplorationResult } from './gameDay'

export const CONSTELLATION_SIZE = 4
export const CONSTELLATION_LENGTH = 4

export type ExplorationRewardPlan = {
  result: ExplorationResult
  expByStep: number[]
  goldByStep: number[]
  manaByStep: number[]
  items: Array<ExplorationResult['itemRewards'][number] & { countsByStep: number[] }>
}

export type ConstellationEventSnapshot = {
  used: number
  rewardPlan: ExplorationRewardPlan
  spiritPlan: { spiritCount: number; spiritStepTemplateByIndex: Record<number, { templateId: string; gameKey: string }> }
  eventHistory: Array<'spirit' | 'regional' | 'treasure' | 'merchant' | 'empty'>
  merchantEncountered: boolean
}

export function createConstellationBoard(drops: readonly RegionDropTableEntry[], random = Math.random): string[] {
  const choices = drops.filter(drop => Number.isFinite(drop.weight) && drop.weight > 0)
  if (new Set(choices.map(drop => drop.itemId)).size < 2) throw new Error('재료 잇기에 사용할 지역 재료가 부족합니다.')

  const paths: number[][] = []
  const occupied = new Set<number>()
  const neighbors = (cell: number) => [cell - 4, cell + 4, cell - 1, cell + 1]
    .filter(next => next >= 0 && next < 16
      && Math.abs(Math.floor(cell / 4) - Math.floor(next / 4)) + Math.abs(cell % 4 - next % 4) === 1)
  const cover = (): boolean => {
    if (occupied.size === 16) return true
    const first = Array.from({ length: 16 }, (_, index) => index).find(index => !occupied.has(index))!
    const candidates: number[][] = []
    const extend = (path: number[]) => {
      if (path.length === CONSTELLATION_LENGTH) {
        candidates.push(path)
        return
      }
      for (const next of neighbors(path[path.length - 1])) {
        if (!occupied.has(next) && !path.includes(next)) extend([...path, next])
      }
    }
    extend([first])
    for (let i = candidates.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1))
      ;[candidates[i], candidates[j]] = [candidates[j], candidates[i]]
    }
    for (const path of candidates) {
      path.forEach(cell => occupied.add(cell))
      paths.push(path)
      if (cover()) return true
      paths.pop()
      path.forEach(cell => occupied.delete(cell))
    }
    return false
  }
  if (!cover()) throw new Error('재료 잇기 판을 만들지 못했습니다.')

  const board = Array<string>(16)
  let available = [...choices]
  for (const path of paths) {
    if (!available.length) available = [...choices]
    const total = available.reduce((sum, drop) => sum + drop.weight, 0)
    if (!Number.isFinite(total)) throw new Error('지역 재료 가중치가 올바르지 않습니다.')
    let roll = random() * total
    let selected = available.length - 1
    for (let i = 0; i < available.length; i += 1) {
      roll -= available[i].weight
      if (roll < 0) {
        selected = i
        break
      }
    }
    const [drop] = available.splice(selected, 1)
    path.forEach(cell => { board[cell] = drop.itemId })
  }
  return board
}

export function updateConstellationPath(path: readonly number[], cell: number, board?: readonly string[]): number[] {
  if (!Number.isInteger(cell) || cell < 0 || cell >= CONSTELLATION_SIZE ** 2) return [...path]
  if (!path.length) return [cell]
  if (path.length > 1 && path[path.length - 2] === cell) return path.slice(0, -1)
  if (board && (!board[cell] || board[cell] !== board[path[0]])) return [...path]
  const last = path[path.length - 1]
  const distance = Math.abs(Math.floor(last / CONSTELLATION_SIZE) - Math.floor(cell / CONSTELLATION_SIZE))
    + Math.abs(last % CONSTELLATION_SIZE - cell % CONSTELLATION_SIZE)
  if (path.length >= CONSTELLATION_LENGTH || distance !== 1 || path.includes(cell)) return [...path]
  return [...path, cell]
}

export function isConstellationPath(path: readonly number[], board?: readonly string[]): boolean {
  if (path.length !== CONSTELLATION_LENGTH) return false
  let valid: number[] = []
  for (const cell of path) {
    valid = updateConstellationPath(valid, cell, board)
  }
  return valid.length === path.length && valid.every((cell, index) => cell === path[index])
}
