// Demo-mode storage: everything lives in this browser's IndexedDB.
// When the Supabase project exists, swap these functions for Supabase calls.
import { SEED_CATALOG } from '../data/seedCatalog'
import { DEFAULT_MODEL } from '../../shared/models'

const DB_NAME = 'build-visualizer'
const STORES = ['builds', 'catalog', 'kv']
let dbPromise

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => {
        for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s, { keyPath: s === 'kv' ? 'key' : 'id' })
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  }
  return dbPromise
}

async function tx(store, mode, fn) {
  const db = await open()
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode)
    const s = t.objectStore(store)
    const req = fn(s)
    t.oncomplete = () => resolve(req?.result)
    t.onerror = () => reject(t.error)
  })
}

const getAll = (store) => tx(store, 'readonly', (s) => s.getAll())
const get = (store, key) => tx(store, 'readonly', (s) => s.get(key))
const put = (store, value) => tx(store, 'readwrite', (s) => s.put(value))
const del = (store, key) => tx(store, 'readwrite', (s) => s.delete(key))

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

// Builds
export async function listBuilds() {
  const all = await getAll('builds')
  return all.sort((a, b) => b.updatedAt - a.updatedAt)
}
export const getBuild = (id) => get('builds', id)
export async function saveBuild(build) {
  const b = { ...build, updatedAt: Date.now() }
  await put('builds', b)
  return b
}
export const deleteBuild = (id) => del('builds', id)

export function newBuild() {
  const now = Date.now()
  return {
    id: uid(), createdAt: now, updatedAt: now,
    customer: { name: '', phone: '', email: '' },
    vehicle: { year: '', make: '', model: '', trim: '', color: '', platform: 'jl4' },
    photos: {}, items: [], custom: [], renders: {}, notes: '',
  }
}

// Catalog
export async function listCatalog() {
  const seeded = await get('kv', 'catalogSeeded')
  if (!seeded) {
    for (const p of SEED_CATALOG) await put('catalog', { ...p, active: true })
    await put('kv', { key: 'catalogSeeded', value: true })
  }
  const all = await getAll('catalog')
  return all.sort((a, b) => a.category.localeCompare(b.category) || a.brand.localeCompare(b.brand))
}
export const savePart = (p) => put('catalog', p)
export const deletePart = (id) => del('catalog', id)

// Settings
export const DEFAULT_SETTINGS = {
  modelId: DEFAULT_MODEL,
  endpointOverrides: {},
  variants: 2,
  passcode: '',
  laborRate: 150,
  taxRate: 0,
  taxParts: true,
  shopName: '3D Offroad',
  shopAddress: '',
  shopPhone: '',
  shopEmail: '',
  disclaimer: 'Renderings are concept images made from your vehicle photos to show the planned build. Final appearance, fitment and stance may vary. Prices are estimates valid for 30 days and do not include taxes or fees unless shown.',
}
export async function getSettings() {
  const row = await get('kv', 'settings')
  return { ...DEFAULT_SETTINGS, ...(row?.value || {}) }
}
export const saveSettings = (value) => put('kv', { key: 'settings', value })
