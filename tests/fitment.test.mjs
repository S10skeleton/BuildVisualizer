import test from 'node:test'
import assert from 'node:assert/strict'
import { checkBuild, liftNeeded } from '../shared/fitment.js'
import { stepProblems, partProblems } from '../shared/partRules.js'

const jl = { platform: 'jl4', year: '2024', make: 'Jeep', model: 'Wrangler Unlimited', trim: 'Sport' }
const tire37 = { id: 't', brand: 'BFG', name: 'KO3', category: 'tires', fitment: ['any'], specs: { tireSize: '37x12.50R17' } }
const tire35 = { id: 't35', brand: 'BFG', name: 'KO3', category: 'tires', fitment: ['any'], specs: { tireSize: '35x12.50R17' } }
const lift35 = { id: 'l', brand: 'TeraFlex', name: 'Lift', category: 'lift', fitment: ['jl4'], specs: { liftIn: 3.5 } }
const lift2 = { id: 'l2', brand: 'X', name: 'Leveling', category: 'lift', fitment: ['jl4'], specs: { liftIn: 2 } }
const wheel18 = { id: 'w', brand: 'Method', name: '701', category: 'wheels', fitment: ['jl4'], specs: { wheelSize: '18x9' } }
const bumper = { id: 'b', brand: 'ARB', name: 'Stubby', category: 'bumper_front', fitment: ['jl4'], specs: { winchMount: true } }
const plainBumper = { id: 'pb', brand: 'Y', name: 'Plain', category: 'bumper_front', fitment: ['jl4'], specs: { winchMount: false } }
const winch = { id: 'x', brand: 'WARN', name: 'Winch', category: 'winch', fitment: ['any'] }
const codes = (parts, v = jl) => checkBuild({ vehicle: v, parts }).map((i) => `${i.level}:${i.title}`)

test('lift needed by tire size and trim', () => {
  assert.equal(liftNeeded(33, jl), 0)
  assert.equal(liftNeeded(35, jl), 2)
  assert.equal(liftNeeded(37, jl), 3.5)
  assert.equal(liftNeeded(35, { ...jl, trim: 'Rubicon' }), 0)
  assert.equal(liftNeeded(37, { platform: 'bronco4', trim: 'Raptor' }), 0)
})

test('37s with no lift is an error; enough lift is clean', () => {
  assert.ok(codes([tire37]).some((c) => c.startsWith('error:37" tires with no lift')))
  assert.ok(codes([tire37, lift2]).some((c) => c.startsWith('warn:37" tires on a 2" lift')))
  assert.ok(!codes([tire37, lift35]).some((c) => /lift/.test(c)))
  assert.ok(!codes([tire35, lift2]).some((c) => /lift/.test(c)))
})

test('wheel and tire rim mismatch', () => {
  assert.ok(codes([tire37, lift35, wheel18]).some((c) => c.startsWith("error:Tires and wheels don't match")))
})

test('winch and bumper', () => {
  assert.ok(codes([winch]).some((c) => c.includes('Winch with the factory bumper')))
  assert.ok(codes([winch, plainBumper]).some((c) => c.includes('Bumper may not take a winch')))
  assert.ok(codes([bumper]).some((c) => c.startsWith('info:Winch-ready bumper, no winch')))
  assert.deepEqual(codes([winch, bumper]), [])
})

test('needs, duplicates, wrong vehicle, big tire tips', () => {
  const noShocks = { ...lift35, needs: ['shocks'] }
  assert.ok(codes([noShocks]).some((c) => c.includes('needs shocks')))
  assert.ok(codes([lift35, lift2]).some((c) => c.startsWith('warn:Two lift')))
  const sliderNew = { id: 's', brand: 'RSE', name: 'Sliders', category: 'sliders', fitment: ['jl4'], years: { from: 2024 } }
  assert.ok(codes([sliderNew], { ...jl, year: '2020' }).some((c) => c.includes('may not fit')))
  assert.ok(codes([lift35], { platform: 'any' }).some((c) => c.includes('may not fit')))
  assert.ok(!codes([tire37], { platform: 'any' }).some((c) => c.includes('may not fit')))
  const all = codes([tire37, lift35])
  assert.ok(all.some((c) => c.startsWith('info:Re-gear')))
  assert.ok(all.some((c) => c.startsWith('info:Spare on the tailgate')))
  // errors sort first
  assert.ok(codes([tire37, bumper])[0].startsWith('error:'))
})

test('add-part steps require the basics', () => {
  const p = { id: 'n', brand: 'ARB', sku: '3450450', name: 'Stubby', category: 'bumper_front', specs: {}, fitment: [], price: '', laborHrs: '', qty: 1, image: '', renderHint: '' }
  assert.deepEqual(stepProblems('identity', p), [])
  assert.ok(stepProblems('identity', p, [{ id: 'old', brand: 'arb', sku: '3450450' }])[0].includes('already in the catalog'))
  assert.deepEqual(stepProblems('category', p), ['Whether it takes a winch'])
  assert.deepEqual(stepProblems('photos', p), ['Product photo'])
  assert.deepEqual(stepProblems('price', p), ['Price', 'Labor hours (0 if none)'])
  assert.deepEqual(stepProblems('price', { ...p, price: '10', laborHrs: '0' }), [])
  assert.deepEqual(stepProblems('fitment', p), ['At least one vehicle'])
  assert.deepEqual(stepProblems('fitment', { ...p, fitment: ['jl4'], years: { from: 2025, to: 2020 } }), ['Year range (from is after to)'])
  assert.deepEqual(stepProblems('look', p), ['A sentence on how it looks installed'])
  assert.deepEqual(stepProblems('look', { ...p, category: 'gears' }), [])
  assert.equal(partProblems({ ...p, specs: { winchMount: true }, image: 'x', price: 1, laborHrs: 0, fitment: ['jl4'], renderHint: 'Black stubby steel bumper' }).length, 0)
})
