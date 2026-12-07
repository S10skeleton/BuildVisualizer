import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanRo, latestByBuild, makeSnapshot, partsUsed, quoteFingerprint, shareState, shareUrl, isOpenBuild } from '../src/lib/share.js'

const settings = { shopName: '3D Offroad', laborRate: 150, taxRate: 0, disclaimer: 'Concept only.' }
const build = { id: 'abcdef123', ro: '10452', customer: { name: 'Sam Lee', phone: '555-1212', email: 's@x.com' }, notes: '' }
const lines = [
  { id: 'p1', brand: 'Fox', name: '2.5 Shocks', sku: 'F1', qty: 4, price: 300, image: 'https://cdn/x.jpg' },
  { id: 'c1', custom: true, desc: 'Fab work', qty: 1, price: 500 },
]
const t = { parts: 1700, hours: 6, labor: 900, tax: 0, total: 2600 }
const snap = (over = {}) => makeSnapshot({ build, vehicle: '2024 Jeep Wrangler', lines, totals: t, settings, renders: [{ label: 'Front 3/4', before: 'https://a/b.jpg', after: 'https://a/c.jpg' }], ...over })

test('snapshot keeps the quote and leaves out customer contact details', () => {
  const s = snap()
  assert.equal(s.quoteNo, 'ABCDEF')
  assert.equal(s.customer.name, 'Sam Lee')
  assert.equal(JSON.stringify(s).includes('555-1212'), false)
  assert.equal(JSON.stringify(s).includes('s@x.com'), false)
  assert.deepEqual(s.lines[1], { name: 'Fab work', brand: '', sku: '', qty: 1, price: 500, image: '' })
  assert.equal(s.totals.total, 2600)
})

test('fingerprint changes when the price or renders change, not otherwise', () => {
  const a = quoteFingerprint(snap())
  assert.equal(quoteFingerprint(snap()), a)
  assert.notEqual(quoteFingerprint(snap({ totals: { ...t, total: 2700 } })), a)
  assert.notEqual(quoteFingerprint(snap({ renders: [] })), a)
})

test('share states', () => {
  const now = Date.parse('2026-12-10T00:00:00Z')
  const base = { expires_at: '2026-12-20T00:00:00Z', status: 'pending' }
  assert.equal(shareState(null), 'none')
  assert.equal(shareState(base, now), 'sent')
  assert.equal(shareState({ ...base, first_viewed_at: '2026-12-09' }, now), 'viewed')
  assert.equal(shareState({ ...base, expires_at: '2026-12-01T00:00:00Z' }, now), 'expired')
  assert.equal(shareState({ ...base, revoked_at: '2026-12-09' }, now), 'revoked')
  assert.equal(shareState({ ...base, status: 'approved', expires_at: '2026-12-01T00:00:00Z' }, now), 'approved')
  assert.equal(shareUrl('tok', 'https://s.app'), 'https://s.app/q/tok')
})

test('newest link per build', () => {
  const m = latestByBuild([
    { build_id: 'a', id: 1, created_at: '2026-12-01' },
    { build_id: 'a', id: 2, created_at: '2026-12-03' },
    { build_id: 'b', id: 3, created_at: '2026-12-02' },
  ])
  assert.equal(m.get('a').id, 2)
  assert.equal(m.get('b').id, 3)
})

test('RO numbers and open builds', () => {
  assert.equal(cleanRo(' ro 10452-a!'), 'RO10452-A')
  assert.equal(cleanRo('x'.repeat(30)).length, 20)
  assert.equal(isOpenBuild({}), true)
  assert.equal(isOpenBuild({ status: 'done' }), false)
})

test('hardware used adds up by part number', () => {
  const used = partsUsed([
    { ro_number: '1', lines: [{ part_number: 'BC-16', name: 'Butt', qty: 10 }, { part_number: 'W-14', name: 'Wire', unit: 'ft', qty: 20 }] },
    { ro_number: '2', lines: [{ part_number: 'BC-16', name: 'Butt', qty: 5 }] },
  ])
  assert.deepEqual(used.map((p) => [p.part_number, p.qty, p.ros]), [['W-14', 20, ['1']], ['BC-16', 15, ['1', '2']]])
})
