export type CrystalPoint = [number, number]

// Seeds above the 32-bit range identify the newer cut while preserving older saved stones.
export const FACETED_CRYSTAL_SEED_OFFSET = 0x100000000
export const isFacetedCrystalSeed = (seed: number) => seed >= FACETED_CRYSTAL_SEED_OFFSET
export const isCrystalSeed = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < FACETED_CRYSTAL_SEED_OFFSET * 2

export function createCrystalSeed(): number {
  return FACETED_CRYSTAL_SEED_OFFSET + Math.floor(Math.random() * FACETED_CRYSTAL_SEED_OFFSET)
}

const FACETED_OUTLINES: CrystalPoint[][] = [
  [[50, 20], [76, 24], [91, 47], [79, 72], [52, 81], [23, 75], [8, 52], [22, 27]],
  [[48, 4], [69, 19], [73, 50], [65, 81], [51, 96], [34, 79], [28, 48], [31, 20]],
  [[35, 10], [66, 14], [87, 42], [86, 69], [66, 91], [40, 86], [19, 62], [17, 31]],
  [[52, 8], [82, 21], [92, 48], [78, 76], [48, 92], [19, 73], [9, 47], [21, 22]],
  [[65, 11], [85, 30], [84, 58], [69, 81], [43, 91], [18, 74], [17, 46], [34, 21]],
  [[41, 15], [72, 12], [89, 39], [80, 68], [58, 89], [29, 86], [10, 58], [15, 30]],
]

export function getFacetedCrystalLighting(seed: number) {
  const value = seed - FACETED_CRYSTAL_SEED_OFFSET
  const brightFace = Math.floor(value / 6) % 8
  return { brightFace, darkFace: (brightFace + 3 + Math.floor(value / 48) % 3) % 8 }
}

export function getCrystalShape(seed: number) {
  if (isFacetedCrystalSeed(seed)) {
    const value = seed - FACETED_CRYSTAL_SEED_OFFSET
    const outline = FACETED_OUTLINES[value % FACETED_OUTLINES.length].map(([x, y], index): CrystalPoint => {
      const shift = Math.floor(value / (6 * (index + 2))) % 5 - 2
      return [x + shift * .6, y + shift * .4]
    })
    const center: CrystalPoint = [46 + Math.floor(value / 48) % 9, 45 + Math.floor(value / 432) % 11]
    const inner = outline.map(([x, y], index): CrystalPoint => {
      const scale = .58 + (Math.floor(value / (18 * (index + 1))) % 8) * .012
      return [+(center[0] + (x - center[0]) * scale).toFixed(2), +(center[1] + (y - center[1]) * scale).toFixed(2)]
    })
    return { outline, inner, center }
  }
  let state = Math.imul((seed ^ (seed >>> 16)) >>> 0, 0x7feb352d) >>> 0
  state = Math.imul((state ^ (state >>> 15)) >>> 0, 0x846ca68b) >>> 0
  state = (state ^ (state >>> 16)) >>> 0
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 0x100000000
  }
  const vary = (base: number, amount: number) => +(base + (random() - .5) * amount).toFixed(2)
  const outline: CrystalPoint[] = [
    [vary(50, 32), vary(8, 7)], [vary(79, 20), vary(18, 18)],
    [vary(92, 9), vary(48, 30)], [vary(79, 20), vary(80, 18)],
    [vary(50, 30), vary(92, 7)], [vary(20, 18), vary(80, 18)],
    [vary(8, 9), vary(50, 30)], [vary(21, 20), vary(20, 18)],
  ]
  const center: CrystalPoint = [vary(50, 12), vary(50, 12)]
  const inner = outline.map(([x, y]): CrystalPoint => {
    const scale = vary(.48, .13)
    return [+(center[0] + (x - center[0]) * scale).toFixed(2), +(center[1] + (y - center[1]) * scale).toFixed(2)]
  })
  return { outline, inner, center }
}

export function isInsideCrystal(x: number, y: number, seed: number): boolean {
  const points = getCrystalShape(seed).outline
  const px = x * 100
  const py = y * 100
  let inside = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i]
    const [xj, yj] = points[j]
    if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
