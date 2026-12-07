// Shop database: Supabase tables + private bv-media bucket. Same API as dbLocal.
import { SEED_CATALOG } from '../data/seedCatalog'
import { withDefaults } from './common'
import { supabase } from './supabase'
import { collectStrings, mapStrings, refForDataUrl, rememberSigned, signedFor } from './media'

const BUCKET = 'bv-media'
const uploaded = new Set()
const WEEK = 60 * 60 * 24 * 7

function fail(error, what) {
  if (error) throw new Error(`${what}: ${error.message}`)
}

function dataUrlToBlob(dataUrl) {
  const [head, b64] = dataUrl.split(',')
  const type = /data:([^;]+)/.exec(head)?.[1] || 'image/jpeg'
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type })
}

// Upload inline images and swap them for sb: refs. Signed URLs go back to their refs too.
async function toStored(value) {
  return mapStrings(value, async (s) => {
    if (s.startsWith('data:image')) {
      const ref = refForDataUrl(s)
      if (!uploaded.has(ref)) {
        const blob = dataUrlToBlob(s)
        const { error } = await supabase.storage.from(BUCKET).upload(ref.slice(3), blob, { contentType: blob.type, upsert: false })
        if (error && !/exists|duplicate/i.test(error.message)) fail(error, 'Photo upload failed')
        uploaded.add(ref)
        rememberSigned(ref, s)
      }
      return ref
    }
    return s
  })
}

// Swap sb: refs for signed URLs the browser can show.
async function toDisplay(value) {
  const refs = [...collectStrings(value, (s) => s.startsWith('sb:') && !signedFor(s))]
  for (let i = 0; i < refs.length; i += 100) {
    const chunk = refs.slice(i, i + 100)
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(chunk.map((r) => r.slice(3)), WEEK)
    fail(error, 'Could not load photos')
    data.forEach((d, j) => { if (d.signedUrl) rememberSigned(chunk[j], d.signedUrl) })
  }
  return mapStrings(value, async (s) => (s.startsWith('sb:') ? signedFor(s) || s : s))
}

// Saved strings: a signed URL or data URL becomes its ref.
async function canonicalize(value) {
  const stored = await toStored(value)
  const marker = `/object/sign/${BUCKET}/`
  return mapStrings(stored, async (s) => {
    if (s.startsWith('https://') && s.includes(marker)) return `sb:${decodeURIComponent(s.split(marker)[1].split('?')[0])}`
    return s
  })
}

export async function listBuilds() {
  const { data, error } = await supabase.from('bv_builds').select('data').order('updated_at', { ascending: false }).limit(200)
  fail(error, 'Could not load builds')
  return toDisplay(data.map((r) => r.data))
}
export async function getBuild(id) {
  const { data, error } = await supabase.from('bv_builds').select('data').eq('id', id).maybeSingle()
  fail(error, 'Could not load the build')
  return data ? toDisplay(data.data) : null
}
export async function saveBuild(build) {
  const b = { ...build, updatedAt: Date.now() }
  const stored = await canonicalize(b)
  const { error } = await supabase.from('bv_builds').upsert({ id: b.id, data: stored, updated_at: new Date().toISOString() })
  fail(error, 'Could not save the build')
  return b
}
export async function deleteBuild(id) {
  const { error } = await supabase.from('bv_builds').delete().eq('id', id)
  fail(error, 'Could not delete the build')
}

export async function listCatalog() {
  const { data, error } = await supabase.from('bv_parts').select('data')
  fail(error, 'Could not load the catalog')
  let parts = data.map((r) => r.data)
  if (parts.length === 0 && (await isAdmin())) {
    const rows = SEED_CATALOG.map((p) => ({ id: p.id, data: { ...p, active: true } }))
    const { error: e2 } = await supabase.from('bv_parts').insert(rows)
    fail(e2, 'Could not seed the catalog')
    parts = rows.map((r) => r.data)
  }
  parts = await toDisplay(parts)
  return parts.sort((a, b) => a.category.localeCompare(b.category) || a.brand.localeCompare(b.brand))
}
export async function savePart(p) {
  const stored = await canonicalize(p)
  const { error } = await supabase.from('bv_parts').upsert({ id: p.id, data: stored, updated_at: new Date().toISOString() })
  fail(error, 'Could not save the part (admins only)')
}

// Build templates (packages). Advisors and admins can add and edit them.
// The starter templates are inserted by the bv_templates migration. Until that migration
// is applied, reads come back empty instead of failing.
export async function listTemplates() {
  const { data, error } = await supabase.from('bv_templates').select('data')
  if (error) {
    if (/bv_templates|does not exist|schema cache/i.test(error.message)) return []
    fail(error, 'Could not load templates')
  }
  const rows = data.map((r) => r.data)
  return rows.sort((a, b) => a.name.localeCompare(b.name))
}
export async function saveTemplate(t) {
  const row = { ...t, updatedAt: Date.now() }
  const { error } = await supabase.from('bv_templates').upsert({ id: t.id, data: row, updated_at: new Date().toISOString() })
  fail(error, 'Could not save the template')
}
export async function deleteTemplate(id) {
  const { error } = await supabase.from('bv_templates').delete().eq('id', id)
  fail(error, 'Could not delete the template')
}

