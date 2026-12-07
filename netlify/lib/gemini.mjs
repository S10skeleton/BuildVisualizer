// Google Gemini (Nano Banana) image editing, called directly with GEMINI_API_KEY.
// A render can take longer than a normal Netlify function may run, so a job goes:
//   render-submit  -> saves the request in Netlify Blobs, starts gemini-run-background
//   gemini-run-background -> calls Gemini (up to 15 min), saves the image in Blobs
//   render-status  -> reports progress and hands the image back once
import { GEMINI_ASPECTS, GEMINI_MODEL_RE } from '../../shared/models.js'
import { json } from './fal.mjs'

const API = 'https://generativelanguage.googleapis.com/v1beta'
const MAX_IMAGES = 14
const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const CALL_TIMEOUT_MS = 5 * 60 * 1000 // two calls at most, inside the 15-minute background limit

export const JOB_ID_RE = /^[a-f0-9-]{36}$/

// Check a render request from the app and shape it into a job. Returns { job } or { error: Response }.
export function validateJob(body) {
  const g = body?.gemini || {}
  const model = g.model || ''
  if (!GEMINI_MODEL_RE.test(model)) return { error: json(400, { error: 'Unknown Gemini model' }) }
  if (typeof body.prompt !== 'string' || !body.prompt.trim()) return { error: json(400, { error: 'Missing prompt' }) }
  const images = body.images
  if (!Array.isArray(images) || !images.length || images.length > MAX_IMAGES || !images.every(isImageRef)) {
    return { error: json(400, { error: 'Missing or bad images' }) }
  }
  const aspect = GEMINI_ASPECTS.includes(g.aspect) ? g.aspect : null
  const imageSize = ['1K', '2K', '4K'].includes(g.imageSize) ? g.imageSize : '2K'
  return { job: { model, prompt: body.prompt, images, aspect, imageSize } }
}

function isImageRef(s) {
  return typeof s === 'string' && (/^data:image\/[a-z+.-]+;base64,/i.test(s) || /^https:\/\/[^\s]+$/i.test(s))
}

// Turn a data URL or https link into { mime_type, data } (base64).
export async function toInline(ref, fetchImpl = fetch) {
  const m = /^data:(image\/[a-z+.-]+);base64,(.*)$/is.exec(ref)
  if (m) return { mime_type: m[1].toLowerCase(), data: m[2] }
  const res = await fetchImpl(ref, { signal: AbortSignal.timeout(30_000) })
  if (!res.ok) throw new Error(`Could not download a reference photo (${res.status})`)
  const type = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
  if (!type.startsWith('image/')) throw new Error('A reference photo link is not an image')
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.length > MAX_IMAGE_BYTES) throw new Error('A reference photo is too large (over 10 MB)')
  return { mime_type: type, data: buf.toString('base64') }
}

// Request body for the Interactions API (Google's recommended endpoint for Nano Banana 2.1).
export function interactionsBody(job, inline) {
  const response_format = { type: 'image', mime_type: 'image/jpeg', image_size: job.imageSize }
  if (job.aspect) response_format.aspect_ratio = job.aspect
  return {
    model: job.model,
    input: [{ type: 'text', text: job.prompt }, ...inline.map((i) => ({ type: 'image', ...i }))],
    response_format,
  }
}

// Same request for the older generateContent endpoint, used only if Interactions refuses the request shape.
export function generateContentBody(job, inline) {
  const imageConfig = { imageSize: job.imageSize }
  if (job.aspect) imageConfig.aspectRatio = job.aspect
  return {
    contents: [{ role: 'user', parts: [{ text: job.prompt }, ...inline.map((i) => ({ inline_data: i }))] }],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig },
  }
}

// Find the first generated image anywhere in a Gemini response, whichever endpoint and casing it uses.
export function findImage(value, depth = 0) {
  if (!value || typeof value !== 'object' || depth > 12) return null
  const mime = value.mime_type || value.mimeType
  if (typeof value.data === 'string' && value.data.length > 100 && typeof mime === 'string' && mime.startsWith('image/')) {
    return { mime, data: value.data }
  }
  for (const v of Array.isArray(value) ? value : Object.values(value)) {
    const hit = findImage(v, depth + 1)
    if (hit) return hit
  }
  return null
}

// Text the model sent instead of an image (often the reason it refused).
export function findText(d) {
  const out = []
  const walk = (v, depth = 0) => {
    if (!v || typeof v !== 'object' || depth > 12) return
    if (typeof v.text === 'string' && v.type !== 'thought' && !v.thought) out.push(v.text)
    for (const x of Array.isArray(v) ? v : Object.values(v)) walk(x, depth + 1)
  }
  walk(d?.steps || d?.outputs || d?.candidates || d)
  const block = d?.promptFeedback?.blockReason || d?.candidates?.[0]?.finishReason
  if (block && block !== 'STOP') out.push(`(${block})`)
  return out.join(' ').trim().slice(0, 400)
}

export function geminiError(d, status) {
  const msg = d?.error?.message || d?.message || ''
  if (status === 429) return `Google rate limit or quota reached. ${msg}`.trim()
  if (/billing|free tier|FreeTier|limit: 0/i.test(msg)) return `Google says billing isn’t set up for this key: ${msg}`
  if (status === 400 && /API key not valid/i.test(msg)) return 'GEMINI_API_KEY is not valid. Check it in Netlify.'
  return msg || `Google refused the render (${status})`
}

async function post(url, key, body, fetchImpl, extraHeaders = {}) {
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json', ...extraHeaders },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
  })
  const data = await res.json().catch(() => ({}))
  return { res, data }
}

// Run one render. Returns { mime, data } or throws an Error with a message fit for the advisor.
export async function runGemini(job, key, fetchImpl = fetch) {
  const inline = []
  for (const ref of job.images) inline.push(await toInline(ref, fetchImpl))

  const a = await post(`${API}/interactions`, key, interactionsBody(job, inline), fetchImpl, { 'Api-Revision': '2026-05-20' })
  if (a.res.ok) {
    const img = findImage(a.data)
    if (img) return img
    throw new Error(noImage(a.data))
  }
  // Auth, quota and safety answers are final. A 400/404 may just mean this endpoint doesn't take
  // the request shape or the model, so try generateContent before giving up.
  if (a.res.status !== 400 && a.res.status !== 404) throw new Error(geminiError(a.data, a.res.status))
  if (/API key not valid|billing|free tier/i.test(a.data?.error?.message || '')) throw new Error(geminiError(a.data, a.res.status))

  const url = `${API}/models/${encodeURIComponent(job.model)}:generateContent`
  const b = await post(url, key, generateContentBody(job, inline), fetchImpl)
  if (!b.res.ok) throw new Error(geminiError(b.data, b.res.status) + ` (also: ${geminiError(a.data, a.res.status)})`)
  const img = findImage(b.data)
  if (img) return img
  throw new Error(noImage(b.data))
}

function noImage(d) {
  const t = findText(d)
  return t ? `Gemini returned no image: ${t}` : 'Gemini returned no image. Try again, or simplify the parts list for this pass.'
}
