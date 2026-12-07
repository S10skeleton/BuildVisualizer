// What a catalog part needs before advisors can quote and render it. Used by the guided
// add-part flow (step by step) and the catalog list (what's still missing on old parts).
import { CATEGORIES, tireDiameter } from './pipeline.js'

export const PART_STEPS = [
  { id: 'identity', label: 'Part #', guide: 'Use the manufacturer\'s part number from the box, invoice or the brand\'s site, not a distributor\'s SKU. It goes on the quote and is how parts get ordered.' },
  { id: 'category', label: 'Type', guide: 'The type decides where the part shows up in renders and which fitment checks run. Fill in the specs: they drive the lift-vs-tire and wheel-vs-tire warnings.' },
  { id: 'photos', label: 'Photos', guide: 'One clean product photo is required: the whole part, plain background, no watermark or text. The AI copies what it sees, so a bad photo makes a bad render. Extra angles or installed shots are optional.' },
  { id: 'price', label: 'Price', guide: 'Shop sell price for one unit, and labor hours to install one. These go straight onto the quote.' },
  { id: 'fitment', label: 'Fitment', guide: 'Tick every vehicle this exact part number fits. Add a year range if it only fits some years. If it can\'t be installed without something else (shocks, a winch-ready bumper), add that so the advisor gets warned.' },
  { id: 'look', label: 'Looks', guide: 'Describe it installed, the way you\'d tell a painter: where it mounts, color, finish, shape. This text goes into the AI prompt.' },
  { id: 'review', label: 'Review', guide: 'Check everything, then save. The part is available to advisors right away.' },
]

const rendered = (p) => !!CATEGORIES[p.category]?.pass

// Problems for one step; [] means the step is complete.
export function stepProblems(stepId, p, catalog = []) {
  const out = []
  const s = p.specs || {}
  switch (stepId) {
    case 'identity': {
      if (!p.brand?.trim()) out.push('Brand')
      if (!p.sku?.trim()) out.push('Part number')
      if (!p.name?.trim()) out.push('Part name')
      const dup = p.sku?.trim() && catalog.find((x) => x.id !== p.id && x.sku?.trim().toUpperCase() === p.sku.trim().toUpperCase() && x.brand?.trim().toLowerCase() === p.brand?.trim().toLowerCase())
      if (dup) out.push(`${dup.brand} #${dup.sku} is already in the catalog (edit that one instead)`)
      break
    }
    case 'category':
      if (!CATEGORIES[p.category]) out.push('Type')
      if (p.category === 'lift' && !(Number(s.liftIn) > 0)) out.push('Lift height in inches')
      if (p.category === 'tires' && !tireDiameter(s.tireSize)) out.push('Tire size like 37x12.50R17 or 315/70R17')
      if (p.category === 'wheels' && !/^\s*\d{2}\s*[x×]\s*\d/.test(s.wheelSize || '')) out.push('Wheel size like 17x9')
      if (p.category === 'bumper_front' && typeof s.winchMount !== 'boolean') out.push('Whether it takes a winch')
      break
    case 'photos':
      if (!p.image) out.push('Product photo')
      break
    case 'price':
      if (!(Number(p.price) > 0)) out.push('Price')
      if (p.laborHrs === '' || p.laborHrs == null || Number(p.laborHrs) < 0 || Number.isNaN(Number(p.laborHrs))) out.push('Labor hours (0 if none)')
      if (!(Number(p.qty) >= 1)) out.push('Default quantity')
      break
    case 'fitment': {
      if (!p.fitment?.length) out.push('At least one vehicle')
      const from = Number(p.years?.from) || null
      const to = Number(p.years?.to) || null
      if ((from && (from < 1950 || from > 2100)) || (to && (to < 1950 || to > 2100))) out.push('Years as 4 digits')
      if (from && to && from > to) out.push('Year range (from is after to)')
      break
    }
    case 'look':
      if (rendered(p) && (p.renderHint || '').trim().length < 15) out.push('A sentence on how it looks installed')
      break
    default:
  }
  return out
}

// Everything missing on a part, by step, for the catalog list.
export function partProblems(p, catalog = []) {
  return PART_STEPS.flatMap((st) => stepProblems(st.id, p, catalog))
}
