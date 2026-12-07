// Gemini render jobs, kept in Netlify Blobs between the submit, background and status functions.
import { getStore } from '@netlify/blobs'

export const jobStore = () => getStore({ name: 'gemini-renders', consistency: 'strong' })

// Which service runs this request: the app's choice, or Gemini whenever its key is set.
export function pickProvider(wanted, env = process.env) {
  if (wanted === 'fal') return env.FAL_KEY ? 'fal' : null
  if (wanted === 'gemini') return env.GEMINI_API_KEY ? 'gemini' : null
  return env.GEMINI_API_KEY ? 'gemini' : env.FAL_KEY ? 'fal' : null
}
