export type CraftRipple = {
  x: number
  y: number
  age: number
  strength: number
}

export function getRippleFrame(ripple: CraftRipple, soilRatio: number, windRatio: number) {
  const duration = 1.1 + (windRatio - soilRatio) * 0.003
  const progress = Math.min(1, ripple.age / duration)
  const fadeIn = Math.min(1, progress / 0.12)
  const opacity = ripple.strength * fadeIn * (1 - progress) ** 2
  return {
    progress,
    radius: 0.025 + progress * (0.25 + windRatio * 0.0007),
    opacity,
  }
}
