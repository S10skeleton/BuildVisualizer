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
  assert.match(prompt, /3\.5 inches above stock/)
  assert.match(prompt, /about 37 inches tall/)
  assert.match(prompt, /exactly like the product in image 2/)
  assert.match(prompt, /Match the real Method 701/)
  assert.match(prompt, /Change nothing else/)
})

test('reference images are capped', () => {
  const many = Array.from({ length: 5 }, (_, i) => ({ ...winch, id: `w${i}`, image: `data:${i}` }))
  const { images, prompt } = buildPassPrompt({ vehicle: {}, angle: 'front34', passId: 'front', parts: many, baseImage: 'b', maxRefs: 3 })
  assert.equal(images.length, 3)
  assert.equal((prompt.match(/Match the real/g) || []).length, 3)
})
