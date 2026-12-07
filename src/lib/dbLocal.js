// Demo-mode storage: everything lives in this browser's IndexedDB.
import { SEED_CATALOG } from '../data/seedCatalog'
import { DEFAULT_SETTINGS } from './common'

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
    const req = fn(t.objectStore(store))
    t.oncomplete = () => resolve(req?.result)
    t.onerror = () => reject(t.error)
  })
}
const getAll = (store) => tx(store, 'readonly', (s) => s.getAll())
const get = (store, key) => tx(store, 'readonly', (s) => s.get(key))
const put = (store, value) => tx(store, 'readwrite', (s) => s.put(value))
const del = (store, key) => tx(store, 'readwrite', (s) => s.delete(key))

export async function listBuilds() {
  return (await getAll('builds')).sort((a, b) => b.updatedAt - a.updatedAt)
}
export const getBuild = (id) => get('builds', id)
export async function saveBuild(build) {
  const b = { ...build, updatedAt: Date.now() }
  await put('builds', b)
  return b
}
export const deleteBuild = (id) => del('builds', id)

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

export async function getSettings() {
  const row = await get('kv', 'settings')
  return { ...DEFAULT_SETTINGS, ...(row?.value || {}) }
}
export const saveSettings = (value) => put('kv', { key: 'settings', value })

// Customer links and tech hardware lists live only in the shop database.
export async function listShares() { return [] }
export async function createShare() { throw new Error('Customer links need the shop database; this is demo mode.') }
export async function revokeShare() {}
export async function listPickLists() { return [] }
