// Shop hardware admin. Signed in to Supabase, every change goes to the bv_hw_* tables
// (row rules only let Build Visualizer admins write). In demo mode the same calls edit a
// copy of the catalog kept in this browser, and the picker on this browser uses it too.
import { supabase, demoMode } from './api'
import localCatalog from '../data/catalog.json'
import { load, save } from './store'

export { demoMode }

const clone = (x) => JSON.parse(JSON.stringify(x))

// ---- demo store --------------------------------------------------------------

export const DEMO_DEFAULT_TECHS = ['Shane', 'Tech 2', 'Tech 3']

function demoCatalog() {
  return load('demoCatalog', null) || clone(localCatalog)
}
function saveDemoCatalog(c) {
  save('demoCatalog', c)
}
function demoTechs() {
  return load('demoTechs', null) || DEMO_DEFAULT_TECHS.map((name, i) => ({ id: `t${i}`, name, active: true, sort: i }))
}
function demoSettings() {
  return { advisor_emails: [], cc_emails: [], from_email: '', ...load('demoSettings', {}) }
}

// ---- catalog -----------------------------------------------------------------

export async function getCatalog() {
  if (demoMode) return demoCatalog()
  const [d, p, k, ki] = await Promise.all([
    supabase.from('bv_hw_drawers').select('name, sort').order('sort'),
    supabase.from('bv_hw_parts').select('*').order('sort'),
    supabase.from('bv_hw_kits').select('*').order('sort'),
    supabase.from('bv_hw_kit_items').select('*'),
  ])
  for (const r of [d, p, k, ki]) if (r.error) throw r.error
  return {
    drawers: d.data.map((x) => x.name),
    parts: p.data,
    kits: k.data.map((kit) => ({ ...kit, items: ki.data.filter((i) => i.kit_id === kit.id) })),
  }
}

const PART_FIELDS = ['part_number', 'name', 'description', 'drawer', 'unit', 'color', 'keywords', 'image_url', 'active', 'sort']
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]))

// originalPn: the part number before editing (null for a new part)
export async function savePart(part, originalPn) {
  const row = pick(part, PART_FIELDS)
  if (demoMode) {
    const c = demoCatalog()
    if (originalPn && originalPn !== row.part_number && c.parts.some((p) => p.part_number === row.part_number)) {
      throw new Error(`Part # ${row.part_number} already exists`)
    }
    const i = c.parts.findIndex((p) => p.part_number === (originalPn || row.part_number))
    if (i >= 0) c.parts[i] = { ...c.parts[i], ...row }
    else c.parts.push({ sort: c.parts.length, active: true, ...row })
    if (originalPn && originalPn !== row.part_number) {
      for (const k of c.kits) for (const it of k.items) if (it.part_number === originalPn) it.part_number = row.part_number
    }
    saveDemoCatalog(c)
    return
  }
  if (originalPn) {
    const { error } = await supabase.from('bv_hw_parts').update(row).eq('part_number', originalPn)
    if (error) throw error
  } else {
    const { count } = await supabase.from('bv_hw_parts').select('part_number', { count: 'exact', head: true })
    const { error } = await supabase.from('bv_hw_parts').insert({ sort: count ?? 0, ...row })
    if (error) throw error.code === '23505' ? new Error(`Part # ${row.part_number} already exists`) : error
  }
}

// rows: parts from a CSV. Creates any drawers it names that don't exist yet.
export async function importParts(rows, drawersToAdd) {
  if (demoMode) {
    const c = demoCatalog()
    c.drawers.push(...drawersToAdd)
    for (const r of rows) {
      const i = c.parts.findIndex((p) => p.part_number === r.part_number)
      if (i >= 0) c.parts[i] = { ...c.parts[i], ...r }
      else c.parts.push({ sort: c.parts.length, ...r })
    }
    saveDemoCatalog(c)
    return
  }
  if (drawersToAdd.length) {
    const { count } = await supabase.from('bv_hw_drawers').select('name', { count: 'exact', head: true })
    const { error } = await supabase.from('bv_hw_drawers').insert(drawersToAdd.map((name, i) => ({ name, sort: (count ?? 0) + i })))
    if (error) throw error
  }
  const { error } = await supabase.from('bv_hw_parts').upsert(rows.map((r) => pick(r, PART_FIELDS)), { onConflict: 'part_number' })
  if (error) throw error
}

// Shrinks a photo before upload so the parts list stays fast on shop Wi-Fi.
async function resizeImage(file, max) {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return canvas
}

export async function uploadPartImage(partNumber, file) {
  if (!file.type.startsWith('image/')) throw new Error('Pick an image file')
  if (demoMode) {
    const canvas = await resizeImage(file, 256)
    return canvas.toDataURL('image/webp', 0.8)
  }
  const canvas = await resizeImage(file, 512)
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', 0.85))
  const path = `${partNumber.replace(/[^\w.-]/g, '_')}-${Date.now()}.webp`
  const { error } = await supabase.storage.from('bv-hw-images').upload(path, blob, { contentType: 'image/webp' })
  if (error) throw error
  return supabase.storage.from('bv-hw-images').getPublicUrl(path).data.publicUrl
}

// ---- sets (kits) -------------------------------------------------------------

