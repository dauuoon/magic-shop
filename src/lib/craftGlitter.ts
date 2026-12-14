import type { CraftLiquid } from './craftLiquid'

export type GlitterParticle = {
  x: number
  y: number
  size: number
  phase: number
}

export function createGlitterParticles(count = 360): GlitterParticle[] {
  const fraction = (value: number) => value - Math.floor(value)
  const noise = (value: number) => fraction(Math.sin(value * 127.1 + 311.7) * 43758.5453)
  return Array.from({ length: count }, (_, index) => {
    const angle = noise(index) * Math.PI * 2
    const distance = Math.sqrt(noise(index + count)) * 0.47
    return {
      x: 0.5 + Math.cos(angle) * distance,
      y: 0.5 + Math.sin(angle) * distance,
      size: 0.5 + fraction(index * 0.61803398875),
      phase: fraction(index * 0.754877666) * Math.PI * 2,
    }
  })
}

export function moveGlitterParticle(particle: GlitterParticle, liquid: CraftLiquid, seconds: number): void {
  const [vx, vy] = liquid.getVelocityAt(particle.x, particle.y)
  const x = particle.x + vx * seconds
  const y = particle.y + vy * seconds
  const dx = x - 0.5
  const dy = y - 0.5
  const distance = Math.hypot(dx, dy)
  const scale = distance > 0.48 ? 0.48 / distance : 1
  particle.x = 0.5 + dx * scale
  particle.y = 0.5 + dy * scale
}
