// Render services and their image-edit models.
// Google Gemini is called directly with GEMINI_API_KEY; the fal.ai models go through one FAL_KEY.
// Ids and prices as listed by Google and fal.ai, Dec 2026. If a provider renames a model,
// change it in Settings > Advanced without a rebuild.

export const PROVIDERS = [
  { id: 'auto', label: 'Automatic (Google Gemini when its key is set, otherwise fal.ai)' },
  { id: 'gemini', label: 'Google Gemini (direct)' },
  { id: 'fal', label: 'fal.ai' },
]
export const DEFAULT_PROVIDER = 'auto'

// Models on Google's Gemini API (generativelanguage.googleapis.com). None of them has a free tier:
// the Google Cloud project behind the API key needs billing turned on.
export const GEMINI_MODELS = [
  {
    id: 'gemini-nano-banana-2.1',
    label: 'Nano Banana 2.1',
    maxRefs: 10,
    note: 'Default. Google’s current image model. About $0.05 per 2K image.',
  },
  {
    id: 'gemini-3-pro-image',
    label: 'Nano Banana Pro',
    maxRefs: 6,
    note: 'Slower and pricier (about $0.13 per image), best at hard edits. Takes at most 5 product photos.',
  },
  {
    id: 'gemini-3.1-flash-image',
    label: 'Nano Banana 2 (previous)',
    maxRefs: 10,
    note: 'Fallback if 2.1 misbehaves. About $0.10 per 2K image.',
  },
]
export const DEFAULT_GEMINI_MODEL = GEMINI_MODELS[0].id
export const GEMINI_MODEL_RE = /^[a-z0-9][a-z0-9.-]{2,80}$/

export function getGeminiModel(id) {
  return GEMINI_MODELS.find((m) => m.id === id) || GEMINI_MODELS[0]
}

// Aspect ratios Gemini accepts. Renders keep the shape of the customer's photo.
export const GEMINI_ASPECTS = ['1:1', '3:2', '2:3', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9']

export function nearestAspect(width, height) {
  if (!(width > 0 && height > 0)) return null
  const r = Math.log(width / height)
  let best = null
  let bestD = Infinity
  for (const a of GEMINI_ASPECTS) {
    const [w, h] = a.split(':').map(Number)
    const d = Math.abs(Math.log(w / h) - r)
    if (d < bestD) { best = a; bestD = d }
  }
  return best
}

// fal.ai models.

export const MODELS = [
  {
    id: 'nano-banana-2.1',
    label: 'Nano Banana 2.1 (Google)',
    endpoint: 'google/nano-banana-2.1/edit',
    maxRefs: 14,
    note: 'Default. Strong at keeping the rest of the photo untouched. About $0.06 per 2K image.',
    input: ({ prompt, imageUrls }) => ({
      prompt,
      image_urls: imageUrls,
      num_images: 1,
      resolution: '2K',
    }),
  },
  {
    id: 'gpt-image-2.5',
    label: 'GPT Image 2.5 Sunburst (OpenAI)',
    endpoint: 'openai/gpt-image-2.5/sunburst/edit',
    maxRefs: 16,
    note: 'Alternate. Stays close to the instruction. About $0.05 per high-quality image.',
    input: ({ prompt, imageUrls }) => ({
      prompt,
      image_urls: imageUrls,
      num_images: 1,
      quality: 'high',
    }),
  },
  {
    id: 'flux-2-pro',
    label: 'FLUX.2 [pro] (Black Forest Labs)',
    endpoint: 'fal-ai/flux-2-pro/edit',
    maxRefs: 9,
    note: 'Alternate. Cheapest; good color accuracy. About $0.03 to $0.06 per image.',
    input: ({ prompt, imageUrls }) => ({
      prompt,
      image_urls: imageUrls,
    }),
  },
  {
    id: 'nano-banana-2',
    label: 'Nano Banana 2 (Google, previous)',
    endpoint: 'fal-ai/nano-banana-2/edit',
    maxRefs: 14,
    note: 'Fallback if 2.1 is unavailable. About $0.08 per image.',
    input: ({ prompt, imageUrls }) => ({
      prompt,
      image_urls: imageUrls,
      num_images: 1,
    }),
  },
]

export const DEFAULT_MODEL = MODELS[0].id

export function getModel(id) {
  return MODELS.find((m) => m.id === id) || MODELS[0]
}

// Server-side guard: only fal endpoint ids of this shape are forwarded.
export const ENDPOINT_RE = /^[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9.-]*(\/[a-z0-9][a-z0-9.-]*){0,3}$/i
