// VIN decode (via our Netlify function, falling back to NHTSA directly in local dev)
// and barcode scanning where the browser supports it (Chrome on Android, some desktops).
import { cleanVin, parseVpic } from '../../shared/vehicles'

export async function decodeVin(raw) {
  const vin = cleanVin(raw)
  try {
    const r = await fetch(`/.netlify/functions/vin-decode?vin=${vin}`)
    const type = r.headers.get('content-type') || ''
    if (type.includes('application/json')) {
      const body = await r.json()
      if (!r.ok) throw new Error(body.error || 'VIN decode failed')
      return body
    }
  } catch (e) {
    if (!(e instanceof TypeError)) throw e
  }
  // Local dev without Netlify functions: call vPIC from the browser.
  const r = await fetch(`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${vin}?format=json`)
  if (!r.ok) throw new Error(`The VIN service answered ${r.status}`)
  const body = await r.json()
  return parseVpic(body?.Results?.[0], vin)
}

export const canScan = () => typeof window !== 'undefined' && 'BarcodeDetector' in window

// Find a VIN barcode (Code 39 / Code 128 / Data Matrix / QR) in a photo. Returns the cleaned VIN or null.
export async function scanVinFromFile(file) {
  if (!canScan()) return null
  const formats = await window.BarcodeDetector.getSupportedFormats()
  const want = ['code_39', 'code_128', 'data_matrix', 'qr_code', 'pdf417'].filter((f) => formats.includes(f))
  const detector = new window.BarcodeDetector({ formats: want })
  const bitmap = await createImageBitmap(file)
  const codes = await detector.detect(bitmap)
  for (const c of codes) {
    const all = cleanVin(c.rawValue)
    const m = /[A-HJ-NPR-Z0-9]{17}/.exec(all)
    if (m) return m[0]
  }
  return null
}
