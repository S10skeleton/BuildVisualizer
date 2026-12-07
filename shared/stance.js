// Ride-height math for the stance pass: how much taller the vehicle sits after a lift and
// bigger tires, in inches and, when the advisor has marked a tire on the photo, in photo units.
import { tireDiameter } from './pipeline.js'

// Typical factory tire diameter (inches) by platform, with trims that ship bigger tires.
const STOCK = {
  jl4: 32, jl2: 32, jk4: 31.5, jk2: 31.5, jt: 32, bronco4: 31, bronco2: 31,
  tacoma3: 31, tacoma4: 31.5, '4runner5': 31, '4runner6': 32,
}
const BIG_TRIMS = [
  [/rubicon|xtreme|mojave/i, 33],
  [/sasquatch|raptor|badlands/i, 35],
  [/trd\s*pro|trailhunter/i, 32.5],
]

/** Factory tire diameter in inches: the build's own entry, else the trim, else the platform. */
export function stockTireIn(vehicle = {}) {
  const own = tireDiameter(String(vehicle.stockTire || '').trim()) || Number(vehicle.stockTire)
  if (own > 20 && own < 50) return { inches: own, source: 'entered' }
  for (const [re, d] of BIG_TRIMS) if (re.test(vehicle.trim || '')) return { inches: d, source: 'trim' }
  return { inches: STOCK[vehicle.platform] || 31.5, source: 'platform' }
}

export function liftInches(part) {
  const n = Number(part?.specs?.liftIn)
  if (n > 0) return n
  const m = /(\d+(?:\.\d+)?)\s*(?:"|''|in\b|inch)/i.exec(`${part?.name || ''}`)
  return m && Number(m[1]) > 0 && Number(m[1]) < 15 ? Number(m[1]) : 0
}

const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d

/**
 * Work out the stance change.
 * mark (optional) = { x, top, bottom } of one stock tire in image 1, as fractions of the image's
 * width/height (0..1). It gives the photo's scale.
 */
export function stanceMath({ vehicle, parts, mark }) {
  const stock = stockTireIn(vehicle)
  const liftPart = parts.find((p) => p.category === 'lift')
  const tirePart = parts.find((p) => p.category === 'tires')
  const lift = liftPart ? liftInches(liftPart) : 0
  const newTire = tirePart ? tireDiameter(tirePart.specs?.tireSize) : null
  const tire = newTire || stock.inches
  const tireGain = tire - stock.inches // overall diameter gain
  // Axles rise by half the diameter gain; the lift raises the body on top of that.
  const bodyRise = lift + tireGain / 2
  // Gap from tire top to fender lip: the lift opens it, a taller tire eats half its gain into it.
  const gapChange = lift - tireGain / 2
  const out = {
    stockTire: stock.inches, stockSource: stock.source, newTire: tire, lift,
    tireGain: round(tireGain), bodyRise: round(bodyRise), gapChange: round(gapChange),
    tireScale: round(tire / stock.inches, 3),
    bodyRiseTires: round(bodyRise / stock.inches, 3), // as a share of the stock tire's height
  }
  if (mark && mark.bottom > mark.top && mark.bottom - mark.top > 0.02) {
    const h = mark.bottom - mark.top // stock tire height as a share of image height
    const perIn = h / stock.inches
    out.photo = {
      tireNow: round(h * 100), // % of image height
      tireNew: round((h * tire) / stock.inches * 100),
      bodyRise: round(bodyRise * perIn * 100), // % of image height
      ground: round(mark.bottom * 100),
      x: round(mark.x * 100),
    }
  }
  return out
}

/** Prompt lines describing the stance change. Empty when nothing changes the height. */
export function stanceLines(m) {
  if (!(m.lift > 0) && !(m.tireGain > 0.4)) return []
  const lines = []
  const pct = Math.round(m.bodyRiseTires * 100)
  lines.push(`MOST IMPORTANT CHANGE: RIDE HEIGHT. After this work the vehicle sits ${m.bodyRise} inches taller than in image 1. ` +
    `For scale, the factory tires in image 1 are about ${m.stockTire} inches tall, so the body, bumpers, rocker panels and roof must all move up by about ${pct}% of one tire's height. ` +
    'This must be obvious at a glance when image 1 and the result are compared.')
  if (m.lift > 0) lines.push(`The ${m.lift}-inch suspension lift raises the body and frame ${m.lift} inches higher off the axles. Show more ground clearance under the rocker panels, bumpers and frame, and longer visible shocks and springs behind the wheels where they can be seen.`)
  if (m.tireGain > 0.4) lines.push(`The new tires are ${m.newTire} inches tall versus about ${m.stockTire} stock: ${Math.round((m.tireScale - 1) * 100)}% larger in diameter, with taller sidewalls and aggressive tread. They must look clearly bigger than the tires in image 1.`)
  lines.push(m.gapChange > 0.4
    ? `The gap between the top of each tire and the fender opening grows by about ${m.gapChange} inches.`
    : `Even with the lift, the bigger tires fill the fender openings, so the gap above each tire stays about the same as in image 1 (change: ${m.gapChange} inches).`)
  if (m.photo) {
    lines.push(`Measured on image 1: a factory tire is ${m.photo.tireNow}% of the image height. In the result, each tire must be about ${m.photo.tireNew}% of the image height, ` +
      `and the body must sit about ${m.photo.bodyRise}% of the image height higher in the frame. The tires keep touching the ground at the same line (${m.photo.ground}% down from the top).`)
  }
  lines.push('The ground, background and camera do not move; only the vehicle gets taller in the frame. Keep the wheelbase and body proportions correct.')
  return lines
}