export function slug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || `set-${Date.now()}`
}

export async function saveKit(kit) {
  const row = { id: kit.id, drawer: kit.drawer, name: kit.name, short: kit.short, keywords: kit.keywords || '', active: kit.active !== false, sort: kit.sort ?? 0 }
  const items = kit.items.filter((i) => i.part_number && i.qty > 0)
  if (demoMode) {
    const c = demoCatalog()
    const i = c.kits.findIndex((k) => k.id === row.id)
    const full = { ...row, items }
    if (i >= 0) c.kits[i] = full
    else c.kits.push({ ...full, sort: c.kits.length })
    saveDemoCatalog(c)
    return
  }
  const { error } = await supabase.from('bv_hw_kits').upsert(row)
  if (error) throw error
  const del = await supabase.from('bv_hw_kit_items').delete().eq('kit_id', row.id)
  if (del.error) throw del.error
  if (items.length) {
    const ins = await supabase.from('bv_hw_kit_items').insert(items.map((i) => ({ kit_id: row.id, part_number: i.part_number, qty: i.qty })))
    if (ins.error) throw ins.error
  }
}

export async function deleteKit(id) {
  if (demoMode) {
    const c = demoCatalog()
    c.kits = c.kits.filter((k) => k.id !== id)
    saveDemoCatalog(c)
    return
  }
  const { error } = await supabase.from('bv_hw_kits').delete().eq('id', id)
  if (error) throw error
}

// ---- drawers -----------------------------------------------------------------

export async function saveDrawers(names, renames = {}) {
  if (demoMode) {
    const c = demoCatalog()
    for (const [from, to] of Object.entries(renames)) {
      for (const p of c.parts) if (p.drawer === from) p.drawer = to
      for (const k of c.kits) if (k.drawer === from) k.drawer = to
    }
    c.drawers = names
    saveDemoCatalog(c)
    return
  }
  for (const [from, to] of Object.entries(renames)) {
    const { error } = await supabase.from('bv_hw_drawers').update({ name: to }).eq('name', from)
    if (error) throw error
  }
  const { error } = await supabase.from('bv_hw_drawers').upsert(names.map((name, sort) => ({ name, sort })), { onConflict: 'name' })
  if (error) throw error
}

export async function deleteDrawer(name) {
  if (demoMode) {
    const c = demoCatalog()
    c.drawers = c.drawers.filter((d) => d !== name)
    saveDemoCatalog(c)
    return
  }
  const { error } = await supabase.from('bv_hw_drawers').delete().eq('name', name)
  if (error) throw error
}

// ---- techs -------------------------------------------------------------------

export async function getTechs() {
  if (demoMode) return demoTechs()
  const { data, error } = await supabase.from('bv_hw_techs').select('*').order('sort')
  if (error) throw error
  return data
}

export async function saveTech(tech) {
  if (demoMode) {
    const list = demoTechs()
    if (list.some((t) => t.name.toLowerCase() === tech.name.toLowerCase() && t.id !== tech.id)) throw new Error('That name is already on the list')
    const i = list.findIndex((t) => t.id === tech.id)
    if (i >= 0) list[i] = { ...list[i], ...tech }
    else list.push({ id: `t${Date.now()}`, active: true, sort: list.length, ...tech })
    save('demoTechs', list)
    return
  }
  const row = pick(tech, ['name', 'active', 'sort'])
  const res = tech.id
    ? await supabase.from('bv_hw_techs').update(row).eq('id', tech.id)
    : await supabase.from('bv_hw_techs').insert({ sort: 999, ...row })
  if (res.error) throw res.error.code === '23505' ? new Error('That name is already on the list') : res.error
}

// ---- settings ----------------------------------------------------------------

export async function getSettings() {
  if (demoMode) return demoSettings()
  const { data, error } = await supabase.from('bv_hw_settings').select('advisor_emails, cc_emails, from_email, updated_at').eq('id', 1).single()
  if (error) throw error
  return data
}

export async function saveSettings(s) {
  const row = { advisor_emails: s.advisor_emails, cc_emails: s.cc_emails, from_email: s.from_email || null }
  if (demoMode) {
    save('demoSettings', { ...load('demoSettings', {}), ...row })
    return
  }
  const { error } = await supabase.from('bv_hw_settings').update(row).eq('id', 1)
  if (error) throw error
}


// ---- history -----------------------------------------------------------------

export async function getHistory(ro = '') {
  if (demoMode) {
    const c = demoCatalog()
    const byPn = Object.fromEntries(c.parts.map((p) => [p.part_number, p]))
    return load('demoHistory', [])
      .filter((h) => !ro || h.ro.includes(ro))
      .map((h) => ({
        id: h.id,
        ro_number: h.ro,
        tech_name: h.tech,
        note: h.note,
        status: 'demo',
        sent_to: [],
        created_at: h.sentAt,
        lines: h.lines.map((l) => ({ ...l, name: byPn[l.part_number]?.name, unit: byPn[l.part_number]?.unit })),
      }))
  }
  let q = supabase.from('bv_pick_lists').select('*').order('created_at', { ascending: false }).limit(200)
  if (ro) q = q.ilike('ro_number', `%${ro}%`)
  const { data, error } = await q
  if (error) throw error
  return data
}
