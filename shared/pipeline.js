// The render pipeline: which parts go in which pass, which angles show them,
// and the prompt each pass sends. Pure functions so they can be tested.

export const ANGLES = [
  { id: 'front34', label: 'Front 3/4', guide: 'Stand off the front corner so you see the grille and one full side. Whole truck in frame, camera at headlight height.' },
  { id: 'side', label: 'Side profile', guide: 'Square to the side, centered on the doors. Both wheels fully in frame, camera at door-handle height.' },
  { id: 'rear34', label: 'Rear 3/4', guide: 'Stand off the rear corner so you see the tailgate and one full side. Whole truck in frame.' },
]

export const ANGLE_TEXT = {
  front34: 'front three-quarter view',
  side: 'side profile view',
  rear34: 'rear three-quarter view',
}

import { stanceLines, stanceMath } from './stance.js'

// Categories and where they show up. `views` = angles the part is visible from.
export const CATEGORIES = {
  lift: { label: 'Lift / suspension', pass: 'stance', views: ['front34', 'side', 'rear34'] },
  wheels: { label: 'Wheels', pass: 'stance', views: ['front34', 'side', 'rear34'] },
  tires: { label: 'Tires', pass: 'stance', views: ['front34', 'side', 'rear34'] },
  bumper_front: { label: 'Front bumper', pass: 'front', views: ['front34', 'side'] },
  winch: { label: 'Winch', pass: 'front', views: ['front34'] },
  grille: { label: 'Grille', pass: 'front', views: ['front34'] },
  lights_front: { label: 'Front lights', pass: 'front', views: ['front34', 'side'] },
  sliders: { label: 'Rock sliders / steps', pass: 'sides', views: ['front34', 'side', 'rear34'] },
  flares: { label: 'Fender flares', pass: 'sides', views: ['front34', 'side', 'rear34'] },
  bumper_rear: { label: 'Rear bumper', pass: 'sides', views: ['side', 'rear34'] },
  tire_carrier: { label: 'Tire carrier', pass: 'sides', views: ['side', 'rear34'] },
  rack: { label: 'Roof rack', pass: 'top', views: ['front34', 'side', 'rear34'] },
  lights_roof: { label: 'Roof / windshield lights', pass: 'top', views: ['front34', 'side'] },
  shocks: { label: 'Shocks / steering (not rendered)', pass: null, views: [] },
  gears: { label: 'Gears / lockers / axles (not rendered)', pass: null, views: [] },
  other: { label: 'Other (not rendered)', pass: null, views: [] },
}

export const PASSES = [
  { id: 'stance', label: 'Stance', desc: 'Lift, wheels and tires' },
  { id: 'front', label: 'Front end', desc: 'Bumper, winch, grille, front lights' },
  { id: 'sides', label: 'Sides & rear', desc: 'Sliders, flares, rear bumper, tire carrier' },
  { id: 'top', label: 'Top', desc: 'Roof rack and roof lights' },
]

export function passOf(part) {
  return CATEGORIES[part.category]?.pass ?? null
}

export function visibleFrom(part, angle) {
  const views = part.views || CATEGORIES[part.category]?.views || []
  return views.includes(angle)
}

// Parts for one pass on one angle.
export function partsForPass(parts, passId, angle) {
  return parts.filter((p) => passOf(p) === passId && visibleFrom(p, angle))
}

// Passes that have something to render on this angle, in order.
export function activePasses(parts, angle) {
  return PASSES.filter((pass) => partsForPass(parts, pass.id, angle).length > 0)
}

// Approximate overall tire diameter in inches from a size like 37x12.50R17 or 315/70R17.
export function tireDiameter(size) {
  if (!size) return null
  const flot = /^(\d{2}(?:\.\d+)?)x/i.exec(size)
  if (flot) return Number(flot[1])
  const metric = /^(\d{3})\/(\d{2})R(\d{2})/i.exec(size)
  if (metric) {
    const [, w, ar, rim] = metric.map(Number)
    return Math.round(((w * ar * 2) / 100 / 25.4 + rim) * 10) / 10
  }
  return null
}

