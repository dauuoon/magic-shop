export const MATERIAL_COLOR_STOPS: Record<string, [string, string]> = {
  flower: ['#d66f9c', '#96365c'],
  ether: ['#d66f9c', '#96365c'],
  leaf: ['#6ab95f', '#3b7839'],
  soil: ['#bc7e4c', '#7e4e31'],
  water: ['#6699df', '#2e5ea7'],
  wind: ['#6699df', '#2e5ea7'],
  fire: ['#d7655d', '#9f3130'],
  star: ['#e3b24e', '#a3732b'],
  light: ['#e3b24e', '#a3732b'],
  moon: ['#9973d0', '#5d3b90'],
  magic: ['#9973d0', '#5d3b90'],
  gem: ['#9973d0', '#5d3b90'],
}

export const MATERIAL_COLORS = Object.fromEntries(
  Object.entries(MATERIAL_COLOR_STOPS).map(([id, [top, bottom]]) => [id, `linear-gradient(${top},${bottom})`]),
)
