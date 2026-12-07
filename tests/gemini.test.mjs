import test from 'node:test'
import assert from 'node:assert/strict'
import { findImage, findText, generateContentBody, interactionsBody, runGemini, toInline, validateJob } from '../netlify/lib/gemini.mjs'
import { pickProvider } from '../netlify/lib/jobs.mjs'
import { guard } from '../netlify/lib/fal.mjs'
import { nearestAspect } from '../shared/models.js'

const IMG = 'data:image/jpeg;base64,' + 'A'.repeat(200)
const big = 'B'.repeat(500)

test('provider choice: Gemini by default when its key is set', () => {
  assert.equal(pickProvider('auto', { GEMINI_API_KEY: 'g', FAL_KEY: 'f' }), 'gemini')
  assert.equal(pickProvider(undefined, { FAL_KEY: 'f' }), 'fal')
  assert.equal(pickProvider('fal', { GEMINI_API_KEY: 'g', FAL_KEY: 'f' }), 'fal')
  assert.equal(pickProvider('fal', { GEMINI_API_KEY: 'g' }), null)
  assert.equal(pickProvider('gemini', { FAL_KEY: 'f' }), null)
  assert.equal(pickProvider('auto', {}), null)
})

test('guard accepts a Gemini-only setup', async () => {
  const req = new Request('https://x.test/f', { method: 'POST', headers: { 'x-shop-code': 'pc' } })
  assert.equal(await guard(req, { GEMINI_API_KEY: 'g', APP_PASSCODE: 'pc' }, { url: '', key: '' }), null)
})

test('validateJob', () => {
  const ok = validateJob({ prompt: 'lift it', images: [IMG, 'https://cdn.test/p.jpg'], gemini: { model: 'gemini-nano-banana-2.1', aspect: '4:3' } })
  assert.deepEqual(ok.job, { model: 'gemini-nano-banana-2.1', prompt: 'lift it', images: [IMG, 'https://cdn.test/p.jpg'], aspect: '4:3', imageSize: '2K' })
  assert.ok(validateJob({ prompt: 'x', images: [IMG], gemini: { model: '../evil' } }).error)
  assert.ok(validateJob({ prompt: 'x', images: ['http://plain.test/a.jpg'], gemini: { model: 'gemini-3-pro-image' } }).error)
  assert.ok(validateJob({ prompt: '', images: [IMG], gemini: { model: 'gemini-3-pro-image' } }).error)
  assert.equal(validateJob({ prompt: 'x', images: [IMG], gemini: { model: 'gemini-3-pro-image', aspect: '7:1' } }).job.aspect, null)
})

test('request bodies keep the image order the prompt cites', () => {
  const job = { model: 'm', prompt: 'p', images: [], aspect: '16:9', imageSize: '2K' }
  const inline = [{ mime_type: 'image/jpeg', data: 'a' }, { mime_type: 'image/png', data: 'b' }]
  const a = interactionsBody(job, inline)
  assert.deepEqual(a.input.map((x) => x.type), ['text', 'image', 'image'])
  assert.equal(a.input[2].data, 'b')
  assert.deepEqual(a.response_format, { type: 'image', mime_type: 'image/jpeg', image_size: '2K', aspect_ratio: '16:9' })
  const g = generateContentBody(job, inline)
  assert.equal(g.contents[0].parts[1].inline_data.data, 'a')
  assert.deepEqual(g.generationConfig.imageConfig, { imageSize: '2K', aspectRatio: '16:9' })
})

test('findImage reads either API’s answer', () => {
  assert.deepEqual(findImage({ steps: [{ type: 'model_output', content: [{ type: 'text', text: 'hi' }, { type: 'image', mime_type: 'image/jpeg', data: big }] }] }), { mime: 'image/jpeg', data: big })
  assert.deepEqual(findImage({ candidates: [{ content: { parts: [{ text: 'ok' }, { inlineData: { mimeType: 'image/png', data: big } }] } }] }), { mime: 'image/png', data: big })
  assert.equal(findImage({ steps: [{ type: 'model_output', content: [{ type: 'text', text: 'no' }] }] }), null)
  assert.match(findText({ steps: [{ content: [{ type: 'text', text: 'I can’t edit that' }] }] }), /can’t edit/)
})

test('toInline decodes data URLs and downloads links', async () => {
  assert.deepEqual(await toInline('data:image/png;base64,QUJD'), { mime_type: 'image/png', data: 'QUJD' })
  const fake = async () => new Response(Buffer.from('ABC'), { headers: { 'content-type': 'image/webp' } })
  assert.deepEqual(await toInline('https://cdn.test/a.webp', fake), { mime_type: 'image/webp', data: 'QUJD' })
  const html = async () => new Response('<html>', { headers: { 'content-type': 'text/html' } })
  await assert.rejects(toInline('https://cdn.test/a', html), /not an image/)
})

test('runGemini: Interactions first, generateContent if the shape is refused', async () => {
  const job = { model: 'gemini-nano-banana-2.1', prompt: 'p', images: [IMG], aspect: null, imageSize: '2K' }
  const calls = []
  const ok = async (url, init) => {
    calls.push(url)
    assert.equal(init.headers['x-goog-api-key'], 'k')
    return new Response(JSON.stringify({ steps: [{ type: 'model_output', content: [{ type: 'image', mime_type: 'image/jpeg', data: big }] }] }))
  }
  assert.equal((await runGemini(job, 'k', ok)).data, big)
  assert.ok(calls[0].endsWith('/v1beta/interactions'))

  const urls = []
  const fallback = async (url) => {
    urls.push(url)
    if (url.endsWith('/interactions')) return new Response(JSON.stringify({ error: { message: 'Invalid field response_format' } }), { status: 400 })
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: big } }] } }] }))
  }
  assert.equal((await runGemini(job, 'k', fallback)).mime, 'image/png')
  assert.ok(urls[1].endsWith('/models/gemini-nano-banana-2.1:generateContent'))

  const quota = async () => new Response(JSON.stringify({ error: { message: 'Quota exceeded for metric ... limit: 0' } }), { status: 429 })
  await assert.rejects(runGemini(job, 'k', quota), /quota/i)
  const badKey = async () => new Response(JSON.stringify({ error: { message: 'API key not valid. Please pass a valid API key.' } }), { status: 400 })
  await assert.rejects(runGemini(job, 'k', badKey), /GEMINI_API_KEY is not valid/)
})

test('nearestAspect', () => {
  assert.equal(nearestAspect(4032, 3024), '4:3')
  assert.equal(nearestAspect(1920, 1080), '16:9')
  assert.equal(nearestAspect(3000, 3000), '1:1')
  assert.equal(nearestAspect(0, 10), null)
})
