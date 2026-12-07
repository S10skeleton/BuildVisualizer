import test from 'node:test'
import assert from 'node:assert/strict'
import { canon, collectStrings, mapStrings, refForDataUrl, rememberSigned } from '../src/lib/media.js'

test('same image keeps one key before and after a reload', () => {
  const data = 'data:image/jpeg;base64,' + 'A'.repeat(5000)
  const ref = refForDataUrl(data)
  assert.match(ref, /^sb:media\/[0-9a-z]+\.jpg$/)
  assert.equal(canon(data), ref)
  const signed = 'https://x.supabase.co/storage/v1/object/sign/bv-media/media/abc.jpg?token=t'
  rememberSigned(ref, signed)
  assert.equal(canon(signed), ref)
  assert.notEqual(refForDataUrl(data + 'B'), ref)
})

test('walks nested values', async () => {
  const v = { a: ['data:image/png;base64,xx', 'keep'], b: { c: 'sb:media/1.jpg' }, n: 3 }
  const out = await mapStrings(v, async (s) => s.toUpperCase())
  assert.deepEqual(out, { a: ['DATA:IMAGE/PNG;BASE64,XX', 'KEEP'], b: { c: 'SB:MEDIA/1.JPG' }, n: 3 })
  assert.deepEqual([...collectStrings(v, (s) => s.startsWith('sb:'))], ['sb:media/1.jpg'])
})
