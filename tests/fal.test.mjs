import test from 'node:test'
import assert from 'node:assert/strict'
import { guard, isQueueUrl, status, submit } from '../netlify/lib/fal.mjs'

const req = (headers = {}, method = 'POST') => new Request('https://x.test/f', { method, headers })
const env = { FAL_KEY: 'k', APP_PASSCODE: 'pc' }

const noSb = { url: '', key: '' }
test('guard: passcode mode', async () => {
  assert.equal((await (await guard(req(), {}, noSb)).json()).code, 'no_key')
  assert.equal((await (await guard(req(), { FAL_KEY: 'k' }, noSb)).json()).code, 'no_passcode')
  assert.equal((await guard(req({ 'x-shop-code': 'nope' }), env, noSb)).status, 401)
  assert.equal(await guard(req({ 'x-shop-code': 'pc' }), env, noSb), null)
  assert.equal((await guard(req({}, 'GET'), env, noSb)).status, 405)
})

test('guard: supabase mode', async () => {
  const sb = { url: 'https://sb.test', key: 'pk' }
  const staff = (answer, ok = true) => async (url, init) => {
    assert.equal(url, 'https://sb.test/rest/v1/rpc/bv_can_build')
    assert.equal(init.headers.apikey, 'pk')
    return new Response(JSON.stringify(answer), { status: ok ? 200 : 401 })
  }
  assert.equal((await guard(req(), env, sb, staff(true))).status, 401)
  assert.equal(await guard(req({ authorization: 'Bearer abc.def' }), env, sb, staff(true)), null)
  assert.equal((await guard(req({ authorization: 'Bearer abc.def' }), env, sb, staff(false))).status, 403)
  assert.equal((await guard(req({ authorization: 'Bearer abc.def' }), env, sb, staff({}, false))).status, 401)
})

test('guard: falls back to the staff check before the Parts Picker SQL is applied', async () => {
  const sb = { url: 'https://sb.test', key: 'pk' }
  const calls = []
  const fake = async (url) => {
    calls.push(url.split('/').pop())
    return url.endsWith('bv_can_build') ? new Response('{}', { status: 404 }) : new Response('true')
  }
  assert.equal(await guard(req({ authorization: 'Bearer abc.def' }), env, sb, fake), null)
  assert.deepEqual(calls, ['bv_can_build', 'bv_is_staff'])
})

test('queue url check', () => {
  assert.ok(isQueueUrl('https://queue.fal.run/google/nano-banana-2.1/requests/abc/status'))
  assert.ok(!isQueueUrl('https://evil.test/queue.fal.run/x'))
  assert.ok(!isQueueUrl('https://queue.fal.run/x?y=1'))
  assert.ok(!isQueueUrl('https://queue.fal.run@evil.test/x'))
})

test('submit forwards key and input', async () => {
  let seen
  const fake = async (url, init) => { seen = { url, init }; return new Response(JSON.stringify({ request_id: 'r1', status_url: 's', response_url: 'u' })) }
  const res = await submit({ endpoint: 'google/nano-banana-2.1/edit', input: { prompt: 'p', image_urls: ['a'] } }, 'KEY', fake)
  assert.equal(res.status, 200)
  assert.equal(seen.url, 'https://queue.fal.run/google/nano-banana-2.1/edit')
  assert.equal(seen.init.headers.Authorization, 'Key KEY')
  assert.deepEqual(await res.json(), { request_id: 'r1', status_url: 's', response_url: 'u' })
  const bad = await submit({ endpoint: '../../x', input: { prompt: 'p', image_urls: [] } }, 'KEY', fake)
  assert.equal(bad.status, 400)
})

test('status returns images when complete', async () => {
  const base = 'https://queue.fal.run/google/nano-banana-2.1/requests/r1'
  const fake = async (url) => url.endsWith('/status')
    ? new Response(JSON.stringify({ status: 'COMPLETED' }))
    : new Response(JSON.stringify({ images: [{ url: 'https://v3.fal.media/x.jpg', width: 1, height: 1 }] }))
  const res = await status({ status_url: `${base}/status`, response_url: base }, 'KEY', fake)
  const body = await res.json()
  assert.equal(body.status, 'COMPLETED')
  assert.equal(body.images[0].url, 'https://v3.fal.media/x.jpg')
  const pending = await status({ status_url: `${base}/status`, response_url: base }, 'KEY', async () => new Response(JSON.stringify({ status: 'IN_QUEUE', queue_position: 2 })))
  assert.deepEqual(await pending.json(), { status: 'IN_QUEUE', queue_position: 2 })
})
