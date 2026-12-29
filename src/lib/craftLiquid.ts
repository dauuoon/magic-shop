import type { CraftRatios } from '../data/itemCrafting'
import { getBoardLeaderShape, runeCells } from './runeBoard'
import type { RuneBoard } from './runeBoard'

const SIZE = 112
const CELLS = SIZE * SIZE
const CENTER = (SIZE - 1) / 2
const RADIUS = CENTER - 1

export const MIN_CRAFT_MIX_PERCENTAGE = 10

export function canFinishMix(mixPercentage: number): boolean {
  return Number.isFinite(mixPercentage) && mixPercentage >= MIN_CRAFT_MIX_PERCENTAGE
}

export function formatMixPercentage(mixPercentage: number): string {
  return (Math.floor(mixPercentage * 10) / 10).toFixed(1)
}

export function getMixTenths(mixPercentage: number): number {
  return Math.floor(mixPercentage * 10)
}

export class CraftLiquid {
  private dye = new Float32Array(CELLS * 3)
  private nextDye = new Float32Array(CELLS * 3)
  private advectedDye = new Float32Array(CELLS * 3)
  private sheen = new Float32Array(CELLS)
  private nextSheen = new Float32Array(CELLS)
  private mist = new Float32Array(CELLS)
  private nextMist = new Float32Array(CELLS)
  private advectedMist = new Float32Array(CELLS)
  private initialMist = new Float32Array(CELLS)
  private gold = new Float32Array(CELLS)
  private nextGold = new Float32Array(CELLS)
  private velocity = new Float32Array(CELLS * 2)
  private nextVelocity = new Float32Array(CELLS * 2)
  private active = false
  private measurement: CraftLiquid | null = null
  private initialMixPercentage = 0
  private mixingProgress = 0
  private pendingMixWork = 0
  private frozenMixPercentage: number | null = null
  private mixOffset = 0
  private coastRemaining = 0
  private dyeCorrection = 0.3
  private dyeMotionScale = 1
  private leaderChannel = -1

