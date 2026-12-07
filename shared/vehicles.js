// Vehicles: the platforms parts are listed against, VIN checks, and matching a decoded
// VIN to a platform. Pure functions so they can be tested and used by Netlify functions.

// A platform is a vehicle body that aftermarket parts are sold for. `match` decides which
// platform a decoded VIN belongs to. Part fitment lists platform ids ('any' = universal).
export const PLATFORMS = [
  { id: 'jl4', label: 'Jeep Wrangler JL 4-door (2018+)', make: 'jeep', model: /wrangler/, years: [2018, null], doors: 4 },
  { id: 'jl2', label: 'Jeep Wrangler JL 2-door (2018+)', make: 'jeep', model: /wrangler/, years: [2018, null], doors: 2 },
  { id: 'jk4', label: 'Jeep Wrangler JK 4-door (2007-2018)', make: 'jeep', model: /wrangler/, years: [2007, 2018], doors: 4 },
  { id: 'jk2', label: 'Jeep Wrangler JK 2-door (2007-2018)', make: 'jeep', model: /wrangler/, years: [2007, 2018], doors: 2 },
  { id: 'jt', label: 'Jeep Gladiator JT (2020+)', make: 'jeep', model: /gladiator/, years: [2020, null] },
  { id: 'bronco4', label: 'Ford Bronco 4-door (2021+)', make: 'ford', model: /^bronco$/, years: [2021, null], doors: 4 },
  { id: 'bronco2', label: 'Ford Bronco 2-door (2021+)', make: 'ford', model: /^bronco$/, years: [2021, null], doors: 2 },
  { id: 'tacoma3', label: 'Toyota Tacoma 3rd gen (2016-2023)', make: 'toyota', model: /tacoma/, years: [2016, 2023] },
  { id: 'tacoma4', label: 'Toyota Tacoma 4th gen (2024+)', make: 'toyota', model: /tacoma/, years: [2024, null] },
  { id: '4runner5', label: 'Toyota 4Runner 5th gen (2010-2024)', make: 'toyota', model: /4runner/, years: [2010, 2024] },
  { id: '4runner6', label: 'Toyota 4Runner 6th gen (2025+)', make: 'toyota', model: /4runner/, years: [2025, null] },
  { id: 'any', label: 'Other / not listed' },
]

export const platformLabel = (id) => PLATFORMS.find((p) => p.id === id)?.label || id

// ---- VIN --------------------------------------------------------------------------

const TRANSLIT = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 }
const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2]

// Uppercase, drop spaces/dashes, and fix the letters VINs never use (I, O, Q look like 1, 0, 0).
// Barcodes on door stickers sometimes add a leading I or a trailing check char; keep the last 17.
export function cleanVin(raw = '') {
  let v = String(raw).toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (v.length === 18 && v[0] === 'I') v = v.slice(1)
  return v.replace(/I/g, '1').replace(/[OQ]/g, '0')
}

// { ok, reason } — 'length' | 'chars' | 'check' (check digit only applies to North American VINs)
export function checkVin(vin) {
  if (vin.length !== 17) return { ok: false, reason: 'length' }
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) return { ok: false, reason: 'chars' }
  const sum = [...vin].reduce((s, c, i) => s + (/\d/.test(c) ? Number(c) : TRANSLIT[c]) * WEIGHTS[i], 0)
  const r = sum % 11
  const expected = r === 10 ? 'X' : String(r)
  if (vin[8] !== expected && /^[1-5]/.test(vin)) return { ok: false, reason: 'check' }
  return { ok: true }
}

// Pull the fields we use out of an NHTSA vPIC DecodeVinValues result row.
export function parseVpic(row = {}, vin = '') {
  const s = (k) => (row[k] && row[k] !== 'Not Applicable' ? String(row[k]).trim() : '')
  const errors = s('ErrorCode').split(',').map((x) => x.trim()).filter((x) => x && x !== '0')
  const engine = [s('DisplacementL') && `${Number(s('DisplacementL')).toFixed(1)}L`, s('EngineCylinders') && `${s('EngineCylinders')}-cyl`, s('FuelTypePrimary') === 'Gasoline' ? '' : s('FuelTypePrimary')]
    .filter(Boolean).join(' ')
  return {
    vin,
    year: s('ModelYear'),
    make: titleCase(s('Make')),
    model: s('Model'),
    series: s('Series'),
    trim: s('Trim') || s('Trim2'),
    body: s('BodyClass'),
    doors: Number(s('Doors')) || null,
    drive: s('DriveType'),
    engine,
    // Code 0 = clean decode; 1 = check digit wrong; others = partial. Keep the text for the advisor.
    partial: errors.length > 0,
    note: errors.length ? s('ErrorText') : '',
  }
}

function titleCase(x) {
  return x.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase())
}

// ---- platform matching ----------------------------------------------------------------

// Doors from the decode, or from wording like "Unlimited" / "2-door" when vPIC leaves it blank.
function doorsOf(v) {
  if (v.doors) return Number(v.doors)
  const text = `${v.model} ${v.series || ''} ${v.trim || ''} ${v.body || ''}`.toLowerCase()
  if (/unlimited|4[- ]?door|4dr/.test(text)) return 4
  if (/2[- ]?door|2dr/.test(text)) return 2
  return null
}

// Which platforms this vehicle could be. Returns ids, best first; [] when nothing fits.
export function matchPlatforms(v = {}) {
  const make = String(v.make || '').toLowerCase()
  const model = String(v.model || '').toLowerCase().trim()
  const all = `${model} ${(v.series || '').toLowerCase()} ${(v.trim || '').toLowerCase()}`
  const year = Number(v.year) || null
  const doors = doorsOf(v)
  const hits = PLATFORMS.filter((p) => {
    if (!p.make || p.make !== make || !p.model.test(model)) return false
    if (year && (year < p.years[0] || (p.years[1] && year > p.years[1]))) return false
    if (p.doors && doors && p.doors !== doors) return false
    return true
  })
  // 2018 was sold as both JK and JL: the decode says "JK" for the old body.
  const jk = hits.filter((p) => p.id.startsWith('jk'))
  if (jk.length && jk.length < hits.length) {
    const keep = /\bjk\b/.test(all) ? jk : hits.filter((p) => !p.id.startsWith('jk'))
    return keep.map((p) => p.id)
  }
  return hits.map((p) => p.id)
}

// Does a catalog part fit this vehicle? Platform list plus an optional model-year range.
export function partFits(part, vehicle = {}) {
  const platform = vehicle.platform || 'any'
  const fit = part.fitment || []
  // An unlisted vehicle ('any') only gets universal parts.
  const platformOk = fit.includes('any') || fit.includes(platform)
  if (!platformOk) return false
  const year = Number(vehicle.year)
  const from = Number(part.years?.from) || null
  const to = Number(part.years?.to) || null
  if (year && from && year < from) return false
  if (year && to && year > to) return false
  return true
}

export function fitmentText(part) {
  const fit = part.fitment || []
  const names = fit.includes('any') ? ['Any vehicle'] : fit.map((id) => platformLabel(id).replace(/ \(.*\)$/, ''))
  const from = part.years?.from
  const to = part.years?.to
  const yrs = from || to ? ` · ${from || '…'}-${to || 'up'}` : ''
  return names.join(', ') + yrs
}
