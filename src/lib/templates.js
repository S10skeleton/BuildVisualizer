// Build templates: saved packages of catalog parts (and custom lines) to start a build from.
import { uid } from './ids.js'

// Add a template's parts to a build. Parts already on the build keep the larger qty;
// parts no longer in the catalog are skipped and returned so the advisor can be told.
export function applyTemplate(build, template, catalog) {
  const known = new Set(catalog.filter((p) => p.active !== false).map((p) => p.id))
  const items = [...build.items]
  const skipped = []
  for (const it of template.items || []) {
    if (!known.has(it.partId)) { skipped.push(it.partId); continue }
    const cur = items.find((i) => i.partId === it.partId)
    if (cur) cur.qty = Math.max(cur.qty, it.qty)
    else items.push({ partId: it.partId, qty: it.qty })
  }
  const have = new Set((build.custom || []).map((c) => c.desc))
  const custom = [...(build.custom || []), ...(template.custom || []).filter((c) => !have.has(c.desc)).map((c) => ({ ...c, id: uid() }))]
  const next = { ...build, items: items.map((i) => ({ ...i })), custom, templateId: template.id }
  if (template.platforms?.length === 1 && template.platforms[0] !== 'any' && !build.vehicle.vin) {
    next.vehicle = { ...build.vehicle, platform: template.platforms[0] }
  }
  return { build: next, skipped }
}

export function templateFromBuild(build, name, description = '') {
  return {
    id: uid(),
    name: name.trim(),
    description: description.trim(),
    platforms: build.vehicle.platform ? [build.vehicle.platform] : [],
    items: build.items.map((i) => ({ partId: i.partId, qty: i.qty })),
    custom: (build.custom || []).map((c) => ({ desc: c.desc, price: c.price, laborHrs: c.laborHrs, qty: c.qty || 1 })),
    createdAt: Date.now(),
  }
}

export function templateTotal(template, catalog, laborRate = 0) {
  const byId = new Map(catalog.map((p) => [p.id, p]))
  let sum = 0
  for (const it of template.items || []) {
    const p = byId.get(it.partId)
    if (p) sum += (Number(p.price) || 0) * it.qty + (Number(p.laborHrs) || 0) * it.qty * laborRate
  }
  for (const c of template.custom || []) sum += ((Number(c.price) || 0) + (Number(c.laborHrs) || 0) * laborRate) * (c.qty || 1)
  return sum
}
