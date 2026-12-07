import { useMemo, useState } from 'react'
import { PartThumb } from '../components/ui'
import { COLOR_NAMES, swatch } from '../lib/colors'
import { csvToObjects, toCsv } from '../lib/csv'
import { importParts, savePart, uploadPartImage } from '../lib/adminApi'
import { Field, Modal, PageHead, UNITS, download, errorText } from './kit'

const CSV_COLUMNS = ['part_number', 'name', 'description', 'drawer', 'unit', 'color', 'keywords', 'active']
const BLANK = { part_number: '', name: '', description: '', drawer: '', unit: 'each', color: 'gray', keywords: '', image_url: null, active: true }

function PartEditor({ part, drawers, onClose, onSaved }) {
  const isNew = !part.part_number
  const [p, setP] = useState({ ...BLANK, drawer: drawers[0] || '', ...part })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const set = (k) => (e) => setP({ ...p, [k]: e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e })

  async function onPhoto(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setBusy(true)
    setError(null)
    try {
      setP({ ...p, image_url: await uploadPartImage(p.part_number || 'new', file) })
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
      e.target.value = ''
    }
  }

  async function save() {
    const clean = { ...p, part_number: p.part_number.trim(), name: p.name.trim(), description: p.description.trim(), keywords: p.keywords.trim() }
    if (!clean.part_number) return setError('Part # is required')
    if (!clean.name) return setError('Name is required')
    if (!clean.drawer) return setError('Pick a drawer')
    if (isNew && !clean.image_url) return setError('Add a photo of the part so techs can recognize it in the drawer')
    setBusy(true)
    setError(null)
    try {
      await savePart(clean, isNew ? null : part.part_number)
      onSaved()
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  return (
    <Modal title={isNew ? 'Add part' : `Edit ${part.part_number}`} onClose={onClose}
      footer={<>
        <button type="button" className="abtn" onClick={onClose}>Cancel</button>
        <button type="button" className="abtn primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
      </>}>
      {isNew && (
        <div className="notice">
          New shop parts need: a <b>photo</b> (part on a plain surface, label visible), the <b>part #</b> printed on the bin or invoice,
          a short <b>name</b> techs will recognize, and the <b>drawer</b> it lives in.
        </div>
      )}
      <div className="row" style={{ gap: 14 }}>
        <PartThumb part={p} />
        <div className="stack" style={{ gap: 4 }}>
          <label className="abtn small" style={{ display: 'inline-flex', alignItems: 'center', cursor: 'pointer' }}>
            {p.image_url ? 'Change photo' : isNew ? 'Add photo (required)' : 'Add photo'}
            <input type="file" accept="image/*" onChange={onPhoto} className="sr-only" />
          </label>
          {p.image_url && <button type="button" className="linkbtn" style={{ textAlign: 'left' }} onClick={() => setP({ ...p, image_url: null })}>Remove photo</button>}
        </div>
      </div>
      <div className="fields2">
        <Field label="Part #" id="pn" hint={!isNew ? 'Changing it updates sets too. Old sent lists keep the old #.' : null}>
          <input id="pn" className="input" value={p.part_number} onChange={set('part_number')} autoCapitalize="characters" />
        </Field>
        <Field label="Name techs see" id="nm">
          <input id="nm" className="input" value={p.name} onChange={set('name')} placeholder='e.g. Ring 12-10 · 3/8" stud' />
        </Field>
      </div>
      <Field label="Full description (goes in the email)" id="ds">
        <input id="ds" className="input" value={p.description} onChange={set('description')} />
      </Field>
      <div className="fields2">
        <Field label="Drawer" id="dr">
          <select id="dr" className="input" value={p.drawer} onChange={set('drawer')}>
            {drawers.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </Field>
        <Field label="Billed per" id="un">
          <select id="un" className="input" value={p.unit} onChange={set('unit')}>
            {UNITS.map((u) => <option key={u} value={u}>{u === 'each' ? 'each (piece)' : u === 'ft' ? 'foot' : u}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Spoken words (for voice)" id="kw" hint="Words a tech might say for this part: butt, yellow, deutsch, zip tie…">
        <input id="kw" className="input" value={p.keywords} onChange={set('keywords')} />
      </Field>
      <div className="field">
        <span className="label">Icon color (when there's no photo)</span>
        <div className="swatches" role="radiogroup" aria-label="Icon color">
          {COLOR_NAMES.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={p.color === c} aria-label={c} title={c}
              className={p.color === c ? 'on' : ''} style={{ background: swatch(c), borderColor: c === 'black' ? '#5A5C61' : undefined }}
              onClick={() => setP({ ...p, color: c })} />
          ))}
        </div>
      </div>
      <label className="toggle"><input type="checkbox" checked={p.active} onChange={set('active')} /> Show in tech app</label>
      {error && <div className="error" role="alert">{error}</div>}
    </Modal>
  )
}

function parseActive(v) {
  return !/^(false|no|0|hidden|n)$/i.test(String(v ?? '').trim())
}

function ImportModal({ catalog, onClose, onDone }) {
  const [plan, setPlan] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  async function onFile(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setError(null)
    try {
      const rows = csvToObjects(await file.text())
      if (!rows.length) throw new Error('That file has no rows')
      if (!('part_number' in rows[0])) throw new Error('First row must be headers, including part_number')
      const byPn = Object.fromEntries(catalog.parts.map((p) => [p.part_number, p]))
      const problems = []
      const out = []
      const seen = new Set()
      rows.forEach((r, i) => {
        const pn = r.part_number
        if (!pn) return problems.push(`Row ${i + 2}: no part_number`)
        if (seen.has(pn)) return problems.push(`Row ${i + 2}: ${pn} is listed twice`)
        seen.add(pn)
        const old = byPn[pn]
        const name = r.name || old?.name || r.description
        const drawer = r.drawer || old?.drawer
        if (!name) return problems.push(`Row ${i + 2}: ${pn} has no name or description`)
        if (!drawer) return problems.push(`Row ${i + 2}: ${pn} has no drawer`)
        const unit = UNITS.includes(r.unit) ? r.unit : old?.unit || 'each'
        const color = COLOR_NAMES.includes(r.color) ? r.color : old?.color || 'gray'
        const next = {
          part_number: pn, name, drawer, unit, color,
          description: r.description ?? old?.description ?? '',
          keywords: r.keywords ?? old?.keywords ?? '',
          active: 'active' in r ? parseActive(r.active) : old?.active ?? true,
        }
        const changed = !old || ['name', 'description', 'drawer', 'unit', 'color', 'keywords', 'active'].some((k) => String(old[k] ?? '') !== String(next[k]))
        if (changed) out.push({ row: next, isNew: !old })
      })
      const newDrawers = [...new Set(out.map((o) => o.row.drawer))].filter((d) => !catalog.drawers.includes(d))
      setPlan({ out, problems, newDrawers, total: rows.length })
    } catch (err) {
      setError(errorText(err))
    } finally {
      e.target.value = ''
    }
  }

  async function apply() {
    setBusy(true)
    try {
      await importParts(plan.out.map((o) => o.row), plan.newDrawers)
      onDone()
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  const added = plan?.out.filter((o) => o.isNew).length ?? 0
  const updated = (plan?.out.length ?? 0) - added
  return (
    <Modal title="Import parts from a spreadsheet" onClose={onClose}
      footer={<>
        <button type="button" className="abtn" onClick={onClose}>Cancel</button>
        <button type="button" className="abtn primary" disabled={!plan?.out.length || busy} onClick={apply}>
          {busy ? 'Importing…' : plan ? `Import ${plan.out.length} ${plan.out.length === 1 ? 'part' : 'parts'}` : 'Import'}
        </button>
      </>}>
      <div className="sub">
        Save the sheet as CSV with a header row. Needs <b>part_number</b>; also reads name, description, drawer, unit,
        color, keywords and active. Parts already here are updated, new ones are added, nothing is deleted.
        Tip: use Export first to get a file in the right shape.
      </div>
      <label className="abtn" style={{ display: 'inline-flex', alignItems: 'center', alignSelf: 'flex-start', cursor: 'pointer' }}>
        Choose CSV file
        <input type="file" accept=".csv,text/csv" className="sr-only" onChange={onFile} />
      </label>
      {plan && (
        <div className="stack">
          <div>{plan.total} rows read: <b>{added}</b> new, <b>{updated}</b> changed, {plan.total - plan.out.length - plan.problems.length} unchanged.</div>
          {plan.newDrawers.length > 0 && <div className="notice">New drawers will be created: {plan.newDrawers.join(', ')}</div>}
          {plan.problems.length > 0 && (
            <div className="error">Skipped:<br />{plan.problems.slice(0, 8).map((p) => <span key={p}>{p}<br /></span>)}{plan.problems.length > 8 && `…and ${plan.problems.length - 8} more`}</div>
          )}
        </div>
      )}
      {error && <div className="error" role="alert">{error}</div>}
    </Modal>
  )
}

export default function PartsPage({ catalog, reload }) {
  const [q, setQ] = useState('')
  const [drawer, setDrawer] = useState('')
  const [showHidden, setShowHidden] = useState(true)
  const [editing, setEditing] = useState(null)
  const [importing, setImporting] = useState(false)

  const rows = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean)
    return catalog.parts
      .filter((p) => (showHidden || p.active) && (!drawer || p.drawer === drawer))
      .filter((p) => words.every((w) => `${p.part_number} ${p.name} ${p.description} ${p.keywords}`.toLowerCase().includes(w)))
      .sort((a, b) => catalog.drawers.indexOf(a.drawer) - catalog.drawers.indexOf(b.drawer) || a.sort - b.sort)
  }, [catalog, q, drawer, showHidden])

  const hidden = catalog.parts.filter((p) => !p.active).length
  return (
    <>
      <PageHead title="PARTS" sub={`${catalog.parts.length} parts · ${catalog.drawers.length} drawers · ${hidden} hidden`}>
        <button type="button" className="abtn" onClick={() => setImporting(true)}>Import CSV</button>
        <button type="button" className="abtn" onClick={() => download('parts.csv', toCsv(catalog.parts, CSV_COLUMNS))}>Export CSV</button>
        <button type="button" className="abtn primary" onClick={() => setEditing({})}>+ Add part</button>
      </PageHead>

      <div className="toolbar">
        <label className="sr-only" htmlFor="ps">Search parts</label>
        <input id="ps" className="input" type="search" placeholder="Search part # or name" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: '1 1 220px' }} />
        <label className="sr-only" htmlFor="pd">Drawer</label>
        <select id="pd" className="input" value={drawer} onChange={(e) => setDrawer(e.target.value)}>
          <option value="">All drawers</option>
          {catalog.drawers.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <label className="toggle"><input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} /> Show hidden</label>
      </div>

      <div className="table-wrap">
        <table className="atable">
          <thead><tr><th>Photo</th><th>Part #</th><th>Name</th><th>Description</th><th>Drawer</th><th>Per</th><th>Status</th><th /></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.part_number} className={p.active ? '' : 'hidden-row'}>
                <td><PartThumb part={p} /></td>
                <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{p.part_number}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{p.name}</td>
                <td className="desc" title={p.description}>{p.description}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{p.drawer}</td>
                <td>{p.unit}</td>
                <td><span className={`pill ${p.active ? 'ok' : 'off'}`}>{p.active ? 'Active' : 'Hidden'}</span></td>
                <td><button type="button" className="linkbtn" onClick={() => setEditing(p)}>Edit</button></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={8} className="sub" style={{ padding: 16 }}>No parts match.</td></tr>}
          </tbody>
        </table>
      </div>

      {editing && (
        <PartEditor part={editing} drawers={catalog.drawers} onClose={() => setEditing(null)}
          onSaved={async () => { setEditing(null); await reload() }} />
      )}
      {importing && (
        <ImportModal catalog={catalog} onClose={() => setImporting(false)}
          onDone={async () => { setImporting(false); await reload() }} />
      )}
    </>
  )
}
