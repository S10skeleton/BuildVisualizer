// Image-edit models reachable through one fal.ai key.
// Endpoint ids and price notes as listed on fal.ai, Oct 2026. If fal renames one,
// change it in Settings > Advanced without a rebuild.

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