  constructor(ratios: CraftRatios, board?: RuneBoard, materialIds?: readonly string[], measure = true) {
    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        const px = x / (SIZE - 1)
        const py = y / (SIZE - 1)
        const dx = px - 0.5
        const dy = py - 0.5
        const angle = 0.65 * Math.exp(-(dx * dx + dy * dy) / 0.25)
        const warpedX = 0.5 + dx * Math.cos(angle) - dy * Math.sin(angle)
        const warpedY = 0.5 + dx * Math.sin(angle) + dy * Math.cos(angle)
        const flow = warpedY + 0.075 * Math.sin(warpedX * 4.4 + warpedY * 1.6)
          + 0.02 * Math.sin(warpedX * 8 - warpedY * 3)
        const soft = Math.exp(-(((flow - 0.25) / 0.08) ** 2))
          + Math.exp(-(((flow - 0.5) / 0.085) ** 2))
          + Math.exp(-(((flow - 0.75) / 0.09) ** 2))
        const strands = Math.exp(-(((flow - 0.3) / 0.05) ** 2))
          + Math.exp(-(((flow - 0.55) / 0.05) ** 2))
          + Math.exp(-(((flow - 0.72) / 0.055) ** 2))
        const variation = 0.78 + 0.22 * Math.sin(warpedX * 5 + warpedY * 3) ** 2
        const gentleMist = Math.min(1, (soft * 0.7 + strands * 0.55) * variation)
        const originalAngle = 1.8 * Math.exp(-(dx * dx + dy * dy) / 0.14)
        const originalX = 0.5 + dx * Math.cos(originalAngle) - dy * Math.sin(originalAngle)
        const originalY = 0.5 + dx * Math.sin(originalAngle) + dy * Math.cos(originalAngle)
        const originalFlow = originalY + 0.1 * Math.sin(originalX * 5.2 + originalY * 3)
          + 0.045 * Math.sin(originalX * 13 - originalY * 7)
          + 0.015 * Math.sin(originalX * 25 + originalY * 11)
        const originalSoft = Math.exp(-(((originalFlow - 0.25) / 0.05) ** 2))
          + Math.exp(-(((originalFlow - 0.48) / 0.045) ** 2))
          + Math.exp(-(((originalFlow - 0.72) / 0.065) ** 2))
        const originalStrands = Math.exp(-(((originalFlow - 0.29) / 0.018) ** 2))
          + Math.exp(-(((originalFlow - 0.52) / 0.018) ** 2))
          + Math.exp(-(((originalFlow - 0.68) / 0.02) ** 2))
          + Math.exp(-(((originalFlow - 0.83) / 0.025) ** 2))
        const originalVariation = 0.55 + 0.45 * Math.sin(originalX * 7.5 + originalY * 5) ** 2
        const originalMist = Math.min(1, (originalSoft * 0.7 + originalStrands * 0.55) * originalVariation)
        const blend = Math.max(0, Math.min(1, (Math.hypot(dx, dy) - 0.18) / 0.14))
        const outerWeight = blend * blend * (3 - 2 * blend)
        this.mist[y * SIZE + x] = gentleMist * (1 - outerWeight) + originalMist * outerWeight
      }
    }
    this.initialMist.set(this.mist)
    if (board && materialIds) {
      this.dyeMotionScale = 0.55
      this.leaderChannel = board.leaderId
        ? materialIds.indexOf(board.leaderId)
        : ratios.indexOf(Math.max(...ratios))
      this.initializeBoard(ratios, board, materialIds)
      if (measure) {
        this.measurement = new CraftLiquid([100 / 3, 100 / 3, 100 / 3], board, materialIds, false)
        // The score retains the original flow; only the visible pigments move more slowly.
        this.measurement.dyeMotionScale = 1
        this.initialMixPercentage = this.measurement.getMixPercentage()
      }
      return
    }
    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        const angle = (Math.atan2(y - CENTER, x - CENTER) + Math.PI) / (Math.PI * 2)
        const index = angle < ratios[0] / 100 ? 0 : angle < (ratios[0] + ratios[1]) / 100 ? 1 : 2
        const cell = y * SIZE + x
        this.dye[cell * 3 + index] = 1
        const start = index === 0 ? 0 : index === 1 ? ratios[0] / 100 : (ratios[0] + ratios[1]) / 100
        const position = Math.max(0, Math.min(1, (angle - start) / (ratios[index] / 100 || 1)))
        this.sheen[cell] = 0.58 * Math.sin(Math.PI * position) ** 2
      }
    }
  }

  private initializeBoard(ratios: CraftRatios, board: RuneBoard, materialIds: readonly string[]) {
    const leaderShape = getBoardLeaderShape(board)
    const occupied = board.placements.flatMap(piece => runeCells(piece, board.leaderId, leaderShape, board.secondaryId))
    const offset = board.version === 2 ? [0, 1].map(axis =>
      (board.size - 1 - Math.min(...occupied.map(point => point[axis])) - Math.max(...occupied.map(point => point[axis]))) / 2) : [0, 0]
    const coordinate = (value: number, axis: number) => (0.1 + 0.8 * (value + offset[axis] + 0.5) / board.size) * (SIZE - 1)
    const pigments = materialIds.map(id => {
      const piece = board.placements.find(entry => entry.materialId === id)
      if (!piece) throw new Error(`배치된 재료를 찾을 수 없습니다: ${id}`)
      return runeCells(piece, board.leaderId, leaderShape, board.secondaryId).map(([x, y]) => [coordinate(x, 0), coordinate(y, 1)])
    })
    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        const cell = y * SIZE + x
        for (let i = 0; i < 3; i += 1) {
          this.dye[cell * 3 + i] = ratios[i] / pigments[i].length * pigments[i].reduce((sum, [px, py]) =>
            sum + Math.exp(-((x - px) ** 2 + (y - py) ** 2) / (SIZE * SIZE * 0.025)), 0) + 0.00001
        }
        for (const { start, end } of board.paths) {
          const sx = coordinate(start[0], 0)
          const sy = coordinate(start[1], 1)
          const ex = coordinate(end[0], 0)
          const ey = coordinate(end[1], 1)
          const dx = ex - sx, dy = ey - sy
          const t = Math.max(0, Math.min(1, ((x - sx) * dx + (y - sy) * dy) / (dx * dx + dy * dy)))
          this.gold[cell] = Math.max(this.gold[cell], Math.exp(-((x - sx - t * dx) ** 2 + (y - sy - t * dy) ** 2) / 3) * Math.sin(Math.PI * (0.13 + 0.74 * t)) * 0.8)
        }
      }
    }
    // Balance the visible circular surface while preserving each block's spatial influence.
    for (let iteration = 0; iteration < 40; iteration += 1) {
      const totals = [0, 0, 0]
      let count = 0
      for (let y = 0; y < SIZE; y += 1) for (let x = 0; x < SIZE; x += 1) {
        const index = (y * SIZE + x) * 3
        const sum = this.dye[index] + this.dye[index + 1] + this.dye[index + 2]
        for (let i = 0; i < 3; i += 1) this.dye[index + i] /= sum
        if (Math.hypot(x - CENTER, y - CENTER) <= RADIUS) {
          for (let i = 0; i < 3; i += 1) totals[i] += this.dye[index + i]
          count += 1
        }
      }
      for (let cell = 0; cell < CELLS; cell += 1) for (let i = 0; i < 3; i += 1) this.dye[cell * 3 + i] *= ratios[i] / 100 * count / totals[i]
    }
    for (let cell = 0; cell < CELLS; cell += 1) {
      const index = cell * 3
      const sum = this.dye[index] + this.dye[index + 1] + this.dye[index + 2]
      for (let i = 0; i < 3; i += 1) this.dye[index + i] /= sum
    }
  }

  getMixPercentage(): number {
    if (this.frozenMixPercentage !== null) return this.frozenMixPercentage
    if (this.measurement) {
      // Board pigments overlap initially; measure progress from that baseline to a uniform mixture.
      const range = 100 - this.initialMixPercentage
      return range > 0
        ? Math.max(this.mixingProgress, Math.min(100, (this.measurement.getMixPercentage() - this.initialMixPercentage) / range * 100))
        : this.mixingProgress
    }
    let count = 0
    let first = 0
    let second = 0
    let third = 0
    let squares = 0
    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        if (Math.hypot(x - CENTER, y - CENTER) > RADIUS) continue
        const index = (y * SIZE + x) * 3
        const a = this.dye[index]
        const b = this.dye[index + 1]
        const c = this.dye[index + 2]
        first += a
        second += b
        third += c
        squares += a * a + b * b + c * c
        count += 1
      }
    }
    // Normalize local blending by the maximum possible at the current overall composition.
    const diversity = 1 - (first / count) ** 2 - (second / count) ** 2 - (third / count) ** 2
    if (diversity <= 1e-10) return 0
    return Math.max(0, Math.min(100, (1 - squares / count) / diversity * 100 + this.mixOffset))
  }

  private sample(field: Float32Array, channels: number, x: number, y: number, channel: number): number {
    const dx = x - CENTER
    const dy = y - CENTER
    const distance = Math.hypot(dx, dy)
    if (distance > RADIUS - 2) {
      x = CENTER + dx / distance * (RADIUS - 2)
      y = CENTER + dy / distance * (RADIUS - 2)
    }
    const x0 = Math.floor(x)
    const y0 = Math.floor(y)
    const x1 = Math.min(SIZE - 1, x0 + 1)
    const y1 = Math.min(SIZE - 1, y0 + 1)
    const fx = x - x0
    const fy = y - y0
    const top = field[(y0 * SIZE + x0) * channels + channel] * (1 - fx) + field[(y0 * SIZE + x1) * channels + channel] * fx
    const bottom = field[(y1 * SIZE + x0) * channels + channel] * (1 - fx) + field[(y1 * SIZE + x1) * channels + channel] * fx
    return top * (1 - fy) + bottom * fy
  }

  stir(fromX: number, fromY: number, toX: number, toY: number, elapsed: number, response: number) {
    const dx = toX - fromX
    const dy = toY - fromY
    const distance = Math.hypot(dx, dy)
    if (distance < 0.0001) return
    if (this.frozenMixPercentage !== null) {
      const frozenMix = this.frozenMixPercentage
      this.frozenMixPercentage = null
      if (!this.measurement) this.mixOffset += frozenMix - this.getMixPercentage()
    }
    this.coastRemaining = 0
    const speed = Math.min(1.6, distance / Math.max(0.008, elapsed)) * response
    if (this.measurement) {
      this.measurement.stir(fromX, fromY, toX, toY, elapsed, response)
      this.pendingMixWork += distance * (0.4 + speed) * 3
    }
    const targetX = dx / distance * speed * SIZE
    const targetY = dy / distance * speed * SIZE
    const steps = Math.max(1, Math.ceil(distance * SIZE / 5))
    const radius = SIZE * 0.085
    const directionX = dx / distance
    const directionY = dy / distance
    for (let step = 1; step <= steps; step += 1) {
      const px = (fromX + dx * step / steps) * (SIZE - 1)
      const py = (fromY + dy * step / steps) * (SIZE - 1)
      const minX = Math.max(0, Math.floor(px - radius * 2))
      const maxX = Math.min(SIZE - 1, Math.ceil(px + radius * 2))
      const minY = Math.max(0, Math.floor(py - radius * 2))
      const maxY = Math.min(SIZE - 1, Math.ceil(py + radius * 2))
      for (let y = minY; y <= maxY; y += 1) {
        for (let x = minX; x <= maxX; x += 1) {
          if (Math.hypot(x - CENTER, y - CENTER) > RADIUS) continue
          const along = (x - px) * directionX + (y - py) * directionY
          const across = (x - px) * directionY - (y - py) * directionX
          const d2 = (along / (radius * 1.5)) ** 2 + (across / radius) ** 2
          const influence = Math.exp(-d2 * 1.5) * 0.18
          const index = (y * SIZE + x) * 2
          this.velocity[index] += (targetX - this.velocity[index]) * influence
          this.velocity[index + 1] += (targetY - this.velocity[index + 1]) * influence
        }
      }
    }
    this.active = true
  }

  stop() {
    this.measurement?.stop()
    this.velocity.fill(0)
    this.nextVelocity.fill(0)
    this.active = false
    this.pendingMixWork = 0
    this.coastRemaining = 0
  }

  release() {
    this.frozenMixPercentage = this.getMixPercentage()
    this.measurement?.stop()
    this.pendingMixWork = 0
    this.coastRemaining = this.active ? 0.6 : 0
  }

  coast(seconds: number, damping: number): boolean {
    if (seconds <= 0 || this.coastRemaining <= 0) return false
    const dt = Math.min(seconds, this.coastRemaining, 0.04)
    this.coastRemaining -= dt
    const moved = this.step(dt, damping + 5)
    if (!moved || !this.active || this.coastRemaining <= 0) this.stop()
    return moved
  }

  step(seconds: number, damping: number): boolean {
    this.measurement?.step(seconds, damping)
    if (!this.active || seconds <= 0) return false
    const dt = Math.min(seconds, 0.04)
    const decay = Math.exp(-damping * dt)
    let maxSpeed = 0
    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        const cell = y * SIZE + x
        if (Math.hypot(x - CENTER, y - CENTER) > RADIUS) continue
        const vx = this.velocity[cell * 2]
        const vy = this.velocity[cell * 2 + 1]
        const sourceX = x - vx * dt
        const sourceY = y - vy * dt
        for (let channel = 0; channel < 3; channel += 1) {
          this.advectedDye[cell * 3 + channel] = this.sample(this.dye, 3,
            x - vx * dt * this.dyeMotionScale, y - vy * dt * this.dyeMotionScale, channel)
        }
        this.nextSheen[cell] = this.sample(this.sheen, 1, sourceX, sourceY, 0)
        this.advectedMist[cell] = this.sample(this.mist, 1, sourceX, sourceY, 0)
        this.nextGold[cell] = this.sample(this.gold, 1, sourceX, sourceY, 0)
        let nextX = this.sample(this.velocity, 2, sourceX, sourceY, 0) * decay
        let nextY = this.sample(this.velocity, 2, sourceX, sourceY, 1) * decay
        const radialX = (x - CENTER) / RADIUS
        const radialY = (y - CENTER) / RADIUS
        const outward = nextX * radialX + nextY * radialY
        if (Math.hypot(radialX, radialY) > 0.94 && outward > 0) {
          nextX -= outward * radialX
          nextY -= outward * radialY
        }
        this.nextVelocity[cell * 2] = nextX
        this.nextVelocity[cell * 2 + 1] = nextY
        maxSpeed = Math.max(maxSpeed, Math.hypot(nextX, nextY))
      }
    }
    // Partially correct interpolation diffusion while keeping each cell's dye bounded.
    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        if (Math.hypot(x - CENTER, y - CENTER) > RADIUS) continue
        const cell = y * SIZE + x
        const vx = this.velocity[cell * 2]
        const vy = this.velocity[cell * 2 + 1]
        const reverseMist = this.sample(this.advectedMist, 1, x + vx * dt, y + vy * dt, 0)
        const movedMist = Math.max(0, Math.min(1, this.advectedMist[cell] + 0.3 * (this.mist[cell] - reverseMist)))
        // Slowly replenish wisps lost to interpolation while the liquid is moving.
        this.nextMist[cell] = movedMist + (this.initialMist[cell] - movedMist) * dt * 0.28
        let total = 0
        for (let channel = 0; channel < 3; channel += 1) {
          const index = cell * 3 + channel
          const reverse = this.sample(this.advectedDye, 3,
            x + vx * dt * this.dyeMotionScale, y + vy * dt * this.dyeMotionScale, channel)
          const corrected = this.advectedDye[index] + this.dyeCorrection * (this.dye[index] - reverse)
          this.nextDye[index] = Math.max(0, Math.min(1, corrected))
          total += this.nextDye[index]
        }
        if (total > 0) {
          for (let channel = 0; channel < 3; channel += 1) this.nextDye[cell * 3 + channel] /= total
        } else {
          for (let channel = 0; channel < 3; channel += 1) this.nextDye[cell * 3 + channel] = this.advectedDye[cell * 3 + channel]
        }
      }
    }
    ;[this.dye, this.nextDye] = [this.nextDye, this.dye]
    ;[this.sheen, this.nextSheen] = [this.nextSheen, this.sheen]
    ;[this.mist, this.nextMist] = [this.nextMist, this.mist]
    ;[this.gold, this.nextGold] = [this.nextGold, this.gold]
    ;[this.velocity, this.nextVelocity] = [this.nextVelocity, this.velocity]
    if (this.measurement) {
      const currentMix = this.getMixPercentage()
      this.mixingProgress = Math.min(100, currentMix + this.pendingMixWork * (1 - currentMix / 100))
      this.pendingMixWork = 0
    }
    this.active = maxSpeed > 0.08
    return true
  }

  getMixAt(x: number, y: number): number {
    let strongest = 0
    for (let channel = 0; channel < 3; channel += 1) {
      strongest = Math.max(strongest, this.sample(this.dye, 3, x * (SIZE - 1), y * (SIZE - 1), channel))
    }
    return Math.max(0, Math.min(1, (1 - strongest) * 1.5))
  }

  getVelocityAt(x: number, y: number): [number, number] {
    if (!this.active) return [0, 0]
    return [
      this.sample(this.velocity, 2, x * (SIZE - 1), y * (SIZE - 1), 0) / (SIZE - 1),
      this.sample(this.velocity, 2, x * (SIZE - 1), y * (SIZE - 1), 1) / (SIZE - 1),
    ]
  }

  renderWithSheen(source: Uint8ClampedArray, output: Uint8ClampedArray) {
    for (let cell = 0; cell < CELLS; cell += 1) {
      const x = cell % SIZE
      const y = Math.floor(cell / SIZE)
      const nearEdge = Math.hypot(x - CENTER, y - CENTER) > RADIUS - 2
      const sheenAmount = nearEdge
        ? this.sample(this.sheen, 1, x, y, 0)
        : this.sheen[cell]
      let strongest = 0
      for (let channel = 0; channel < 3; channel += 1) {
        strongest = Math.max(strongest, nearEdge
          ? this.sample(this.dye, 3, x, y, channel)
          : this.dye[cell * 3 + channel])
      }
      const blending = Math.max(0, Math.min(1, (1 - strongest) * 1.5))
      const offset = cell * 4
      const brightest = Math.max(source[offset], source[offset + 1], source[offset + 2])
      const brightness = Math.min(1 + sheenAmount * (1 - 0.8 * blending) * 0.32, brightest > 0 ? 255 / brightest : 1)
      for (let channel = 0; channel < 3; channel += 1) {
        const index = offset + channel
        output[index] = source[index] * brightness
      }
      output[offset + 3] = source[offset + 3]
    }
  }

  renderWithMist(pixels: Uint8ClampedArray) {
    for (let cell = 0; cell < CELLS; cell += 1) {
      const x = cell % SIZE
      const y = Math.floor(cell / SIZE)
      const mist = Math.hypot(x - CENTER, y - CENTER) > RADIUS - 2
        ? this.sample(this.mist, 1, x, y, 0)
        : this.mist[cell]
      const strength = mist * 0.35
      for (let channel = 0; channel < 3; channel += 1) {
        const index = cell * 4 + channel
        pixels[index] += (255 - pixels[index]) * strength
      }
    }
  }

  render(pixels: Uint8ClampedArray, colors: readonly (readonly number[])[]) {
    const leaderBoost = 1 + 1.5 * Math.min(1, this.mixingProgress / 10)
    for (let cell = 0; cell < CELLS; cell += 1) {
      const x = cell % SIZE
      const y = Math.floor(cell / SIZE)
      const nearEdge = Math.hypot(x - CENTER, y - CENTER) > RADIUS - 2
      let first = nearEdge ? this.sample(this.dye, 3, x, y, 0) : this.dye[cell * 3]
      let second = nearEdge ? this.sample(this.dye, 3, x, y, 1) : this.dye[cell * 3 + 1]
      let third = nearEdge ? this.sample(this.dye, 3, x, y, 2) : this.dye[cell * 3 + 2]
      if (this.leaderChannel >= 0 && this.leaderChannel < 3 && leaderBoost > 1) {
        if (this.leaderChannel === 0) first *= leaderBoost
        else if (this.leaderChannel === 1) second *= leaderBoost
        else third *= leaderBoost
        const total = first + second + third
        if (total > 0) {
          first /= total
          second /= total
          third /= total
        }
      }
      for (let channel = 0; channel < 3; channel += 1) {
        const base = first * colors[0][channel]
          + second * colors[1][channel]
          + third * colors[2][channel]
        const gold = nearEdge ? this.sample(this.gold, 1, x, y, 0) : this.gold[cell]
        pixels[cell * 4 + channel] = base * (1 - gold) + [255, 221, 152][channel] * gold
      }
      pixels[cell * 4 + 3] = 255
    }
  }
}

export const CRAFT_LIQUID_SIZE = SIZE