export async function getSettings() {
  const { data, error } = await supabase.from('bv_settings').select('value').eq('id', 1).maybeSingle()
  fail(error, 'Could not load settings')
  const local = JSON.parse(localStorage.getItem('bv-local-settings') || '{}')
  return withDefaults({ ...(data?.value || {}), ...local })
}
export async function saveSettings(value) {
  // Per-computer choices stay on this computer; shop-wide ones go to the database (admins).
  const { passcode, ...shop } = value
  localStorage.setItem('bv-local-settings', JSON.stringify({ passcode }))
  const { error } = await supabase.from('bv_settings').update({ value: shop }).eq('id', 1)
  fail(error, 'Could not save settings (admins only)')
}

// Auth + staff
let meCache = null
export async function me() {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) { meCache = null; return null }
  if (meCache?.user_id === session.user.id) return meCache
  const { data } = await supabase.from('bv_staff').select('*').eq('user_id', session.user.id).maybeSingle()
  const metaName = (session.user.user_metadata?.name || '').trim()
  // The name someone set for themselves wins: the staff list only takes it where the database lets
  // them write it (admins), so for everyone else it can lag behind.
  meCache = data ? { ...data, name: metaName || (data.name || '').trim() } : { user_id: session.user.id, email: session.user.email, name: metaName, role: null }
  return meCache
}
/** The name shown for someone: their name, else the part of their email before the @. */
export const displayName = (u) => (u?.name || '').trim() || (u?.email || '').split('@')[0] || ''
/**
 * Set the signed-in person's own name. It goes on their login (anyone can change their own),
 * and on the staff list too where the database lets them (admins). The sign-in screen refreshes itself.
 */
export async function setMyName(name) {
  const clean = name.trim().slice(0, 60)
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Sign in first')
  await supabase.from('bv_staff').update({ name: clean }).eq('user_id', session.user.id)
  const { error } = await supabase.auth.updateUser({ data: { name: clean } })
  fail(error, 'Could not save your name')
  clearMe()
}
/** Ask for a name and save it. Returns true when saved. */
export async function askMyName(current = '') {
  const name = window.prompt('Your name, as techs and advisors will see it:', current)
  if (name == null || !name.trim()) return false
  await setMyName(name)
  return true
}
export const clearMe = () => { meCache = null }
async function isAdmin() { return (await me())?.role === 'admin' }

export async function listStaff() {
  const [s, i] = await Promise.all([
    supabase.from('bv_staff').select('*').order('created_at'),
    supabase.from('bv_invites').select('*').order('created_at'),
  ])
  fail(s.error, 'Could not load staff')
  return { staff: s.data, invites: i.data || [] }
}
export async function invite(email, role) {
  const { error } = await supabase.from('bv_invites').upsert({ email: email.trim().toLowerCase(), role })
  fail(error, 'Could not add the invite')
}
export async function cancelInvite(email) {
  const { error } = await supabase.from('bv_invites').delete().eq('email', email)
  fail(error, 'Could not remove the invite')
}
export async function setStaff(userId, patch) {
  const { error } = await supabase.from('bv_staff').update(patch).eq('user_id', userId)
  fail(error, 'Could not update staff')
}
export async function removeStaff(userId) {
  const { error } = await supabase.from('bv_staff').delete().eq('user_id', userId)
  fail(error, 'Could not remove staff')
}

export async function claimInvite() {
  const { data, error } = await supabase.rpc('bv_claim_invite')
  fail(error, 'Could not check your invite')
  clearMe()
  return data
}

// Customer share links ----------------------------------------------------------------
// The customer has no login, so the snapshot carries its own signed photo links, good for as
// long as the share link lasts. They are only reachable through the link's token.
const SHARE_COLS = 'id, token, build_id, status, fingerprint, created_at, expires_at, revoked_at, first_viewed_at, last_viewed_at, view_count, responded_at, responder_name, responder_note'

async function signForShare(value, seconds) {
  const stored = await canonicalize(value)
  const refs = [...collectStrings(stored, (s) => s.startsWith('sb:'))]
  const urls = new Map()
  for (let i = 0; i < refs.length; i += 100) {
    const chunk = refs.slice(i, i + 100)
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(chunk.map((r) => r.slice(3)), seconds)
    fail(error, 'Could not prepare the photos for the customer')
    data.forEach((d, j) => { if (d.signedUrl) urls.set(chunk[j], d.signedUrl) })
  }
  return mapStrings(stored, async (s) => (s.startsWith('sb:') ? urls.get(s) || '' : s))
}

export async function listShares({ buildId, since } = {}) {
  let q = supabase.from('bv_shares').select(SHARE_COLS).order('created_at', { ascending: false }).limit(500)
  if (buildId) q = q.eq('build_id', buildId)
  if (since) q = q.gte('created_at', since)
  const { data, error } = await q
  fail(error, 'Could not load customer links')
  return data
}
export async function createShare(buildId, snapshot, fingerprint, days) {
  const signed = await signForShare(snapshot, (days + 1) * 86400)
  const { data, error } = await supabase.rpc('bv_share_create', { p_build_id: buildId, p_snapshot: signed, p_fingerprint: fingerprint, p_days: days })
  fail(error, 'Could not make the customer link')
  return data
}
export async function revokeShare(id) {
  const { error } = await supabase.rpc('bv_share_revoke', { p_id: id })
  fail(error, 'Could not turn off the link')
}

// Tech hardware lists, by RO or by date --------------------------------------------------
export async function listPickLists({ ro, since } = {}) {
  let q = supabase.from('bv_pick_lists').select('id, ro_number, tech_name, note, lines, status, created_at').order('created_at', { ascending: false }).limit(500)
  if (ro) q = q.ilike('ro_number', ro)  // RO numbers are letters, digits and dashes only: no wildcards
  if (since) q = q.gte('created_at', since)
  const { data, error } = await q
  fail(error, 'Could not load hardware lists')
  return data
}
