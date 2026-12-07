// Thumbnail colors. Butt/ring terminal colors follow wire gauge (red 22-18, blue 16-14, yellow 12-10).
export const SWATCH = {
  red: '#D94A3A',
  blue: '#3A7BD5',
  yellow: '#F2C230',
  green: '#3FAE5A',
  pink: '#E86AA8',
  orange: '#FF6A13',
  copper: '#C77B3A',
  silver: '#C9CACE',
  gray: '#5A5C61',
  black: '#111111',
}

export const COLOR_NAMES = Object.keys(SWATCH)

export function swatch(color) {
  return SWATCH[color] || SWATCH.gray
}
