import test from 'node:test'
import assert from 'node:assert/strict'
import { activePasses, buildPassPrompt, partsForPass, tireDiameter } from '../shared/pipeline.js'

const lift = { id: 'l', brand: 'TeraFlex', name: 'Lift', sku: '1', category: 'lift', specs: { liftIn: 3.5 } }
const tires = { id: 't', brand: 'BFG', name: 'KO3', sku: '2', category: 'tires', specs: { tireSize: '37x12.50R17' }, image: 'data:tire' }
const wheels = { id: 'w', brand: 'Method', name: '701', sku: '3', category: 'wheels', specs: { wheelSize: '17x9', finish: 'matte black' } }
const rear = { id: 'r', brand: 'RSE', name: 'Rear bumper', sku: '4', category: 'bumper_rear' }
const winch = { id: 'x', brand: 'WARN', name: 'Winch', sku: '5', category: 'winch', image: 'data:winch' }
const shirt = { id: 's', brand: 'Shop', name: 'Shirt', sku: '6', category: 'other' }
const all = [lift, tires, wheels, rear, winch, shirt]

test('tire diameter', () => {
  assert.equal(tireDiameter('37x12.50R17'), 37)
  assert.equal(tireDiameter('35x12.5R17'), 35)
  assert.equal(tireDiameter('315/70R17'), 34.4)
  assert.equal(tireDiameter('weird'), null)
})

test('passes follow the angle', () => {
  assert.deepEqual(activePasses(all, 'front34').map((p) => p.id), ['stance', 'front'])
  assert.deepEqual(activePasses(all, 'rear34').map((p) => p.id), ['stance', 'sides'])
  assert.deepEqual(activePasses(all, 'side').map((p) => p.id), ['stance', 'sides'])
  assert.deepEqual(partsForPass(all, 'stance', 'side').map((p) => p.id), ['l', 't', 'w'])
})

test('prompt cites reference images in order and keeps specs', () => {
  const { prompt, images } = buildPassPrompt({
    vehicle: { year: 2024, make: 'Jeep', model: 'Wrangler', color: 'red' }, angle: 'side', passId: 'stance',
    parts: [lift, tires, wheels], baseImage: 'data:base',
  })
  assert.deepEqual(images, ['data:base', 'data:tire'])
  assert.match(prompt, /red 2024 Jeep Wrangler, seen from the side profile view/)
  assert.match(prompt, /3\.5-inch suspension lift/)
  assert.match(prompt, /about 37 inches tall/)
  assert.match(prompt, /exactly like the product in image 2/)
  assert.match(prompt, /Match the real Method 701/)
  assert.match(prompt, /change nothing else/)
})

test('reference images are capped', () => {
  const many = Array.from({ length: 5 }, (_, i) => ({ ...winch, id: `w${i}`, image: `data:${i}` }))
  const { images, prompt } = buildPassPrompt({ vehicle: {}, angle: 'front34', passId: 'front', parts: many, baseImage: 'b', maxRefs: 3 })
  assert.equal(images.length, 3)
  assert.equal((prompt.match(/Match the real/g) || []).length, 3)
})

import { liftInches, stanceLines, stanceMath, stockTireIn } from '../shared/stance.js'

test('stock tire size: entered, trim, then platform', () => {
  assert.equal(stockTireIn({ stockTire: '285/70R17' }).inches, 32.7)
  assert.equal(stockTireIn({ stockTire: '33' }).inches, 33)
  assert.equal(stockTireIn({ trim: 'Rubicon 392', platform: 'jl4' }).inches, 33)
  assert.equal(stockTireIn({ platform: 'jl4' }).inches, 32)
  assert.equal(stockTireIn({}).inches, 31.5)
})

test('lift height from specs or the part name', () => {
  assert.equal(liftInches({ specs: { liftIn: 2.5 } }), 2.5)
  assert.equal(liftInches({ name: 'Sport ST3 3.5" Suspension Lift' }), 3.5)
  assert.equal(liftInches({ name: 'Leveling kit' }), 0)
})

test('stance math: 3.5in lift on 37s over stock 33s', () => {
  const m = stanceMath({ vehicle: { trim: 'Rubicon', platform: 'jl4' }, parts: [lift, tires], mark: { x: 0.2, top: 0.6, bottom: 0.84 } })
  assert.equal(m.bodyRise, 5.5)
  assert.equal(m.gapChange, 1.5)
  assert.equal(m.photo.tireNow, 24)
  assert.equal(m.photo.tireNew, 26.9)
  assert.equal(m.photo.bodyRise, 4)
  const lines = stanceLines(m).join('\n')
  assert.match(lines, /5\.5 inches taller/)
  assert.match(lines, /26\.9% of the image height/)
  assert.deepEqual(stanceLines(stanceMath({ vehicle: {}, parts: [wheels] })), [])
})

test('stance prompt: lift photo not attached, guide image is image 2, no "change nothing else"', () => {
  const liftWithPhoto = { ...lift, image: 'data:kit' }
  const { prompt, images } = buildPassPrompt({
    vehicle: { platform: 'jl4' }, angle: 'side', passId: 'stance', parts: [liftWithPhoto, tires, wheels], baseImage: 'b',
    mark: { x: 0.2, top: 0.6, bottom: 0.84 }, guideImage: 'g',
  })
  assert.deepEqual(images, ['b', 'g', 'data:tire'])
  assert.match(prompt, /MOST IMPORTANT CHANGE: RIDE HEIGHT/)
  assert.match(prompt, /Image 2 is a sizing guide/)
  assert.match(prompt, /exactly like the product in image 3/)
  assert.doesNotMatch(prompt, /^Change nothing else/m)
})
