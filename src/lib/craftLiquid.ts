import type { CraftRatios } from '../data/itemCrafting'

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
  private velocity = new Float32Array(CELLS * 2)
  private nextVelocity = new Float32Array(CELLS * 2)
  private active = false

  constructor(ratios: CraftRatios) {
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

  getMixPercentage(): number {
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
    return Math.max(0, Math.min(100, (1 - squares / count) / diversity * 100))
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
    const speed = Math.min(1.6, distance / Math.max(0.008, elapsed)) * response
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

  step(seconds: number, damping: number): boolean {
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
          this.advectedDye[cell * 3 + channel] = this.sample(this.dye, 3, sourceX, sourceY, channel)
        }
        this.nextSheen[cell] = this.sample(this.sheen, 1, sourceX, sourceY, 0)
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
        let total = 0
        for (let channel = 0; channel < 3; channel += 1) {
          const index = cell * 3 + channel
          const reverse = this.sample(this.advectedDye, 3, x + vx * dt, y + vy * dt, channel)
          const corrected = this.advectedDye[index] + 0.3 * (this.dye[index] - reverse)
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
    ;[this.velocity, this.nextVelocity] = [this.nextVelocity, this.velocity]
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

  render(pixels: Uint8ClampedArray, colors: readonly (readonly number[])[]) {
    for (let cell = 0; cell < CELLS; cell += 1) {
      const x = cell % SIZE
      const y = Math.floor(cell / SIZE)
      const nearEdge = Math.hypot(x - CENTER, y - CENTER) > RADIUS - 2
      const first = nearEdge ? this.sample(this.dye, 3, x, y, 0) : this.dye[cell * 3]
      const second = nearEdge ? this.sample(this.dye, 3, x, y, 1) : this.dye[cell * 3 + 1]
      const third = nearEdge ? this.sample(this.dye, 3, x, y, 2) : this.dye[cell * 3 + 2]
      for (let channel = 0; channel < 3; channel += 1) {
        pixels[cell * 4 + channel] = first * colors[0][channel]
          + second * colors[1][channel]
          + third * colors[2][channel]
      }
      pixels[cell * 4 + 3] = 255
    }
  }
}

export const CRAFT_LIQUID_SIZE = SIZE
