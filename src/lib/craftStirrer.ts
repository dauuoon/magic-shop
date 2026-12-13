export type StirrerQuadrant = 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight'

// Coordinates are measured in the original 1254px PNGs, at the outer edge of the brass band.
export const STIRRER_IMAGES: Record<StirrerQuadrant, { file: string; contactX: number; contactY: number; handleWidth: number }> = {
  topLeft: { file: 'st_top_l.png', contactX: 612, contactY: 853, handleWidth: 360 },
  topRight: { file: 'st_top_r.png', contactX: 590, contactY: 755, handleWidth: 340 },
  bottomLeft: { file: 'st_bottom_l.png', contactX: 621, contactY: 552, handleWidth: 300 },
  bottomRight: { file: 'st_bottom_r.png', contactX: 591, contactY: 525, handleWidth: 310 },
}

export function getStirrerQuadrant(
  current: StirrerQuadrant,
  x: number,
  y: number,
  width: number,
  height: number,
): StirrerQuadrant {
  const margin = Math.min(width, height) * 0.035
  let left = current === 'topLeft' || current === 'bottomLeft'
  let top = current === 'topLeft' || current === 'topRight'
  if (x < width / 2 - margin) left = true
  else if (x > width / 2 + margin) left = false
  if (y < height / 2 - margin) top = true
  else if (y > height / 2 + margin) top = false
  return top ? (left ? 'topLeft' : 'topRight') : (left ? 'bottomLeft' : 'bottomRight')
}
