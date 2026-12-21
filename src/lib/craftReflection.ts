import { CRAFT_LIQUID_SIZE } from './craftLiquid'
import type { CraftLiquid } from './craftLiquid'

type ReflectionSample = {
  x: number
  y: number
  vx: number
  vy: number
  contrast: number
  color: [number, number, number]
}

export function getStirReflectionStrength(elapsedMs: number): number {
  return Math.exp(-Math.max(0, elapsedMs) / 550)
}

export function getGoalApproachStrength(mixTenths: number, targetTenths: number, halfWidth: number): number {
  const distance = Math.max(0, Math.abs(targetTenths - mixTenths) - halfWidth)
  return Math.max(0, 1 - distance / 200)
}

export function getRibbonReflections(
  liquid: Pick<CraftLiquid, 'getVelocityAt'>,
  pixels: Uint8ClampedArray,
  particles: readonly { x: number; y: number }[],
): ReflectionSample[] {
  const size = CRAFT_LIQUID_SIZE
  const samples: ReflectionSample[] = []
  for (const { x: nx, y: ny } of particles) {
    if (Math.hypot(nx - 0.5, ny - 0.5) > 0.46) continue
    const x = Math.max(3, Math.min(size - 4, Math.round(nx * (size - 1))))
    const y = Math.max(3, Math.min(size - 4, Math.round(ny * (size - 1))))
    const index = (y * size + x) * 4
    const right = index + 4 * 3
    const below = index + size * 4 * 3
    let difference = 0
    for (let channel = 0; channel < 3; channel += 1) {
      difference += Math.abs(pixels[index + channel] - pixels[right + channel])
      difference += Math.abs(pixels[index + channel] - pixels[below + channel])
    }
    const contrast = Math.min(1, difference / 180)
    if (contrast < 0.08) continue
    const [vx, vy] = liquid.getVelocityAt(nx, ny)
    if (Math.hypot(vx, vy) < 0.015) continue
    samples.push({ x: nx, y: ny, vx, vy, contrast, color: [pixels[index], pixels[index + 1], pixels[index + 2]] })
  }
  return samples
}
