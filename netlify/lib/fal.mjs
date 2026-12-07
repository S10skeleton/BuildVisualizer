// Shared helpers for the render functions. The fal.ai and Gemini keys never leave the server.
import { ENDPOINT_RE } from '../../shared/models.js'
import { SUPABASE_KEY, SUPABASE_URL } from '../../shared/config.js'

const QUEUE = 'https://queue.fal.run/'

export function json(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

// Returns an error Response, or null when the request may spend credit.
// With Supabase configured, the caller must be signed in and on the staff list.
// Without it (demo deployments), a shared APP_PASSCODE is required instead.
export async function guard(req, env = process.env, cfg = { url: SUPABASE_URL, key: SUPABASE_KEY }, fetchImpl = fetch) {
  if (req.method !== 'POST') return json(405, { error: 'POST only' })
  if (!env.FAL_KEY && !env.GEMINI_API_KEY) return json(503, { code: 'no_key', error: 'No render key is set on the server (GEMINI_API_KEY or FAL_KEY)' })
  if (cfg.url && cfg.key) {
    const auth = req.headers.get('authorization') || ''
    if (!/^Bearer [\w.-]+$/.test(auth)) return json(401, { code: 'signed_out', error: 'Sign in to render' })
    // Advisors and admins only (techs can't spend render credit). bv_can_build arrived with the
    // Parts Picker migration; until it's applied, fall back to the plain staff check.
    const ask = (fn) => fetchImpl(`${cfg.url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: cfg.key, Authorization: auth, 'Content-Type': 'application/json' },
      body: '{}',
    })
    let res = await ask('bv_can_build')
    if (res.status === 404) res = await ask('bv_is_staff')
    if (!res.ok) return json(401, { code: 'signed_out', error: 'Your sign-in expired. Sign in again.' })
    if ((await res.json()) !== true) return json(403, { code: 'not_staff', error: 'This account can’t run renders (advisors and admins only)' })
    return null
  }
  if (!env.APP_PASSCODE) return json(503, { code: 'no_passcode', error: 'APP_PASSCODE is not set on the server, so renders are switched off' })
  if (req.headers.get('x-shop-code') !== env.APP_PASSCODE) return json(401, { code: 'bad_passcode', error: 'Wrong shop passcode (Settings)' })
  return null
}

export function isQueueUrl(u) {
  return typeof u === 'string' && u.startsWith(QUEUE) && !u.includes('..') && !/[?#@\s]/.test(u.slice(QUEUE.length))
}

export async function submit({ endpoint, input }, key, fetchImpl = fetch) {
  if (!ENDPOINT_RE.test(endpoint || '')) return json(400, { error: 'Unknown model endpoint' })
  if (!input || typeof input.prompt !== 'string' || !Array.isArray(input.image_urls)) return json(400, { error: 'Missing prompt or images' })
  const res = await fetchImpl(QUEUE + endpoint, {
    method: 'POST',
    headers: { Authorization: `Key ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) return json(502, { error: falError(data) || `fal.ai refused the job (${res.status})` })
  return json(200, { request_id: data.request_id, status_url: data.status_url, response_url: data.response_url })
}

export async function status({ status_url, response_url }, key, fetchImpl = fetch) {
  if (!isQueueUrl(status_url) || !isQueueUrl(response_url)) return json(400, { error: 'Bad job link' })
  const headers = { Authorization: `Key ${key}` }
  const sRes = await fetchImpl(status_url, { headers })
  const s = await sRes.json().catch(() => ({}))
  if (!sRes.ok) return json(502, { error: falError(s) || `fal.ai status error (${sRes.status})` })
  if (s.status !== 'COMPLETED') return json(200, { status: s.status, queue_position: s.queue_position })
  const rRes = await fetchImpl(response_url, { headers })
  const r = await rRes.json().catch(() => ({}))
  if (!rRes.ok) return json(200, { status: 'COMPLETED', images: [], error: falError(r) || `The model failed (${rRes.status})` })
  return json(200, { status: 'COMPLETED', images: (r.images || []).map((i) => ({ url: i.url, width: i.width, height: i.height })) })
}

// fal.ai's own message, labeled so nobody mistakes it for a Google error.
function falError(d) {
  if (!d) return ''
  let m = ''
  if (typeof d.detail === 'string') m = d.detail
  else if (Array.isArray(d.detail)) m = d.detail.map((x) => x.msg || JSON.stringify(x)).join('; ')
  else m = d.error || d.message || ''
  return m ? `fal.ai: ${m}` : ''
}
