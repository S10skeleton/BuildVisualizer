import test from 'node:test'
import assert from 'node:assert/strict'
import { checkVin, cleanVin, matchPlatforms, parseVpic, partFits } from '../shared/vehicles.js'

test('VIN cleanup and check digit', () => {
  assert.equal(cleanVin(' 1m8gdm9a-xkp042788 '), '1M8GDM9AXKP042788')
  assert.equal(cleanVin('I1M8GDM9AXKP042788'), '1M8GDM9AXKP042788') // barcode leading I
  assert.equal(cleanVin('1M8GDM9AXKPO42788'), '1M8GDM9AXKP042788') // O typed for 0
  assert.deepEqual(checkVin('1M8GDM9AXKP042788'), { ok: true })
  assert.equal(checkVin('1M8GDM9A1KP042788').reason, 'check')
  assert.equal(checkVin('1M8GDM9AXKP04278').reason, 'length')
  assert.deepEqual(checkVin('WVWZZZ1JZXW000001'), { ok: true }) // non-NA VINs skip the check digit
})

test('vPIC result parsing', () => {
  const d = parseVpic({ ModelYear: '2021', Make: 'JEEP', Model: 'Wrangler', Series: 'Unlimited', Trim: 'Rubicon', Doors: '4', BodyClass: 'Sport Utility Vehicle (SUV)/Multi-Purpose Vehicle (MPV)', DriveType: '4WD/4-Wheel Drive/4x4', DisplacementL: '3.6', EngineCylinders: '6', FuelTypePrimary: 'Gasoline', ErrorCode: '0' }, 'X')
  assert.equal(d.make, 'Jeep')
  assert.equal(d.year, '2021')
  assert.equal(d.doors, 4)
  assert.equal(d.engine, '3.6L 6-cyl')
  assert.equal(d.partial, false)
  assert.equal(parseVpic({ ErrorCode: '1', ErrorText: '1 - Check Digit (9th position) does not calculate properly' }).partial, true)
})

test('platform matching', () => {
  assert.deepEqual(matchPlatforms({ year: 2021, make: 'Jeep', model: 'Wrangler', series: 'Unlimited' }), ['jl4'])
  assert.deepEqual(matchPlatforms({ year: 2021, make: 'Jeep', model: 'Wrangler', doors: 2 }), ['jl2'])
  assert.deepEqual(matchPlatforms({ year: 2015, make: 'Jeep', model: 'Wrangler', doors: 4 }), ['jk4'])
  assert.deepEqual(matchPlatforms({ year: 2018, make: 'Jeep', model: 'Wrangler JK', doors: 4 }), ['jk4'])
  assert.deepEqual(matchPlatforms({ year: 2018, make: 'Jeep', model: 'Wrangler', doors: 4 }), ['jl4'])
  assert.deepEqual(matchPlatforms({ year: 2023, make: 'Ford', model: 'Bronco', doors: 4 }), ['bronco4'])
  assert.deepEqual(matchPlatforms({ year: 2023, make: 'Ford', model: 'Bronco Sport', doors: 4 }), [])
  assert.deepEqual(matchPlatforms({ year: 2020, make: 'Toyota', model: 'Tacoma' }), ['tacoma3'])
  assert.deepEqual(matchPlatforms({ year: 2022, make: 'Jeep', model: 'Gladiator' }), ['jt'])
  assert.deepEqual(matchPlatforms({ year: 2022, make: 'Honda', model: 'Civic' }), [])
})

test('part fitment with year ranges', () => {
  const slider = { fitment: ['jl4'], years: { from: 2024 } }
  assert.equal(partFits(slider, { platform: 'jl4', year: '2024' }), true)
  assert.equal(partFits(slider, { platform: 'jl4', year: '2021' }), false)
  assert.equal(partFits(slider, { platform: 'bronco4', year: '2024' }), false)
  assert.equal(partFits({ fitment: ['any'] }, { platform: 'bronco4' }), true)
  assert.equal(partFits(slider, { platform: 'any' }), false) // unlisted vehicles only get universal parts
})
