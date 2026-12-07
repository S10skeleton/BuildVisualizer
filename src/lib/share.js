// Customer share links, RO numbers and job status: the plain logic, kept free of React and the
// database so it can be tested on its own.
import { canon, cyrb53 } from './media.js'

export const SHARE_DAYS = 30

export const BUILD_STATUSES = [
  { id: 'quoting', label: 'Quoting' },
  { id: 'approved', label: 'Approved' },
  { id: 'in_shop', label: 'In the shop' },
  { id: 'done', label: 'Done' },
  { id: 'lost', label: 'Lost' },
]
export const statusOf = (build) => build?.status || 'quoting'
export const statusLabel = (id) => BUILD_STATUSES.find((s) => s.id === id)?.label || 'Quoting'
export const isOpenBuild = (build) => !['done', 'lost'].includes(statusOf(build))

// RO numbers: letters, digits and dashes, like the Parts Picker accepts. Stored upper case.
export const cleanRo = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20)

/**
 * The frozen copy a customer sees: shop details, approved renders, the quote lines and totals.
 * Customer phone and email stay out of it; the link only needs to show the quote.
 * `renders` is [{ label, before, after }] for approved angles only.
 */
export function makeSnapshot({ build, vehicle, lines, totals: t, settings, renders }) {
  return {
    v: 1,
    quoteNo: build.id.slice(0, 6).toUpperCase(),
    ro: build.ro || '',
    customer: { name: build.customer?.name || '' },
    vehicle,
    shop: {
      name: settings.shopName || '', address: settings.shopAddress || '',
      phone: settings.shopPhone || '', email: settings.shopEmail || '',
      disclaimer: settings.disclaimer || '',
    },
    renders: renders.map((r) => ({ label: r.label, before: r.before || '', after: r.after })),
    lines: lines.map((l) => ({
      name: l.custom ? l.desc || 'Custom item' : l.name || '',
      brand: l.custom ? '' : l.brand || '',
      sku: l.custom ? '' : l.sku || '',
      qty: Number(l.qty) || 1,
      price: Number(l.price) || 0,
      image: l.image || '',
    })),
    labor: { hours: Number(t.hours.toFixed(2)), rate: Number(settings.laborRate) || 0, amount: t.labor },
    totals: { parts: t.parts, labor: t.labor, tax: t.tax, taxRate: Number(settings.taxRate) || 0, total: t.total },
    notes: build.notes || '',
  }
}

// What the customer would see, reduced to one short string. Changes when the price, the parts,
// or the approved renders change, so the advisor knows a sent link is out of date.
export function quoteFingerprint(snapshot) {
  const s = snapshot
  const key = JSON.stringify([
    s.customer.name, s.vehicle,
    s.lines.map((l) => [l.brand, l.name, l.sku, l.qty, l.price]),
    Math.round(s.totals.total * 100),
    s.renders.map((r) => [r.label, canon(r.after)]),
    s.notes,
  ])
  return cyrb53(key)
}

export const shareUrl = (token, origin = window.location.origin) => `${origin}/q/${token}`

// One word for where a link stands, newest facts first.
export function shareState(share, now = Date.now()) {
  if (!share) return 'none'
  if (share.status === 'approved') return 'approved'
  if (share.status === 'declined') return 'declined'
  if (share.revoked_at) return 'revoked'
  if (new Date(share.expires_at).getTime() < now) return 'expired'
  return share.first_viewed_at ? 'viewed' : 'sent'
}

export const SHARE_LABELS = {
  none: ['off', 'Not sent'],
  sent: ['warn', 'Sent, not opened'],
  viewed: ['warn', 'Customer opened it'],
  approved: ['ok', 'Customer approved'],
  declined: ['err', 'Customer asked for changes'],
  revoked: ['off', 'Link turned off'],
  expired: ['off', 'Link expired'],
}

// Newest link per build (the list comes newest first or in any order).
export function latestByBuild(shares) {
  const out = new Map()
  for (const s of shares) {
    const cur = out.get(s.build_id)
    if (!cur || new Date(s.created_at) > new Date(cur.created_at)) out.set(s.build_id, s)
  }
  return out
}

// Hardware pulled on pick lists, added up by part number. Biggest quantities first.
export function partsUsed(lists) {
  const byPn = new Map()
  for (const list of lists) {
    for (const l of list.lines || []) {
      const cur = byPn.get(l.part_number) || { part_number: l.part_number, name: l.name || '', unit: l.unit || 'each', qty: 0, ros: new Set() }
      cur.qty += Number(l.qty) || 0
      cur.ros.add(list.ro_number)
      byPn.set(l.part_number, cur)
    }
  }
  return [...byPn.values()]
    .map((p) => ({ ...p, ros: [...p.ros] }))
    .sort((a, b) => b.qty - a.qty || a.part_number.localeCompare(b.part_number))
}

export const daysAgo = (iso, now = Date.now()) => Math.floor((now - new Date(iso).getTime()) / 86400000)
export function agoText(iso, now = Date.now()) {
  const d = daysAgo(iso, now)
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`
}
