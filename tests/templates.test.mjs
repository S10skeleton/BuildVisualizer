import test from 'node:test'
import assert from 'node:assert/strict'
import { applyTemplate, templateFromBuild, templateTotal } from '../src/lib/templates.js'

const catalog = [{ id: 'a', price: 100, laborHrs: 1 }, { id: 'b', price: 50, laborHrs: 0 }]
const build = { vehicle: { platform: 'any' }, items: [{ partId: 'a', qty: 2 }], custom: [] }
const tpl = { id: 't', platforms: ['jl4'], items: [{ partId: 'a', qty: 1 }, { partId: 'b', qty: 5 }, { partId: 'gone', qty: 1 }], custom: [{ desc: 'Alignment', price: 0, laborHrs: 1.5 }] }

test('apply merges qty, skips missing parts, sets platform', () => {
  const { build: b, skipped } = applyTemplate(build, tpl, catalog)
  assert.deepEqual(b.items, [{ partId: 'a', qty: 2 }, { partId: 'b', qty: 5 }])
  assert.deepEqual(skipped, ['gone'])
  assert.equal(b.custom.length, 1)
  assert.equal(b.vehicle.platform, 'jl4')
  assert.equal(build.items[0].qty, 2) // original untouched
  // applying twice does not duplicate custom lines
  assert.equal(applyTemplate(b, tpl, catalog).build.custom.length, 1)
})

test('save and total', () => {
  const t = templateFromBuild({ ...build, vehicle: { platform: 'jl4' } }, '  Stage 1 ')
  assert.equal(t.name, 'Stage 1')
  assert.deepEqual(t.platforms, ['jl4'])
  assert.equal(templateTotal(tpl, catalog, 100), 100 + 100 + 250 + 150)
})
