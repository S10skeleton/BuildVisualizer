import test from 'node:test'
import assert from 'node:assert/strict'
import { guard, isQueueUrl, status, submit } from '../netlify/lib/fal.mjs'

const req = (headers = {}, method = 'POST') => new Request('https://x.test/f', { method, headers })
const env = { FAL_KEY: 'k', APP_PASSCODE: 'pc' }

test('guard', async () => {
  assert.equal((await guard(req(), {}).json()).code, 'no_key')
  assert.equal((await guard(req(), { FAL_KEY: 'k' }).json()).code, 'no_passcode')
  assert.equal(guard(req({ 'x-shop-code': 'nope' }), env).status, 401)
  assert.equal(guard(req({ 'x-shop-code': 'pc' }), env), null)
  assert.equal(guard(req({}, 'GET'), env).status, 405)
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
