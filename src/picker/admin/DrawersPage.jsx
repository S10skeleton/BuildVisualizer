import { useState } from 'react'
import { deleteDrawer, saveDrawers } from '../lib/adminApi'
import { PageHead, errorText } from './kit'

export default function DrawersPage({ catalog, reload }) {
  // each row: { original, name }
  const [rows, setRows] = useState(() => catalog.drawers.map((d) => ({ original: d, name: d })))
  const [newName, setNewName] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const [error, setError] = useState(null)

  const used = (d) => catalog.parts.filter((p) => p.drawer === d).length + catalog.kits.filter((k) => k.drawer === d).length
  const dirty = rows.length !== catalog.drawers.length || rows.some((r, i) => r.name !== catalog.drawers[i] || r.original !== catalog.drawers[i])

  function move(i, dir) {
    const j = i + dir
    if (j < 0 || j >= rows.length) return
    const next = [...rows]
    ;[next[i], next[j]] = [next[j], next[i]]
    setRows(next)
  }

  async function save() {
    const names = rows.map((r) => r.name.trim())
    if (names.some((n) => !n)) return setError('Drawer names can’t be blank')
    if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) return setError('Two drawers have the same name')
    setBusy(true)
    setError(null)
    try {
      const renames = Object.fromEntries(rows.filter((r) => r.original && r.original !== r.name.trim()).map((r) => [r.original, r.name.trim()]))
      await saveDrawers(names, renames)
      setRows(names.map((n) => ({ original: n, name: n })))
      await reload()
      setMsg('Saved')
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  async function remove(i) {
    const r = rows[i]
    if (r.original) {
      if (!window.confirm(`Delete the empty drawer "${r.original}"?`)) return
      try {
        await deleteDrawer(r.original)
        await reload()
      } catch (err) {
        return setError(errorText(err))
      }
    }
    setRows(rows.filter((_, j) => j !== i))
  }

  return (
    <>
      <PageHead title="DRAWERS" sub="Order here is the order techs see. Match it to the real drawers in the shop.">
        <button type="button" className="abtn primary" disabled={!dirty || busy} onClick={save}>{busy ? 'Saving…' : 'Save changes'}</button>
      </PageHead>
      <div className="list" style={{ maxWidth: 640 }}>
        {rows.map((r, i) => (
          <div key={r.original || `new-${i}`} className="order-row">
            <span className="sub" style={{ width: 22 }}>{i + 1}</span>
            <label className="sr-only" htmlFor={`d${i}`}>Drawer name</label>
            <input id={`d${i}`} className="input" style={{ height: 44 }} value={r.name}
              onChange={(e) => { setMsg(null); setRows(rows.map((x, j) => (j === i ? { ...x, name: e.target.value } : x))) }} />
            <span className="sub" style={{ whiteSpace: 'nowrap', minWidth: 56 }}>{r.original ? `${used(r.original)} items` : 'new'}</span>
            <button type="button" className="abtn small" aria-label={`Move ${r.name} up`} onClick={() => move(i, -1)} disabled={i === 0}>↑</button>
            <button type="button" className="abtn small" aria-label={`Move ${r.name} down`} onClick={() => move(i, 1)} disabled={i === rows.length - 1}>↓</button>
            <button type="button" className="abtn small" aria-label={`Delete ${r.name}`} disabled={r.original && used(r.original) > 0}
              title={r.original && used(r.original) > 0 ? 'Move or hide its parts first' : 'Delete drawer'} onClick={() => remove(i)}>✕</button>
          </div>
        ))}
      </div>
      <form className="toolbar" style={{ maxWidth: 640 }} onSubmit={(e) => {
        e.preventDefault()
        if (!newName.trim()) return
        setRows([...rows, { original: null, name: newName.trim() }])
        setNewName('')
        setMsg(null)
      }}>
        <label className="sr-only" htmlFor="nd">New drawer name</label>
        <input id="nd" className="input" placeholder="New drawer name" value={newName} onChange={(e) => setNewName(e.target.value)} style={{ flex: 1 }} />
        <button type="submit" className="abtn">Add drawer</button>
      </form>
      {error && <div className="error" role="alert">{error}</div>}
      {msg && <div className="okmsg">{msg}</div>}
    </>
  )
}
