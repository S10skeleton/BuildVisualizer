import { useEffect, useState } from 'react'
import { CATEGORIES } from '../../shared/pipeline'
import { PLATFORMS, fitmentText } from '../../shared/vehicles'
import { partProblems } from '../../shared/partRules'
import { deleteTemplate, getSettings, listCatalog, listTemplates, savePart, saveTemplate, uid } from '../lib/db'
import { templateTotal } from '../lib/templates'
import AddPartWizard from './AddPartWizard'
import { fileToJpeg } from '../lib/image'
import { money } from '../lib/quote'
import { Field, Thumb } from '../ui'
import { canAdmin, useUser } from '../App'

export default function Catalog() {
  const [parts, setParts] = useState([])
  const [edit, setEdit] = useState(null)
  const [adding, setAdding] = useState(null)
  const [err, setErr] = useState('')
  const admin = canAdmin(useUser())
  const load = () => listCatalog().then(setParts).catch((e) => setErr(e.message))
  useEffect(() => { load() }, [])

  const save = async (p) => {
    try { await savePart(p); setEdit(null); load() } catch (e) { setErr(e.message); setEdit(null) }
  }

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(parts, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'build-catalog.json'
    a.click()
  }
  const importJson = async (file) => {
    if (!file) return
    try {
      const rows = JSON.parse(await file.text())
      if (!Array.isArray(rows)) throw new Error()
      for (const r of rows) if (r.id && r.brand && r.name && r.category) await savePart(r)
      load()
    } catch {
      window.alert('That file is not a catalog export.')
    }
  }

  return (
    <main className="page">
      <div className="row spread">
        <div>
          <h1 className="h1">Catalog</h1>
          <div className="sub">Parts the advisors can put on a build. Product photos make renders accurate; prices and labor drive the quote.</div>
        </div>
        {admin && <div className="row">
          <label className="btn">Import<input type="file" accept="application/json" style={{ display: 'none' }} onChange={(e) => importJson(e.target.files?.[0])} /></label>
          <button type="button" className="btn" onClick={exportJson}>Export</button>
          <button type="button" className="btn primary" onClick={() => setAdding(uid())}>+ ADD PART</button>
        </div>}
      </div>
      {err && <div className="error">{err}</div>}
      {!admin && <div className="sub">Only admins can change the catalog.</div>}
      <div className="banner">Sample prices are retail listings from Dec 2026 and labor hours are rough guesses. Replace them with the shop's numbers before quoting real customers.</div>
      <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
        <table className="cat">
          <thead><tr><th></th><th>Part</th><th>Category</th><th>Part #</th><th className="num">Price</th><th className="num">Labor hrs</th><th>Fits</th><th>Ready?</th><th></th></tr></thead>
          <tbody>
            {parts.map((p) => (
              <tr key={p.id} className={p.active === false ? 'off' : ''}>
                <td><Thumb src={p.image} label={p.brand} size={40} /></td>
                <td><strong>{p.brand}</strong> {p.name}</td>
                <td>{CATEGORIES[p.category]?.label}</td>
                <td>{p.sku}</td>
                <td className="num">{money(p.price)}</td>
                <td className="num">{p.laborHrs}</td>
                <td className="sub">{fitmentText(p)}</td>
                <td><Ready part={p} catalog={parts} /></td>
                <td>{admin && <button type="button" className="btn small" onClick={() => setEdit(p)}>Edit</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {edit && <PartEditor part={edit} onSave={save} onClose={() => setEdit(null)} />}
      {adding && <AddPartWizard id={adding} catalog={parts} onClose={() => setAdding(null)}
        onSave={async (p) => { await savePart(p); setAdding(null); load() }} />}
      <TemplatesAdmin catalog={parts} />
    </main>
  )
}

function Ready({ part, catalog }) {
  const missing = partProblems(part, catalog)
  if (!missing.length) return <span className="tag ok">Ready</span>
  return <span className="tag warn" title={`Missing: ${missing.join(', ')}`}>Missing {missing.length === 1 ? missing[0].toLowerCase() : `${missing.length} items`}</span>
}

function TemplatesAdmin({ catalog }) {
  const [list, setList] = useState([])
  const [rate, setRate] = useState(0)
  const [err, setErr] = useState('')
  const load = () => listTemplates().then(setList).catch((e) => setErr(e.message))
  useEffect(() => { load(); getSettings().then((s) => setRate(Number(s.laborRate) || 0)).catch(() => {}) }, [])
  const byId = new Map(catalog.map((p) => [p.id, p]))
  const rename = async (t) => {
    const name = window.prompt('Template name', t.name)
    if (!name?.trim()) return
    const description = window.prompt('Short description (optional)', t.description || '') ?? t.description
    try { await saveTemplate({ ...t, name: name.trim(), description }); load() } catch (e) { setErr(e.message) }
  }
  const remove = async (t) => {
    if (!window.confirm(`Delete the template "${t.name}"? Builds made from it keep their parts.`)) return
    try { await deleteTemplate(t.id); load() } catch (e) { setErr(e.message) }
  }
  return (
    <section className="stack" style={{ marginTop: 24 }}>
      <div>
        <h2 className="h2">Build templates</h2>
        <div className="sub">Saved packages advisors can start a build from. Make one by building it on any build's Parts step and choosing Save under Templates.</div>
      </div>
      {err && <div className="error">{err}</div>}
      {list.length === 0 && <div className="card sub">No templates yet.</div>}
      <div className="list">
        {list.map((t) => {
          const missing = (t.items || []).filter((i) => !byId.has(i.partId)).length
          return (
            <div key={t.id} className="part tpl">
              <div className="info">
                <div className="name">{t.name}</div>
                <div className="meta">
                  {(t.items || []).map((i) => { const p = byId.get(i.partId); return p ? `${i.qty}× ${p.brand} ${p.name}` : null }).filter(Boolean).join(' · ')}
                  {missing > 0 && <> · <span className="tag warn">{missing} part(s) no longer in catalog</span></>}
                </div>
                {t.description && <div className="meta">{t.description}</div>}
              </div>
              <span className="price">{money(templateTotal(t, catalog, rate))}</span>
              <button type="button" className="btn small" onClick={() => rename(t)}>Rename</button>
              <button type="button" className="btn small ghost danger" onClick={() => remove(t)}>Delete</button>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function PartEditor({ part, onSave, onClose }) {
  const [p, setP] = useState(part)
  const [imgErr, setImgErr] = useState('')
  const set = (k, v) => setP((x) => ({ ...x, [k]: v }))
  const setSpec = (k, v) => setP((x) => ({ ...x, specs: { ...x.specs, [k]: v } }))
  const toggleFit = (id) => setP((x) => ({ ...x, fitment: x.fitment?.includes(id) ? x.fitment.filter((f) => f !== id) : [...(x.fitment || []), id] }))

  const upload = async (file) => {
    if (!file) return
    setImgErr('')
    try {
      const img = await fileToJpeg(file, 1024, 0.9)
      set('image', img.dataUrl)
    } catch {
      setImgErr("Couldn't read that image.")
    }
  }

  const valid = p.brand.trim() && p.name.trim()
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Edit part">
        <div className="h2">{part.brand ? 'Edit part' : 'New part'}</div>
        <div className="grid2" style={{ gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <Field label="Brand"><input className="input" value={p.brand} onChange={(e) => set('brand', e.target.value)} /></Field>
          <Field label="Part number"><input className="input" value={p.sku} onChange={(e) => set('sku', e.target.value)} /></Field>
        </div>
        <Field label="Name"><input className="input" value={p.name} onChange={(e) => set('name', e.target.value)} /></Field>
        <div className="grid2" style={{ gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 10 }}>
          <Field label="Category">
            <select className="input" value={p.category} onChange={(e) => set('category', e.target.value)}>
              {Object.entries(CATEGORIES).map(([id, c]) => <option key={id} value={id}>{c.label}</option>)}
            </select>
          </Field>
          <Field label="Price each $"><input className="input" inputMode="decimal" value={p.price} onChange={(e) => set('price', Number(e.target.value) || 0)} /></Field>
          <Field label="Labor hrs each"><input className="input" inputMode="decimal" value={p.laborHrs} onChange={(e) => set('laborHrs', Number(e.target.value) || 0)} /></Field>
          <Field label="Default qty"><input className="input" inputMode="numeric" value={p.qty} onChange={(e) => set('qty', Math.max(1, Number(e.target.value) || 1))} /></Field>
        </div>
        {p.category === 'lift' && <Field label="Lift height (inches)"><input className="input" inputMode="decimal" value={p.specs?.liftIn || ''} onChange={(e) => setSpec('liftIn', Number(e.target.value) || '')} /></Field>}
        {p.category === 'tires' && <Field label="Tire size (e.g. 37x12.50R17 or 315/70R17)"><input className="input" value={p.specs?.tireSize || ''} onChange={(e) => setSpec('tireSize', e.target.value)} /></Field>}
        {p.category === 'bumper_front' && <label className="row sub" style={{ gap: 6 }}><input type="checkbox" checked={!!p.specs?.winchMount} onChange={(e) => setSpec('winchMount', e.target.checked)} /> Winch-ready (has a winch mount)</label>}
        {p.category === 'wheels' && (
          <div className="grid2" style={{ gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <Field label="Wheel size / offset"><input className="input" value={p.specs?.wheelSize || ''} onChange={(e) => setSpec('wheelSize', e.target.value)} /></Field>
            <Field label="Finish / design"><input className="input" value={p.specs?.finish || ''} onChange={(e) => setSpec('finish', e.target.value)} /></Field>
          </div>
        )}
        <Field label="How it looks installed (goes into the AI prompt)">
          <textarea className="input" value={p.renderHint || ''} onChange={(e) => set('renderHint', e.target.value)} placeholder="Where it mounts, color, finish, shape. e.g. Full-width black steel bumper with a center winch mount" />
        </Field>
        <div className="field">
          <span>Fits</span>
          <div className="fitgrid">{PLATFORMS.map((pl) => (
            <label key={pl.id} className="row sub" style={{ gap: 6 }}><input type="checkbox" checked={!!p.fitment?.includes(pl.id)} onChange={() => toggleFit(pl.id)} />{pl.id === 'any' ? 'Any vehicle' : pl.label}</label>
          ))}</div>
        </div>
        <div className="grid2" style={{ gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <Field label="Only from model year (optional)"><input className="input" inputMode="numeric" value={p.years?.from || ''} onChange={(e) => set('years', { ...p.years, from: Number(e.target.value) || '' })} /></Field>
          <Field label="Through model year (optional)"><input className="input" inputMode="numeric" value={p.years?.to || ''} onChange={(e) => set('years', { ...p.years, to: Number(e.target.value) || '' })} /></Field>
        </div>
        <div className="field">
          <span>Can't install without (warns the advisor)</span>
          <div className="fitgrid">{Object.entries(CATEGORIES).filter(([c]) => c !== p.category && c !== 'other').map(([c, cat]) => (
            <label key={c} className="row sub" style={{ gap: 6 }}><input type="checkbox" checked={!!p.needs?.includes(c)} onChange={() => set('needs', p.needs?.includes(c) ? p.needs.filter((x) => x !== c) : [...(p.needs || []), c])} />{cat.label.replace(/ \(not rendered\)/, '')}</label>
          ))}</div>
        </div>
        {p.needs?.length > 0 && <Field label="Why (shown to the advisor)"><input className="input" value={p.needsNote || ''} onChange={(e) => set('needsNote', e.target.value)} /></Field>}
        <div className="field">
          <span>Product photo (clean shot on a plain background works best)</span>
          <div className="row">
            <Thumb src={p.image} label={p.brand} size={88} />
            <label className="btn">Upload photo<input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => upload(e.target.files?.[0])} /></label>
            {p.image && <button type="button" className="btn ghost danger" onClick={() => set('image', '')}>Remove</button>}
          </div>
          {imgErr && <div className="error">{imgErr}</div>}
        </div>
        {partProblems(p).length > 0 && <div className="sub"><span className="tag warn">Not ready</span> Missing: {partProblems(p).join(', ')}</div>}
        {p.sourceUrl && <div className="sub">Price source: <a href={p.sourceUrl} target="_blank" rel="noreferrer">listing</a></div>}
        <label className="row sub" style={{ gap: 6 }}><input type="checkbox" checked={p.active !== false} onChange={(e) => set('active', e.target.checked)} /> Available to advisors</label>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button type="button" className="btn primary" disabled={!valid} onClick={() => onSave(p)}>SAVE</button>
        </div>
      </div>
    </div>
  )
}
