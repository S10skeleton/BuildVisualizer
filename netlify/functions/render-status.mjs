import { guard, status, json } from '../lib/fal.mjs'
import { JOB_ID_RE } from '../lib/gemini.mjs'
import { jobStore } from '../lib/jobs.mjs'

export default async (req) => {
  const denied = await guard(req)
  if (denied) return denied
  const body = await req.json().catch(() => null)
  if (!body) return json(400, { error: 'Bad request' })
  if (body.provider !== 'gemini') return status(body, process.env.FAL_KEY)

  const id = body.job_id
  if (!JOB_ID_RE.test(id || '')) return json(400, { error: 'Bad job id' })
  const store = jobStore()
  let out = await store.get(`out/${id}`, { type: 'json' })
  if (!out) {
    const waiting = await store.get(`in/${id}`, { type: 'json' })
    // The background run moves a job from in/ to out/, so look at out/ once more before calling it lost.
    if (!waiting) out = await store.get(`out/${id}`, { type: 'json' })
    if (!waiting && !out) return json(200, { status: 'COMPLETED', images: [], error: 'This render job was lost. Run the pass again.' })
    if (!out) return json(200, { status: 'IN_QUEUE' })
  }
  if (out.status === 'IN_PROGRESS') return json(200, { status: 'IN_PROGRESS' })
  await store.delete(`out/${id}`).catch(() => {})
  if (out.error) return json(200, { status: 'COMPLETED', images: [], error: out.error })
  return json(200, { status: 'COMPLETED', images: [{ url: `data:${out.mime};base64,${out.data}` }] })
}
