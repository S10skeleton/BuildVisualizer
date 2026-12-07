import { getGeminiModel, getModel, nearestAspect } from '../../shared/models'
import { PASSES } from '../../shared/pipeline'
import { drawScaled, loadImage, toDataUrl } from './image'
import { supabase } from './supabase'

const POLL_MS = 3000
const TIMEOUT_MS = 5 * 60 * 1000
// A Gemini job may try two endpoints of up to 5 minutes each inside a 15-minute background function.
const GEMINI_TIMEOUT_MS = 13 * 60 * 1000

export class NoKeyError extends Error {}

async function call(path, body, settings) {
  const headers = { 'Content-Type': 'application/json', 'x-shop-code': settings.passcode || '' }
  if (supabase) {
    const { data } = await supabase.auth.getSession()
    if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`
  }
  let res
  try {
    res = await fetch(`/.netlify/functions/${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    })
  } catch {
    throw new NoKeyError('Render server not reachable')
  }
  const isJson = (res.headers.get('content-type') || '').includes('application/json')
  if (res.status === 404 || !isJson) throw new NoKeyError('Render server not deployed here')
  const data = await res.json().catch(() => ({}))
  if (res.status === 503 && data.code === 'no_key') throw new NoKeyError(data.error)
  if (!res.ok) throw new Error(data.error || `Render server error ${res.status}`)
  return data
}

/** How many images (base photo + product photos) one pass may send with the chosen render service. */
export function refsLimit(settings) {
  const fal = getModel(settings.modelId).maxRefs
  const gem = getGeminiModel(settings.geminiModel).maxRefs
  if (settings.provider === 'fal') return fal
  if (settings.provider === 'gemini') return gem
  return Math.min(fal, gem)
}

// The render request must stay under ~6 MB, so shrink any very large inline photo first.
const BIG = 1_500_000
async function slim(images) {
  return Promise.all(images.map(async (src) => {
    if (!src.startsWith('data:image') || src.length < BIG) return src
    try { return drawScaled(await loadImage(src), 1600, 0.85).dataUrl } catch { return src }
  }))
}

async function aspectOf(src) {
  try {
    const img = await loadImage(src)
    return nearestAspect(img.naturalWidth, img.naturalHeight)
  } catch {
    return null
  }
}

/** Run one variant through Google Gemini or fal.ai (the server picks per Settings). Returns { url, demo:false } or throws. */
export async function renderVariant({ settings, prompt, images, onStatus }) {
  const model = getModel(settings.modelId)
  const endpoint = settings.endpointOverrides?.[model.id] || model.endpoint
  const gemini = getGeminiModel(settings.geminiModel)
  const imgs = await slim(images.slice(0, refsLimit(settings)))
  const job = await call('render-submit', {
    provider: settings.provider || 'auto',
    prompt,
    images: imgs,
    gemini: { model: settings.geminiModelOverride?.trim() || gemini.id, aspect: await aspectOf(imgs[0]), imageSize: '2K' },
    // Photos travel once, in images; the server copies them into the fal.ai input if fal.ai runs the job.
    fal: { endpoint, input: model.input({ prompt, imageUrls: [] }) },
  }, settings)
  const start = Date.now()
  for (;;) {
    await new Promise((r) => setTimeout(r, POLL_MS))
    const s = await call('render-status', job.provider === 'gemini'
      ? { provider: 'gemini', job_id: job.job_id }
      : { status_url: job.status_url, response_url: job.response_url }, settings)
    onStatus?.(s.status, s.queue_position)
    if (s.status === 'COMPLETED') {
      if (!s.images?.length) throw new Error(s.error || 'The model returned no image')
      return { url: await toDataUrl(s.images[0].url), model: job.model || model.id, demo: false }
    }
    const limit = job.provider === 'gemini' ? GEMINI_TIMEOUT_MS : TIMEOUT_MS
    if (Date.now() - start > limit) throw new Error(`Render timed out after ${Math.round(limit / 60000)} minutes`)
  }
}

/** Placeholder render for demo mode: the base photo, stamped with what this pass would add. */
export async function demoVariant({ baseImage, passId, parts, variantIndex }) {
  const img = await loadImage(baseImage)
  const c = document.createElement('canvas')
  c.width = img.naturalWidth
  c.height = img.naturalHeight
  const ctx = c.getContext('2d')
  ctx.drawImage(img, 0, 0)
  const s = c.width / 1000
  const pass = PASSES.find((p) => p.id === passId)
  const lines = parts.map((p) => `${p.brand} ${p.name}`)
  const boxH = (70 + lines.length * 26) * s
  ctx.fillStyle = 'rgba(14,14,15,0.82)'
  ctx.fillRect(0, c.height - boxH, c.width, boxH)
  ctx.fillStyle = '#ff6a13'
  ctx.fillRect(0, c.height - boxH, 8 * s, boxH)
  ctx.font = `700 ${26 * s}px "Barlow Condensed", Arial Narrow, sans-serif`
  ctx.fillText(`DEMO RENDER · ${pass?.label?.toUpperCase()} · VERSION ${variantIndex + 1}`, 24 * s, c.height - boxH + 34 * s)
  ctx.fillStyle = '#f2f2f2'
  ctx.font = `500 ${18 * s}px Inter, sans-serif`
  lines.forEach((l, i) => ctx.fillText(`+ ${l}`, 24 * s, c.height - boxH + (64 + i * 26) * s))
  ctx.fillStyle = '#a8a8ad'
  ctx.font = `500 ${14 * s}px Inter, sans-serif`
  const note = 'Add GEMINI_API_KEY (or FAL_KEY) in Netlify to get real renders'
  ctx.fillText(note, c.width - ctx.measureText(note).width - 20 * s, c.height - 14 * s)
  return { url: c.toDataURL('image/jpeg', 0.85), model: 'demo', demo: true }
}
