// Fitment check: rules of thumb that catch combos that won't work or need more parts.
// They are warnings for the advisor, not hard blocks; every shop and every truck differs.
// Pure function so it can be tested: checkBuild({ vehicle, parts }) where parts are
// catalog parts with qty (custom lines left out).

import { tireDiameter, CATEGORIES } from './pipeline.js'
import { partFits, platformLabel } from './vehicles.js'

// Categories where two different parts on one build is almost always a mistake.
const ONE_ONLY = ['lift', 'bumper_front', 'bumper_rear', 'winch', 'rack', 'tires', 'wheels', 'grille', 'tire_carrier', 'gears']

const label = (p) => `${p.brand} ${p.name}`.trim()
const catLabel = (c) => (CATEGORIES[c]?.label || c).replace(/ \(not rendered\)/, '').toLowerCase()

// Rough lift needed (inches) for a tire diameter, by platform family. Factory-lifted trims
// that ship on bigger tires get credit for their stock clearance.
export function liftNeeded(diameter, vehicle = {}) {
  if (!diameter) return 0
  const platform = vehicle.platform || 'any'
  const trim = `${vehicle.trim || ''} ${vehicle.model || ''}`.toLowerCase()
  const ifs = /^(tacoma|4runner)/.test(platform)
  // Factory clearance: what fits without a lift.
  let stock = ifs ? 32 : 33
  if (/^(jl|jt)/.test(platform) && /rubicon|mojave|xtreme/.test(trim)) stock = 35
  if (/^bronco/.test(platform) && /sasquatch|badlands|wildtrak|raptor|everglades/.test(trim)) stock = /raptor/.test(trim) ? 37 : 35
  if (/^tacoma/.test(platform) && /trailhunter|trd pro/.test(trim)) stock = 33
  const over = diameter - stock
  if (over <= 0) return 0
  // About 1.5" of lift per inch of tire radius over stock (i.e. per 2" of diameter), rounded to 0.5".
  return Math.ceil((over * 0.85) * 2) / 2
}

function rimOf(tireSize = '') {
  const m = /R\s?(\d{2}(?:\.\d)?)/i.exec(tireSize)
  return m ? Number(m[1]) : null
}
function wheelDiameterOf(wheelSize = '') {
  const m = /^\s*(\d{2})\s*[x×]/i.exec(wheelSize)
  return m ? Number(m[1]) : null
}

export function checkBuild({ vehicle = {}, parts = [] }) {
  const out = []
  const add = (level, title, detail, list = []) => out.push({ level, title, detail, partIds: list.map((p) => p.id) })
  const byCat = (c) => parts.filter((p) => p.category === c)
  const has = (c) => byCat(c).length > 0

  // 1. Parts listed for a different vehicle or model year.
  if (vehicle.platform) {
    for (const p of parts) {
      if (!partFits(p, vehicle)) {
        const yrs = p.years?.from || p.years?.to ? ` (${p.years.from || '…'}-${p.years.to || 'up'})` : ''
        add('warn', `${label(p)} may not fit`, `It's listed for ${(p.fitment || []).map(platformLabel).join(', ') || 'no vehicles'}${yrs}, not this ${vehicle.platform === 'any' ? 'vehicle (not one of our listed platforms)' : `${vehicle.year || ''} ${platformLabel(vehicle.platform)}`}. Confirm with the vendor.`, [p])
      }
    }
  }

  // 2. Two different parts in a one-per-build category.
  for (const c of ONE_ONLY) {
    const list = byCat(c)
    if (list.length > 1) add('warn', `Two ${catLabel(c)} parts`, `${list.map(label).join(' and ')} are both on this build. Keep one unless that's intended.`, list)
  }

  // 3. Tires vs lift.
  const tires = byCat('tires')
  const dia = Math.max(0, ...tires.map((t) => tireDiameter(t.specs?.tireSize) || 0))
  const lifts = byCat('lift')
  const lift = Math.max(0, ...lifts.map((l) => Number(l.specs?.liftIn) || 0))
  const need = liftNeeded(dia, vehicle)
  if (dia && need > lift) {
    add(lift ? 'warn' : 'error',
      lift ? `${dia}" tires on a ${lift}" lift` : `${dia}" tires with no lift`,
      `${dia}" tires usually need about ${need}" of lift on this vehicle to clear without rubbing.${lift ? '' : ' Add a lift or step down a tire size.'} Fender trimming or high-clearance flares can make up some of it.`,
      [...tires, ...lifts])
  }

  // 4. Tire rim size vs wheel diameter.
  const wheels = byCat('wheels')
  for (const t of tires) {
    const rim = rimOf(t.specs?.tireSize)
    for (const w of wheels) {
      const wd = wheelDiameterOf(w.specs?.wheelSize)
      if (rim && wd && rim !== wd) add('error', 'Tires and wheels don\'t match', `${t.specs.tireSize} tires need ${rim}" wheels, but ${label(w)} are ${wd}".`, [t, w])
    }
  }

  // 5. Winch and bumper.
  const winches = byCat('winch')
  const bumpers = byCat('bumper_front')
  const winchReady = bumpers.some((b) => b.specs?.winchMount)
  if (winches.length && !bumpers.length) {
    add('warn', 'Winch with the factory bumper', 'Most factory bumpers have no winch mount. Add a winch-ready bumper or a hidden winch plate.', winches)
  } else if (winches.length && !winchReady) {
    add('warn', 'Bumper may not take a winch', `${bumpers.map(label).join(', ')} isn't marked winch-ready in the catalog. Confirm it has a winch mount.`, [...winches, ...bumpers])
  }
  if (!winches.length && winchReady) {
    add('info', 'Winch-ready bumper, no winch', 'The front bumper has a winch mount. Offer a winch, or add a fairlead or cover plate so the opening looks finished.', bumpers.filter((b) => b.specs?.winchMount))
  }

  // 6. Big tires: gearing and spare.
  if (dia >= 37 && !has('gears')) {
    add('info', `Re-gear for ${dia}" tires`, `Most rigs on ${dia}s need a re-gear (about 4.88 or 5.13 on 37s) to keep power and shift points right. Consider adding gears.`, tires)
  }
  if (dia >= 37 && /^(jl|jk)/.test(vehicle.platform || '') && !has('tire_carrier')) {
    add('info', 'Spare on the tailgate', `A ${dia}" spare is heavy for the factory tailgate mount. Consider a tire carrier or hinge reinforcement.`, tires)
  }

  // 7. Parts that need another part (set in the catalog, e.g. a lift without shocks).
  for (const p of parts) {
    for (const c of p.needs || []) {
      if (!has(c)) add('warn', `${label(p)} needs ${catLabel(c)}`, p.needsNote || `This part needs ${catLabel(c)} to install or work properly. Add one, or note that the customer is supplying it.`, [p])
    }
  }

  const rank = { error: 0, warn: 1, info: 2 }
  return out.sort((a, b) => rank[a.level] - rank[b.level])
}
