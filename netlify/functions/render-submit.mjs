import { guard, submit, json } from '../lib/fal.mjs'

export default async (req) => {
  const denied = await guard(req)
  if (denied) return denied
  const body = await req.json().catch(() => null)
  if (!body) return json(400, { error: 'Bad request' })
  return submit(body, process.env.FAL_KEY)
}
