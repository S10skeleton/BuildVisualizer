// Decode a VIN with NHTSA's free vPIC service. Runs server-side so the browser never
// depends on vPIC's CORS headers, and only passes through a well-formed 17-character VIN.
import { cleanVin, parseVpic } from '../../shared/vehicles.js'

const VPIC = 'https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/'

export default async (req) => {
  const vin = cleanVin(new URL(req.url).searchParams.get('vin') || '')
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) return json(400, { error: 'A VIN is 17 letters and numbers.' })
  try {
    const r = await fetch(`${VPIC}${vin}?format=json`, { signal: AbortSignal.timeout(10000) })
    if (!r.ok) return json(502, { error: `The VIN service answered ${r.status}. Try again, or fill the vehicle in by hand.` })
    const body = await r.json()
    return json(200, parseVpic(body?.Results?.[0], vin), { 'Cache-Control': 'public, max-age=86400' })
  } catch {
    return json(504, { error: "Couldn't reach the VIN service. Try again, or fill the vehicle in by hand." })
  }
}

function json(status, body, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })
}
