// Images live inline as data URLs while editing. In the cloud they are stored once in the private
// bv-media bucket under a content-hash path ("sb:media/<hash>.jpg") and shown through signed URLs.
// canon() maps any of those forms to one stable string, so render inputs keep the same fingerprint
// before and after a reload.

const hashCache = new Map()
const signedToRef = new Map()
const refToSigned = new Map()

export function cyrb53(str, seed = 0) {
  let h1 = 0xdeadbeef ^ seed
  let h2 = 0x41c6ce57 ^ seed
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

export function refForDataUrl(dataUrl) {
  let ref = hashCache.get(dataUrl)
  if (!ref) {
    const ext = dataUrl.startsWith('data:image/png') ? 'png' : dataUrl.startsWith('data:image/webp') ? 'webp' : 'jpg'
    ref = `sb:media/${cyrb53(dataUrl)}.${ext}`
    hashCache.set(dataUrl, ref)
  }
  return ref
}

export function canon(s) {
  if (!s) return ''
  if (s.startsWith('data:image')) return refForDataUrl(s)
  return signedToRef.get(s) || s
}

export function rememberSigned(ref, url) {
  signedToRef.set(url, ref)
  refToSigned.set(ref, url)
}
export const signedFor = (ref) => refToSigned.get(ref)

// Walk any JSON value and replace strings with fn(string).
export async function mapStrings(value, fn) {
  if (typeof value === 'string') return fn(value)
  if (Array.isArray(value)) return Promise.all(value.map((v) => mapStrings(v, fn)))
  if (value && typeof value === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(value)) out[k] = v === undefined ? undefined : await mapStrings(v, fn)
    return out
  }
  return value
}

export function collectStrings(value, test, into = new Set()) {
  if (typeof value === 'string') { if (test(value)) into.add(value) }
  else if (Array.isArray(value)) value.forEach((v) => collectStrings(v, test, into))
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => collectStrings(v, test, into))
  return into
}
