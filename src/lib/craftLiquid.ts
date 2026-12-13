import type { CraftRatios } from '../data/itemCrafting'

const SIZE = 112
const CELLS = SIZE * SIZE
const CENTER = (SIZE - 1) / 2
const RADIUS = CENTER - 1

export class CraftLiquid {
  private dye = new Float32Array(CELLS * 3)
  private nextDye = new Float32Array(CELLS * 3)
  private velocity = new Float32Array(CELLS * 2)
  private nextVelocity = new Float32Array(CELLS * 2)
  private active = false

  constructor(ratios: CraftRatios) {
    for (let y = 0; y < SIZE; y += 1) {
      for (let x = 0; x < SIZE; x += 1) {
        const angle = (Math.atan2(y - CENTER, x - CENTER) + Math.PI) / (Math.PI * 2)
        const index = angle < ratios[0] / 100 ? 0 : angle < (ratios[0] + ratios[1]) / 100 ? 1 : 2
        this.dye[(y * SIZE + x) * 3 + index] = 1
      }
    }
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
    const radius = SIZE * 0.105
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
          const d2 = ((x - px) ** 2 + (y - py) ** 2) / (radius * radius)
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
          this.nextDye[cell * 3 + channel] = this.sample(this.dye, 3, sourceX, sourceY, channel)
        }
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
    ;[this.dye, this.nextDye] = [this.nextDye, this.dye]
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

  render(pixels: Uint8ClampedArray, colors: readonly (readonly number[])[]) {
    for (let cell = 0; cell < CELLS; cell += 1) {
      for (let channel = 0; channel < 3; channel += 1) {
        pixels[cell * 4 + channel] = this.dye[cell * 3] * colors[0][channel]
          + this.dye[cell * 3 + 1] * colors[1][channel]
          + this.dye[cell * 3 + 2] * colors[2][channel]
      }
      pixels[cell * 4 + 3] = 255
    }
  }
}

export const CRAFT_LIQUID_SIZE = SIZE
