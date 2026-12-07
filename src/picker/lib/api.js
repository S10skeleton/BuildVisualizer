// Parts Picker data: the shop database when Build Visualizer is signed in to Supabase,
// otherwise (demo mode) the bundled catalog and this browser's storage.
import localCatalog from '../data/catalog.json'
import { cloud, supabase } from '../../lib/supabase'
import { matchVoice } from './voiceMatch'
import { load, save } from './store'

export { supabase }
export const demoMode = !cloud

const DEMO_TECHS = ['Shane', 'Tech 2', 'Tech 3']

// Demo mode reads whatever the demo admin saved in this browser, else the bundled list.
const demoCatalog = () => load('demoCatalog', null) || localCatalog

export async function loadCatalog() {
  if (demoMode) return demoCatalog()
  const [drawers, parts, kits, kitItems] = await Promise.all([
    supabase.from('bv_hw_drawers').select('name, sort').order('sort'),
    supabase.from('bv_hw_parts').select('part_number, name, description, drawer, unit, color, keywords, active, sort, image_url').order('sort'),
    supabase.from('bv_hw_kits').select('id, drawer, name, short, keywords, sort').eq('active', true).order('sort'),
    supabase.from('bv_hw_kit_items').select('kit_id, part_number, qty'),
  ])
  for (const r of [drawers, parts, kits, kitItems]) if (r.error) throw r.error
  const catalog = {
    drawers: drawers.data.map((d) => d.name),
    parts: parts.data,
    kits: kits.data.map((k) => ({ ...k, items: kitItems.data.filter((i) => i.kit_id === k.id) })),
  }
  save('catalogCache', catalog) // lets the app open with no signal in the back of the shop
  return catalog
}

export function cachedCatalog() {
  return demoMode ? demoCatalog() : load('catalogCache', null)
}

// Names for the "who's working?" picker: the shop's list plus the signed-in person.
export async function loadTechs(me) {
  let names
  if (demoMode) {
    const techs = load('demoTechs', null)
    names = techs ? techs.filter((t) => t.active).map((t) => t.name) : DEMO_TECHS
  } else {
    const { data, error } = await supabase.from('bv_hw_techs').select('name').eq('active', true).order('sort')
    if (error) throw error
    names = data.map((t) => t.name)
  }
  return me && !names.includes(me) ? [me, ...names] : names
}

async function authHeader() {
  const { data } = await supabase.auth.getSession()
  return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {}
}

async function post(path, body) {
  const res = await fetch(`/.netlify/functions/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
    body: JSON.stringify(body),
  })
  const isJson = (res.headers.get('content-type') || '').includes('application/json')
  const data = isJson ? await res.json().catch(() => ({})) : {}
  return { res, data, isJson }
}

// lines: [{ part_number, qty }]. Returns { ok, id, sentTo, saved } where saved means
// the list is in Send history but no email went out (email not set up yet).
export async function sendList({ ro, tech, note, lines }) {
  if (demoMode) {
    await new Promise((r) => setTimeout(r, 700))
    const record = { id: `demo-${Date.now()}`, ro, tech, note, lines, sentAt: new Date().toISOString() }
    save('demoHistory', [record, ...load('demoHistory', [])].slice(0, 50))
    return { ok: true, id: record.id, sentTo: null, demo: true }
  }
  const { res, data, isJson } = await post('pick-send', { ro, tech, note, lines })
  if (!isJson) throw new Error('The send server is not deployed here')
  if (!res.ok) throw new Error(data.error || `Send failed (${res.status})`)
  return { ok: true, id: data.id, sentTo: data.sent_to || null, saved: data.status === 'saved', notice: data.notice || null }
}

// Turns a spoken sentence into lines. Uses the AI matcher when the server has it,
// and falls back to the offline matcher if it doesn't (or the call fails).
export async function matchSpoken(transcript, catalog) {
  if (!demoMode) {
    try {
      const { res, data } = await post('pick-voice', { transcript })
      if (res.ok && Array.isArray(data?.lines)) return { lines: data.lines, source: 'ai' }
    } catch {
      /* fall through to offline matcher */
    }
  }
  return { lines: matchVoice(transcript, catalog), source: 'offline' }
}
