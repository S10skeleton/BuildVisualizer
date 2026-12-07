// Guided add-part: one step at a time, each with a short guide, and Next stays locked
// until the step has what it needs (part number, photo, price, fitment...).
import { useState } from 'react'
import { CATEGORIES } from '../../shared/pipeline'
import { PART_STEPS, partProblems, stepProblems } from '../../shared/partRules'
import { PLATFORMS, fitmentText } from '../../shared/vehicles'
import { fileToJpeg } from '../lib/image'
import { money } from '../lib/quote'
import { Field, Thumb } from '../ui'

const MAX_EXTRA = 3
const blank = (id) => ({ id, brand: '', name: '', sku: '', category: '', fitment: [], years: {}, price: '', laborHrs: '', qty: 1, specs: {}, renderHint: '', image: '', photos: [], needs: [], needsNote: '', sourceUrl: '', active: true })

export default function AddPartWizard({ id, catalog, onSave, onClose }) {
  const [p, setP] = useState(() => blank(id))
  const [step, setStep] = useState(0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [tried, setTried] = useState(false)
  const cur = PART_STEPS[step]
  const problems = stepProblems(cur.id, p, catalog)
  const set = (k, v) => setP((x) => ({ ...x, [k]: v }))
  const setSpec = (k, v) => setP((x) => ({ ...x, specs: { ...x.specs, [k]: v } }))

  const next = () => {
    if (problems.length) { setTried(true); return }
    setTried(false)
    setStep((n) => Math.min(n + 1, PART_STEPS.length - 1))
  }
  const back = () => { setTried(false); setStep((n) => Math.max(0, n - 1)) }
  const save = async () => {
    const all = partProblems(p, catalog)
    if (all.length) { setErr(`Still missing: ${all.join(', ')}`); return }
    setBusy(true); setErr('')
    const clean = {
      ...p,
      brand: p.brand.trim(), name: p.name.trim(), sku: p.sku.trim(),
      price: Number(p.price), laborHrs: Number(p.laborHrs), qty: Number(p.qty) || 1,
      years: Object.fromEntries(Object.entries(p.years || {}).filter(([, v]) => Number(v)).map(([k, v]) => [k, Number(v)])),
      photos: p.photos.filter(Boolean),
      createdAt: Date.now(),
    }
    if (!Object.keys(clean.years).length) delete clean.years
    if (!clean.needs.length) { delete clean.needs; delete clean.needsNote }
    try { await onSave(clean) } catch (e) { setErr(e.message); setBusy(false) }
  }

  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal wizard" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Add a part">
        <div className="row spread">
          <div className="h2">Add a part</div>
          <button type="button" className="btn small ghost" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <ol className="wsteps" aria-label="Steps">
          {PART_STEPS.map((s, i) => (
            <li key={s.id} className={i === step ? 'on' : i < step ? 'done' : ''}>
              <button type="button" disabled={i > step} onClick={() => setStep(i)}><span className="n">{i < step ? '✓' : i + 1}</span><span className="t">{s.label}</span></button>
            </li>
          ))}
        </ol>
        <div className="guide">{cur.guide}</div>

        {cur.id === 'identity' && <>
          <div className="grid2" style={{ gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <Field label="Brand *"><input className="input" value={p.brand} onChange={(e) => set('brand', e.target.value)} placeholder="ARB" autoFocus /></Field>
            <Field label="Manufacturer part # *"><input className="input" value={p.sku} onChange={(e) => set('sku', e.target.value.toUpperCase())} placeholder="3450450" autoCapitalize="characters" /></Field>
          </div>
          <Field label="Part name, as it should read on the quote *"><input className="input" value={p.name} onChange={(e) => set('name', e.target.value)} placeholder="Classic Stubby Front Bumper" /></Field>
        </>}

        {cur.id === 'category' && <>
          <Field label="Type *">
            <select className="input" value={p.category} onChange={(e) => set('category', e.target.value)}>
              <option value="">Choose…</option>
              {Object.entries(CATEGORIES).map(([cid, c]) => <option key={cid} value={cid}>{c.label}</option>)}
            </select>
          </Field>
          {p.category === 'lift' && <Field label="Lift height in inches *"><input className="input" inputMode="decimal" value={p.specs.liftIn || ''} onChange={(e) => setSpec('liftIn', e.target.value)} placeholder="3.5" /></Field>}
          {p.category === 'tires' && <Field label="Tire size *"><input className="input" value={p.specs.tireSize || ''} onChange={(e) => setSpec('tireSize', e.target.value)} placeholder="37x12.50R17 or 315/70R17" /></Field>}
          {p.category === 'wheels' && <div className="grid2" style={{ gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <Field label="Wheel size / offset *"><input className="input" value={p.specs.wheelSize || ''} onChange={(e) => setSpec('wheelSize', e.target.value)} placeholder="17x9, -12mm" /></Field>
            <Field label="Finish / design"><input className="input" value={p.specs.finish || ''} onChange={(e) => setSpec('finish', e.target.value)} placeholder="matte black, 6-spoke" /></Field>
          </div>}
          {p.category === 'bumper_front' && (
            <div className="field"><span>Does it take a winch? *</span>
              <div className="row">
                <label className="row sub" style={{ gap: 6 }}><input type="radio" name="wm" checked={p.specs.winchMount === true} onChange={() => setSpec('winchMount', true)} /> Yes, winch-ready</label>
                <label className="row sub" style={{ gap: 6 }}><input type="radio" name="wm" checked={p.specs.winchMount === false} onChange={() => setSpec('winchMount', false)} /> No</label>
              </div>
            </div>
          )}
          {p.category && !CATEGORIES[p.category]?.pass && <div className="sub"><span className="tag">Note</span> This type shows on the quote but isn't drawn in renders.</div>}
        </>}

        {cur.id === 'photos' && <Photos p={p} set={set} />}

        {cur.id === 'price' && <>
          <div className="grid2" style={{ gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
            <Field label="Sell price each $ *"><input className="input" inputMode="decimal" value={p.price} onChange={(e) => set('price', e.target.value)} placeholder="895.95" /></Field>
            <Field label="Labor hrs each *"><input className="input" inputMode="decimal" value={p.laborHrs} onChange={(e) => set('laborHrs', e.target.value)} placeholder="3" /></Field>
            <Field label="Default qty"><input className="input" inputMode="numeric" value={p.qty} onChange={(e) => set('qty', e.target.value)} /></Field>
          </div>
          <div className="sub">Tip: tires and wheels usually default to 5 (with the spare).</div>
          <Field label="Where the price came from (link, optional)"><input className="input" value={p.sourceUrl} onChange={(e) => set('sourceUrl', e.target.value)} placeholder="https://…" inputMode="url" /></Field>
        </>}

        {cur.id === 'fitment' && <Fitment p={p} set={set} />}

        {cur.id === 'look' && <>
          <Field label={`How it looks installed${CATEGORIES[p.category]?.pass ? ' *' : ''}`}>
            <textarea className="input" rows={4} value={p.renderHint} onChange={(e) => set('renderHint', e.target.value)}
              placeholder="e.g. Short stubby steel bumper ending inside the tires, black textured powder coat, center winch mount with a hawse fairlead" />
          </Field>
        </>}

        {cur.id === 'review' && (
          <div className="stack" style={{ gap: 8 }}>
            <div className="row" style={{ alignItems: 'flex-start' }}>
              <Thumb src={p.image} label={p.brand} size={88} />
              <div className="stack" style={{ gap: 2 }}>
                <strong>{p.brand} {p.name}</strong>
                <div className="sub">#{p.sku} · {CATEGORIES[p.category]?.label}</div>
                <div className="sub">{money(p.price)} each · {Number(p.laborHrs) || 0} hr labor · default qty {p.qty}</div>
                <div className="sub">Fits: {fitmentText(p)}</div>
                {p.needs?.length > 0 && <div className="sub">Needs: {p.needs.map((c) => CATEGORIES[c]?.label).join(', ')}</div>}
                <div className="sub">{1 + p.photos.filter(Boolean).length} photo(s)</div>
              </div>
            </div>
            {p.renderHint && <div className="sub">“{p.renderHint}”</div>}
          </div>
        )}

        {tried && problems.length > 0 && <div className="error" role="alert">Still needed: {problems.join(', ')}</div>}
        {err && <div className="error" role="alert">{err}</div>}
        <div className="row spread wizard-nav">
          <button type="button" className="btn ghost" onClick={step ? back : onClose}>{step ? '← Back' : 'Cancel'}</button>
          {cur.id === 'review'
            ? <button type="button" className="btn primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'SAVE PART'}</button>
            : <button type="button" className={`btn primary${problems.length ? ' dim' : ''}`} onClick={next}>NEXT →</button>}
        </div>
      </div>
    </div>
  )
}

function Photos({ p, set }) {
  const [err, setErr] = useState('')
  const read = async (file) => {
    setErr('')
    try { return (await fileToJpeg(file, 1024, 0.9)).dataUrl } catch { setErr("Couldn't read that image. Try a JPG or PNG."); return null }
  }
  const main = async (file) => { if (file) { const d = await read(file); if (d) set('image', d) } }
  const extra = async (files) => {
    const room = MAX_EXTRA - p.photos.length
    const out = []
    for (const f of [...files].slice(0, room)) { const d = await read(f); if (d) out.push(d) }
    if (out.length) set('photos', [...p.photos, ...out])
  }
  return (
    <div className="stack">
      <div className="field">
        <span>Product photo *</span>
        <div className="row">
          <Thumb src={p.image} label={p.brand} size={120} />
          <div className="stack" style={{ gap: 6 }}>
            <label className="btn primary">{p.image ? 'Retake / replace' : 'Take or upload photo'}
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { main(e.target.files?.[0]); e.target.value = '' }} />
            </label>
            <label className="btn small">Choose from files
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => { main(e.target.files?.[0]); e.target.value = '' }} />
            </label>
          </div>
        </div>
      </div>
      <div className="field">
        <span>Extra photos (optional, up to {MAX_EXTRA}): other angles, installed shots</span>
        <div className="row">
          {p.photos.map((src, i) => (
            <span key={i} className="stack" style={{ gap: 4, alignItems: 'center' }}>
              <Thumb src={src} size={72} />
              <button type="button" className="btn small ghost danger" onClick={() => set('photos', p.photos.filter((_, j) => j !== i))}>Remove</button>
            </span>
          ))}
          {p.photos.length < MAX_EXTRA && (
            <label className="btn small">+ Add
              <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { extra(e.target.files || []); e.target.value = '' }} />
            </label>
          )}
        </div>
      </div>
      {err && <div className="error">{err}</div>}
    </div>
  )
}

function Fitment({ p, set }) {
  const toggle = (fid) => set('fitment', p.fitment.includes(fid) ? p.fitment.filter((f) => f !== fid) : [...p.fitment, fid])
  const toggleNeed = (c) => set('needs', p.needs.includes(c) ? p.needs.filter((x) => x !== c) : [...p.needs, c])
  return (
    <div className="stack">
      <div className="field"><span>Fits *</span>
        <div className="fitgrid">
          {PLATFORMS.map((pl) => (
            <label key={pl.id} className="row sub" style={{ gap: 6 }}>
              <input type="checkbox" checked={p.fitment.includes(pl.id)} onChange={() => toggle(pl.id)} />
              {pl.id === 'any' ? 'Any vehicle (universal)' : pl.label}
            </label>
          ))}
        </div>
      </div>
      <div className="grid2" style={{ gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <Field label="Only from model year (optional)"><input className="input" inputMode="numeric" value={p.years.from || ''} onChange={(e) => set('years', { ...p.years, from: e.target.value })} placeholder="2024" /></Field>
        <Field label="Through model year (optional)"><input className="input" inputMode="numeric" value={p.years.to || ''} onChange={(e) => set('years', { ...p.years, to: e.target.value })} placeholder="blank = current" /></Field>
      </div>
      <div className="field"><span>Can't install without (optional)</span>
        <div className="fitgrid">
          {Object.entries(CATEGORIES).filter(([c]) => c !== p.category && c !== 'other').map(([c, cat]) => (
            <label key={c} className="row sub" style={{ gap: 6 }}>
              <input type="checkbox" checked={p.needs.includes(c)} onChange={() => toggleNeed(c)} />{cat.label.replace(/ \(not rendered\)/, '')}
            </label>
          ))}
        </div>
      </div>
      {p.needs.length > 0 && <Field label="Why (shown to the advisor)"><input className="input" value={p.needsNote} onChange={(e) => set('needsNote', e.target.value)} placeholder="Kit ships without shocks" /></Field>}
    </div>
  )
}
