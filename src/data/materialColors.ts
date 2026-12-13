export const MATERIAL_COLOR_STOPS: Record<string, [string, string]> = {
  flower: ['#c97c9e', '#88445f'],
  ether: ['#c97c9e', '#88445f'],
  leaf: ['#76a96f', '#476c45'],
  soil: ['#ab805d', '#72513d'],
  water: ['#739bd2', '#3d6198'],
  wind: ['#739bd2', '#3d6198'],
  fire: ['#c9716b', '#913f3e'],
  star: ['#d5ad5c', '#957039'],
  light: ['#d5ad5c', '#957039'],
  moon: ['#9b80c3', '#604982'],
  magic: ['#9b80c3', '#604982'],
  gem: ['#9b80c3', '#604982'],
}

export const MATERIAL_COLORS = Object.fromEntries(
  Object.entries(MATERIAL_COLOR_STOPS).map(([id, [top, bottom]]) => [id, `linear-gradient(${top},${bottom})`]),
)
