import { randomUUID } from 'node:crypto'
import { guard, submit, json } from '../lib/fal.mjs'
import { validateJob } from '../lib/gemini.mjs'
import { jobStore, pickProvider } from '../lib/jobs.mjs'

export default async (req) => {
  const denied = await guard(req)
  if (denied) return denied
  const body = await req.json().catch(() => null)
  if (!body) return json(400, { error: 'Bad request' })

  // Older app versions send the fal.ai request on its own.
  if (body.endpoint) {
    if (!process.env.FAL_KEY) return json(503, { code: 'no_key', error: 'FAL_KEY is not set on the server' })
    return submit(body, process.env.FAL_KEY)
  }

  const provider = pickProvider(body.provider)
  if (!provider) {
    const need = body.provider === 'fal' ? 'FAL_KEY' : body.provider === 'gemini' ? 'GEMINI_API_KEY' : 'GEMINI_API_KEY or FAL_KEY'
    return json(503, { code: 'no_key', error: `${need} is not set on the server` })
  }
  if (provider === 'fal') {
    const fal = body.fal || {}
    const images = Array.isArray(body.images) ? body.images : []
    const input = { ...(fal.input || {}), image_urls: images }
    const res = await submit({ endpoint: fal.endpoint, input }, process.env.FAL_KEY)
    if (!res.ok) return res
    return json(200, { provider: 'fal', model: fal.endpoint, ...(await res.json()) })
  }

  const { job, error } = validateJob(body)
  if (error) return error
  const id = randomUUID()
  const store = jobStore()
  await store.setJSON(`in/${id}`, { ...job, createdAt: Date.now() })
  const site = process.env.URL || new URL(req.url).origin
  const kick = await fetch(`${site}/.netlify/functions/gemini-run-background`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id }),
  }).catch((e) => ({ ok: false, status: e.message }))
  if (!kick.ok && kick.status !== 202) {
    await store.delete(`in/${id}`).catch(() => {})
    return json(502, { error: `Could not start the Gemini render (${kick.status})` })
  }
  return json(200, { provider: 'gemini', model: job.model, job_id: id })
}
