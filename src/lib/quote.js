export const money = (n) => (Number(n) || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' })

// Line items for a build: catalog parts (with qty) + custom lines.
export function lineItems(build, catalog) {
  const byId = new Map(catalog.map((p) => [p.id, p]))
  const parts = build.items
    .map((it) => ({ ...byId.get(it.partId), qty: it.qty }))
    .filter((p) => p.id)
  const custom = (build.custom || []).map((c) => ({ ...c, custom: true, qty: c.qty || 1 }))
  return [...parts, ...custom]
}

export function totals(lines, settings) {
  const parts = lines.reduce((s, l) => s + (Number(l.price) || 0) * l.qty, 0)
  const hours = lines.reduce((s, l) => s + (Number(l.laborHrs) || 0) * l.qty, 0)
  const labor = hours * (Number(settings.laborRate) || 0)
  const taxBase = settings.taxParts ? parts : parts + labor
  const tax = taxBase * ((Number(settings.taxRate) || 0) / 100)
  return { parts, hours, labor, tax, total: parts + labor + tax }
}
