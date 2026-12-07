import { useCallback, useEffect, useState } from 'react'
import { getTechs, saveTech } from '../lib/adminApi'
import { PageHead, errorText } from './kit'

export default function TechsPage() {
  const [techs, setTechs] = useState(null)
  const [name, setName] = useState('')
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    try {
      setTechs(await getTechs())
    } catch (err) {
      setError(errorText(err))
    }
  }, [])
  useEffect(() => { load() }, [load])

  async function run(fn) {
    setError(null)
    try {
      await fn()
      await load()
    } catch (err) {
      setError(errorText(err))
    }
  }

  async function move(i, dir) {
    const j = i + dir
    if (j < 0 || j >= techs.length) return
    const next = [...techs]
    ;[next[i], next[j]] = [next[j], next[i]]
    await run(() => Promise.all(next.map((t, sort) => (t.sort === sort ? null : saveTech({ ...t, sort })))))
  }

  return (
    <>
      <PageHead title="TECH NAMES" sub="Extra names for the “who’s working?” buttons, for a shared shop tablet signed in as one account. Techs with their own sign-in show up as themselves. Turn a name off when someone leaves; old lists keep it." />
      {!techs && !error && <div className="sub">Loading…</div>}
      {techs && (
        <div className="list" style={{ maxWidth: 640 }}>
          {techs.map((t, i) => (
            <div key={t.id} className="order-row">
              <label className="sr-only" htmlFor={`t${t.id}`}>Tech name</label>
              <input id={`t${t.id}`} className="input" style={{ height: 44, opacity: t.active ? 1 : 0.55 }} defaultValue={t.name}
                onBlur={(e) => {
                  const v = e.target.value.trim()
                  if (v && v !== t.name) run(() => saveTech({ ...t, name: v }))
                  else e.target.value = t.name
                }} />
              <label className="toggle" style={{ whiteSpace: 'nowrap' }}>
                <input type="checkbox" checked={t.active} onChange={(e) => run(() => saveTech({ ...t, active: e.target.checked }))} /> Active
              </label>
              <button type="button" className="abtn small" aria-label={`Move ${t.name} up`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
              <button type="button" className="abtn small" aria-label={`Move ${t.name} down`} disabled={i === techs.length - 1} onClick={() => move(i, 1)}>↓</button>
            </div>
          ))}
        </div>
      )}
      <form className="toolbar" style={{ maxWidth: 640 }} onSubmit={(e) => {
        e.preventDefault()
        const v = name.trim()
        if (!v) return
        run(() => saveTech({ name: v, active: true, sort: techs?.length ?? 0 })).then(() => setName(''))
      }}>
        <label className="sr-only" htmlFor="tn">New tech name</label>
        <input id="tn" className="input" placeholder="New tech name" value={name} onChange={(e) => setName(e.target.value)} style={{ flex: 1 }} />
        <button type="submit" className="abtn primary">Add tech</button>
      </form>
      {error && <div className="error" role="alert">{error}</div>}
    </>
  )
}