/** The vehicle as typed, or '' when nothing has been entered yet (for screens and the printout). */
export function vehicleLabel(v = {}) {
  const name = [v.year, v.make, v.model, v.trim].filter(Boolean).join(' ').trim()
  if (!name) return ''
  return v.color ? `${v.color} ${name}` : name
}

export function vehicleText(v = {}) {
  const name = [v.year, v.make, v.model, v.trim].filter(Boolean).join(' ').trim() || 'vehicle'
  return v.color ? `${v.color} ${name}` : name
}

/**
 * Build the edit prompt and the ordered image list for one pass.
 * images[0] is the base photo; product photos follow in the order they are cited.
 */
export function buildPassPrompt({ vehicle, angle, passId, parts, baseImage, maxRefs = 14, mark = null, guideImage = null }) {
  const images = [baseImage]
  const lines = []
  const notes = []
  const stance = passId === 'stance' ? stanceLines(stanceMath({ vehicle, parts, mark })) : []
  const guideLines = []
  if (stance.length && guideImage && images.length < maxRefs) {
    images.push(guideImage)
    guideLines.push(`Image ${images.length} is a sizing guide drawn over image 1, not part of the scene: the orange circle shows the exact size and position of one new tire, and the orange line shows where its bottom meets the ground. Match it, then leave out every guide mark.`)
  }

  for (const p of parts) {
    const name = `${p.brand} ${p.name}`.trim()
    let line = `- ${name}${p.sku ? ` (part ${p.sku})` : ''}.`
    if (p.renderHint) line += ` ${p.renderHint.trim().replace(/\.?$/, '.')}`
    if (p.category === 'lift') {
      line += ' The kit itself is mostly hidden under the vehicle; it shows through the taller ride height.'
    } else if (p.image && images.length < maxRefs) {
      images.push(p.image)
      line += ` It must look exactly like the product in image ${images.length}.`
    } else {
      line += ` Match the real ${name} as closely as you can.`
    }
    lines.push(line)

    const s = p.specs || {}
    if (p.category === 'lift' && s.liftIn && !stance.length) {
      notes.push(`Lift: raise the body and frame ${s.liftIn} inches above stock ride height, with more gap between the tires and the fender openings. Keep the body proportions and wheelbase correct.`)
    }
    if (p.category === 'tires' && s.tireSize) {
      const d = tireDiameter(s.tireSize)
      notes.push(`Tires: ${s.tireSize}${d ? `, about ${d} inches tall` : ''}${stance.length ? '' : ', so they fill the wheel openings and are clearly larger than stock'}. Same tire on every visible wheel, including a visible spare.`)
    }
    if (p.category === 'wheels' && (s.wheelSize || s.finish)) {
      notes.push(`Wheels: ${[s.wheelSize, s.finish].filter(Boolean).join(', ')}. Same wheel design, spoke count and finish on every visible wheel, centered in the tire.`)
    }
  }

  const keep = stance.length
    ? 'Apart from the taller ride height and the new wheels and tires, change nothing else. Keep the paint color and finish, body panels, badges, windows, any existing accessories, the background, the ground, the light direction, the camera position and the lens as in image 1. Keep the license plate as it is.'
    : 'Change nothing else. Keep the paint color and finish, body panels, badges, windows, any existing accessories, the background, the ground, the light direction, reflections, shadows, the camera position, lens, framing and crop exactly as in image 1. Keep the license plate as it is.'
  const prompt = [
    `Image 1 is a photo of a customer's ${vehicleText(vehicle)}, seen from the ${ANGLE_TEXT[angle] || 'side'}.`,
    'Edit image 1 so it looks like a real photo of this same vehicle after an off-road shop installed these aftermarket parts:',
    ...lines,
    ...stance,
    ...guideLines,
    ...notes,
    'Each part sits exactly where it really bolts on, at the correct scale for this vehicle. Only show parts that would be visible from this angle.',
    keep,
    'Photorealistic, same camera and lighting as image 1. No added people, text, logos, captions or watermarks.',
  ].join('\n')

  return { prompt, images, passId }
}
