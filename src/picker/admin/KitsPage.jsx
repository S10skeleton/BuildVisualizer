import { useState } from 'react'
import { deleteKit, saveKit, slug } from '../lib/adminApi'
import { Field, Modal, PageHead, errorText } from './kit'

function KitEditor({ kit, catalog, onClose, onSaved }) {
  const isNew = !kit.id
  const [k, setK] = useState({ name: '', short: '', drawer: catalog.drawers[0], keywords: '', active: true, items: [{ part_number: '', qty: 1 }], ...kit })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const byPn = Object.fromEntries(catalog.parts.map((p) => [p.part_number, p]))

  const setItem = (i, patch) => setK({ ...k, items: k.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) })

  async function save() {
    if (!k.name.trim() || !k.short.trim()) return setError('Give the set a name and a short label')
    const items = k.items.filter((i) => i.part_number)
    if (!items.length) return setError('Add at least one part')
    if (new Set(items.map((i) => i.part_number)).size !== items.length) return setError('A part is listed twice. Use the quantity instead.')
    setBusy(true)
    setError(null)
    try {
      await saveKit({ ...k, id: k.id || slug(k.name), name: k.name.trim(), short: k.short.trim(), items })
      onSaved()
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  async function remove() {
    if (!window.confirm(`Delete the set "${k.name}"? The parts themselves stay.`)) return
    setBusy(true)
    try {
      await deleteKit(k.id)
      onSaved()
    } catch (err) {
      setError(errorText(err))
      setBusy(false)
    }
  }

  // Parts in this set's drawer first, then everything else.
  const ordered = [...catalog.drawers.filter((d) => d === k.drawer), ...catalog.drawers.filter((d) => d !== k.drawer)]

  return (
    <Modal title={isNew ? 'New set' : `Edit ${kit.name}`} onClose={onClose}
      footer={<>
        {!isNew && <button type="button" className="abtn danger" onClick={remove} style={{ marginRight: 'auto' }}>Delete</button>}
        <button type="button" className="abtn" onClick={onClose}>Cancel</button>
        <button type="button" className="abtn primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
      </>}>
      <div className="fields2">
        <Field label="Set name" id="kn"><input id="kn" className="input" value={k.name} onChange={(e) => setK({ ...k, name: e.target.value })} placeholder="Deutsch DT 4-pin set" /></Field>
        <Field label="Button label" id="ks" hint='Shows as "ADD 4-PIN SET"'><input id="ks" className="input" value={k.short} onChange={(e) => setK({ ...k, short: e.target.value })} placeholder="4-pin" /></Field>
      </div>
      <div className="fields2">
        <Field label="Shows in drawer" id="kd">
          <select id="kd" className="input" value={k.drawer} onChange={(e) => setK({ ...k, drawer: e.target.value })}>
            {catalog.drawers.map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </Field>
        <Field label="Spoken words" id="kk"><input id="kk" className="input" value={k.keywords} onChange={(e) => setK({ ...k, keywords: e.target.value })} placeholder="deutsch four pin set" /></Field>
      </div>
      <div className="field">
        <span className="label">Parts in one set</span>
        <div className="stack">
          {k.items.map((it, i) => (
            <div key={i} className="row" style={{ gap: 8 }}>
              <label className="sr-only" htmlFor={`kp${i}`}>Part</label>
              <select id={`kp${i}`} className="input" style={{ flex: 1 }} value={it.part_number} onChange={(e) => setItem(i, { part_number: e.target.value })}>
                <option value="">Pick a part…</option>
                {ordered.map((d) => (
                  <optgroup key={d} label={d}>
                    {catalog.parts.filter((p) => p.drawer === d && (p.active || p.part_number === it.part_number)).map((p) => (
                      <option key={p.part_number} value={p.part_number}>{p.part_number} · {p.name}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <label className="sr-only" htmlFor={`kq${i}`}>Quantity</label>
              <input id={`kq${i}`} className="input" type="number" min="1" max="99" style={{ width: 76 }} value={it.qty}
                onChange={(e) => setItem(i, { qty: Math.max(1, Number(e.target.value) || 1) })} />
              <button type="button" className="abtn small" aria-label={`Remove ${byPn[it.part_number]?.name || 'row'}`}
                onClick={() => setK({ ...k, items: k.items.filter((_, j) => j !== i) })}>✕</button>
            </div>
          ))}
          <button type="button" className="linkbtn" style={{ alignSelf: 'flex-start' }} onClick={() => setK({ ...k, items: [...k.items, { part_number: '', qty: 1 }] })}>+ Add part</button>
        </div>
      </div>
      <label className="toggle"><input type="checkbox" checked={k.active !== false} onChange={(e) => setK({ ...k, active: e.target.checked })} /> Show in tech app</label>
      {error && <div className="error" role="alert">{error}</div>}
    </Modal>
  )
}

export default function KitsPage({ catalog, reload }) {
  const [editing, setEditing] = useState(null)
  const byPn = Object.fromEntries(catalog.parts.map((p) => [p.part_number, p]))
  return (
    <>
      <PageHead title="SETS" sub="One tap adds every piece. Shows at the top of its drawer.">
        <button type="button" className="abtn primary" onClick={() => setEditing({})}>+ New set</button>
      </PageHead>
      <div className="table-wrap">
        <table className="atable">
          <thead><tr><th>Set</th><th>Drawer</th><th>Parts</th><th>Status</th><th /></tr></thead>
          <tbody>
            {catalog.kits.map((k) => (
              <tr key={k.id} className={k.active === false ? 'hidden-row' : ''}>
                <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{k.name}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{k.drawer}</td>
                <td>{k.items.map((i) => `${i.qty > 1 ? `${i.qty}× ` : ''}${byPn[i.part_number]?.name || i.part_number}`).join(', ')}</td>
                <td><span className={`pill ${k.active === false ? 'off' : 'ok'}`}>{k.active === false ? 'Hidden' : 'Active'}</span></td>
                <td><button type="button" className="linkbtn" onClick={() => setEditing(k)}>Edit</button></td>
              </tr>
            ))}
            {!catalog.kits.length && <tr><td colSpan={5} className="sub" style={{ padding: 16 }}>No sets yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {editing && <KitEditor kit={editing} catalog={catalog} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); await reload() }} />}
    </>
  )
}
