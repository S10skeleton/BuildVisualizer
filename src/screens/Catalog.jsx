import { useEffect, useState } from 'react'
import { CATEGORIES } from '../../shared/pipeline'
import { PLATFORMS } from '../data/seedCatalog'
import { listCatalog, savePart, uid } from '../lib/db'
import { fileToJpeg } from '../lib/image'
import { money } from '../lib/quote'
import { Field, Thumb } from '../ui'
import { canAdmin, useUser } from '../App'

export default function Catalog() {
  const [parts, setParts] = useState([])
  const [edit, setEdit] = useState(null)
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
          <button type="button" className="btn primary" onClick={() => setEdit({ id: uid(), brand: '', name: '', sku: '', category: 'bumper_front', fitment: ['jl4'], price: 0, laborHrs: 0, qty: 1, specs: {}, renderHint: '', active: true })}>+ ADD PART</button>
        </div>}
      </div>
      {err && <div className="error">{err}</div>}
      {!admin && <div className="sub">Only admins can change the catalog.</div>}
      <div className="banner">Sample prices are retail listings from Dec 2026 and labor hours are rough guesses. Replace them with the shop's numbers before quoting real customers.</div>
      <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
        <table className="cat">
          <thead><tr><th></th><th>Part</th><th>Category</th><th>Part #</th><th className="num">Price</th><th className="num">Labor hrs</th><th>Photo</th><th></th></tr></thead>
          <tbody>
            {parts.map((p) => (
              <tr key={p.id} className={p.active === false ? 'off' : ''}>
                <td><Thumb src={p.image} label={p.brand} size={40} /></td>
                <td><strong>{p.brand}</strong> {p.name}</td>
                <td>{CATEGORIES[p.category]?.label}</td>
                <td>{p.sku}</td>
                <td className="num">{money(p.price)}</td>
                <td className="num">{p.laborHrs}</td>
                <td>{p.image ? <span className="tag ok">Yes</span> : <span className="tag warn">Missing</span>}</td>
                <td>{admin && <button type="button" className="btn small" onClick={() => setEdit(p)}>Edit</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {edit && <PartEditor part={edit} onSave={save} onClose={() => setEdit(null)} />}
    </main>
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
          <div className="row">{PLATFORMS.map((pl) => (
            <label key={pl.id} className="row sub" style={{ gap: 6 }}><input type="checkbox" checked={!!p.fitment?.includes(pl.id)} onChange={() => toggleFit(pl.id)} />{pl.id === 'any' ? 'Any vehicle' : pl.label}</label>
          ))}</div>
        </div>
        <div className="field">
          <span>Product photo (clean shot on a plain background works best)</span>
          <div className="row">
            <Thumb src={p.image} label={p.brand} size={88} />
            <label className="btn">Upload photo<input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => upload(e.target.files?.[0])} /></label>
            {p.image && <button type="button" className="btn ghost danger" onClick={() => set('image', '')}>Remove</button>}
          </div>
          {imgErr && <div className="error">{imgErr}</div>}
        </div>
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
