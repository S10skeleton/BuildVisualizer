import { useState } from 'react'
import { Field } from '../ui'
import { PLATFORMS, checkVin, cleanVin, matchPlatforms, platformLabel } from '../../shared/vehicles'
import { canScan, decodeVin, scanVinFromFile } from '../lib/vin'
import { stockTireIn } from '../../shared/stance'

export default function StepVehicle({ build, mutate }) {
  const setC = (k, v) => mutate((b) => ({ ...b, customer: { ...b.customer, [k]: v } }))
  const setV = (k, v) => mutate((b) => ({ ...b, vehicle: { ...b.vehicle, [k]: v } }))
  const c = build.customer
  const v = build.vehicle
  const guesses = matchPlatforms(v)
  return (
    <div className="grid2">
      <section className="card stack">
        <h2 className="h2">Customer</h2>
        <Field label="Name"><input className="input" value={c.name} onChange={(e) => setC('name', e.target.value)} placeholder="Customer name" /></Field>
        <Field label="Phone"><input className="input" value={c.phone} onChange={(e) => setC('phone', e.target.value)} inputMode="tel" /></Field>
        <Field label="Email"><input className="input" value={c.email} onChange={(e) => setC('email', e.target.value)} inputMode="email" /></Field>
        <Field label="Notes for the quote (optional)">
          <textarea className="input" value={build.notes} onChange={(e) => mutate((b) => ({ ...b, notes: e.target.value }))} placeholder="e.g. Customer wants a winch-ready front end, keeps factory spare." />
        </Field>
      </section>
      <section className="card stack">
        <h2 className="h2">Vehicle</h2>
        <VinBox vehicle={v} mutate={mutate} />
        <Field label="Platform (filters the parts that fit)">
          <select className="input" value={v.platform} onChange={(e) => setV('platform', e.target.value)}>
            {PLATFORMS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </Field>
        {v.make && guesses.length > 0 && !guesses.includes(v.platform) && (
          <div className="sub"><span className="tag warn">Check</span> This looks like a {platformLabel(guesses[0])}.{' '}
            <button type="button" className="btn small" onClick={() => setV('platform', guesses[0])}>Use that</button>
          </div>
        )}
        <div className="grid2" style={{ gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <Field label="Year"><input className="input" value={v.year} onChange={(e) => setV('year', e.target.value)} inputMode="numeric" placeholder="2024" /></Field>
          <Field label="Make"><input className="input" value={v.make} onChange={(e) => setV('make', e.target.value)} placeholder="Jeep" /></Field>
          <Field label="Model"><input className="input" value={v.model} onChange={(e) => setV('model', e.target.value)} placeholder="Wrangler Unlimited" /></Field>
          <Field label="Trim"><input className="input" value={v.trim} onChange={(e) => setV('trim', e.target.value)} placeholder="Rubicon" /></Field>
        </div>
        <Field label="Paint color (helps the AI keep it right)"><input className="input" value={v.color} onChange={(e) => setV('color', e.target.value)} placeholder="Granite Crystal gray" /></Field>
        <Field label={`Tires on it now (size or inches; blank = about ${stockTireIn({ ...v, stockTire: '' }).inches} in for this vehicle)`}>
          <input className="input" value={v.stockTire || ''} onChange={(e) => setV('stockTire', e.target.value)} placeholder="285/70R17 or 33" />
        </Field>
      </section>
    </div>
  )
}

function VinBox({ vehicle: v, mutate }) {
  const [vin, setVin] = useState(v.vin || '')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null) // { kind: 'error' | 'warn' | 'ok', text }
  const clean = cleanVin(vin)
  const check = checkVin(clean)

  const apply = (d) => mutate((b) => {
    const cur = b.vehicle
    // Series often carries the body name vPIC leaves out of Model (e.g. "Unlimited").
    const model = d.model && d.series && !d.model.toLowerCase().includes(d.series.toLowerCase()) && d.series.length < 24
      ? `${d.model} ${d.series}` : d.model
    const next = {
      ...cur,
      vin: d.vin,
      year: d.year || cur.year,
      make: d.make || cur.make,
      model: model || cur.model,
      trim: d.trim || cur.trim,
      decoded: { body: d.body, drive: d.drive, engine: d.engine, doors: d.doors, at: Date.now() },
    }
    const hits = matchPlatforms({ ...d, model: d.model })
    next.platform = hits[0] || 'any'
    return { ...b, vehicle: next }
  })

  const decode = async (value = clean) => {
    setBusy(true); setMsg(null)
    try {
      const d = await decodeVin(value)
      if (!d.year && !d.make) throw new Error("That VIN didn't decode to a vehicle. Check it against the door sticker.")
      apply(d)
      const hits = matchPlatforms(d)
      setMsg(d.partial
        ? { kind: 'warn', text: `Decoded with a note from NHTSA: ${d.note || 'partial match'}. Check the fields below.` }
        : hits.length === 0
          ? { kind: 'warn', text: 'Decoded, but this vehicle isn\'t one of our platforms yet, so only universal parts will show.' }
          : { kind: 'ok', text: `Decoded. Parts are now filtered for a ${platformLabel(hits[0])}.` })
    } catch (e) {
      setMsg({ kind: 'error', text: e.message || 'VIN decode failed' })
    } finally {
      setBusy(false)
    }
  }

  const scan = async (file) => {
    if (!file) return
    setMsg(null)
    try {
      const found = await scanVinFromFile(file)
      if (!found) { setMsg({ kind: 'warn', text: "Couldn't find a VIN barcode in that photo. Get closer to the sticker in the door jamb, or type it." }); return }
      setVin(found)
      decode(found)
    } catch {
      setMsg({ kind: 'warn', text: "Couldn't read that photo. Type the VIN instead." })
    }
  }

  const hint = !clean ? '' : check.ok ? '' : check.reason === 'length' ? `${clean.length} of 17 characters` : check.reason === 'check' ? "This VIN's check digit doesn't add up. One character is probably off." : 'VINs use letters and numbers only'
  const d = v.decoded
  return (
    <div className="stack" style={{ gap: 6 }}>
      <Field label="VIN (fills in year, make, model and trim)">
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input className="input grow" value={vin} maxLength={20} autoCapitalize="characters" autoCorrect="off" spellCheck={false}
            style={{ fontFamily: 'ui-monospace, monospace', letterSpacing: 1 }} placeholder="17 characters, door jamb or windshield"
            onChange={(e) => setVin(e.target.value.toUpperCase())}
            onKeyDown={(e) => { if (e.key === 'Enter' && clean.length === 17) decode() }} />
          <button type="button" className="btn primary" disabled={busy || clean.length !== 17} onClick={() => decode()}>{busy ? 'Decoding…' : 'DECODE'}</button>
        </div>
      </Field>
      {canScan() && (
        <label className="btn small" style={{ alignSelf: 'flex-start' }}>
          Scan door-sticker barcode
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { scan(e.target.files?.[0]); e.target.value = '' }} />
        </label>
      )}
      {hint && <div className="sub"><span className="tag warn">VIN</span> {hint}</div>}
      {msg && <div className={msg.kind === 'error' ? 'error' : 'sub'}>{msg.kind !== 'error' && <span className={`tag ${msg.kind === 'ok' ? 'ok' : 'warn'}`}>{msg.kind === 'ok' ? 'VIN' : 'Note'}</span>} {msg.text}</div>}
      {d && v.vin && (
        <div className="sub">{[d.body, d.doors && `${d.doors}-door`, d.drive, d.engine].filter(Boolean).join(' · ')}</div>
      )}
    </div>
  )
}
