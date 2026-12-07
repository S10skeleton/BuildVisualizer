// Background function (the "-background" name gives it up to 15 minutes). Only runs jobs that
// render-submit saved after checking the caller's sign-in, so it needs no sign-in of its own.
import { JOB_ID_RE, runGemini } from '../lib/gemini.mjs'
import { jobStore } from '../lib/jobs.mjs'

export default async (req) => {
  const { id } = await req.json().catch(() => ({}))
  if (!JOB_ID_RE.test(id || '')) return
  const store = jobStore()
  const job = await store.get(`in/${id}`, { type: 'json' })
  if (!job) return
  await store.setJSON(`out/${id}`, { status: 'IN_PROGRESS' })
  await store.delete(`in/${id}`)
  let result
  try {
    const img = await runGemini(job, process.env.GEMINI_API_KEY)
    result = { status: 'COMPLETED', mime: img.mime, data: img.data }
  } catch (e) {
    const msg = e.name === 'TimeoutError' ? 'Google took too long to answer. Try again.' : e.message
    result = { status: 'COMPLETED', error: /^Google/.test(msg) ? msg : `Google: ${msg}` }
  }
  await store.setJSON(`out/${id}`, result)
}
