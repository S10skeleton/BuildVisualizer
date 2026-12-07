import { useEffect, useState } from 'react'
import { cloud, deleteBuild, getSettings, listBuilds, listCatalog, listTemplates, newBuild, saveBuild } from '../lib/db'
import { applyTemplate } from '../lib/templates'
import { lineItems, money, totals } from '../lib/quote'
import { vehicleLabel } from '../../shared/pipeline'
import { go } from '../App'
import { statusLabel, statusOf } from '../lib/share'

export default function BuildsList() {
  const [builds, setBuilds] = useState(null)
  const [catalog, setCatalog] = useState([])
  const [settings, setSettings] = useState(null)
  const [templates, setTemplates] = useState([])

  const [err, setErr] = useState('')
  const load = async () => {
    try {
      const [b, c, s] = await Promise.all([listBuilds(), listCatalog(), getSettings()])
      setBuilds(b); setCatalog(c); setSettings(s)
    } catch (e) {
      setErr(e.message)
    }
    listTemplates().then(setTemplates).catch(() => {})
  }
  useEffect(() => {
    load()
    // Builds started on a phone show up here when you come back to this tab.
    const onShow = () => { if (!document.hidden) load() }
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [])

  const [busy, setBusy] = useState(false)
  const create = async (templateId) => {
    if (busy) return
    setBusy(true); setErr('')
    try {
      let b = newBuild()
      const t = templates.find((x) => x.id === templateId)
      if (t) b = applyTemplate(b, t, catalog).build
      b = await saveBuild(b)
      go(`/build/${b.id}/vehicle`)
    } catch (e) {
      setErr(`Couldn't start a build: ${e.message}`)
      setBusy(false)
    }
  }
  const remove = async (b) => {
    if (!window.confirm(`Delete the build for ${b.customer.name || 'this customer'}? This can't be undone.`)) return
    await deleteBuild(b.id)
    load()
  }

  return (
    <main className="page">
      <div className="row spread">
        <div>
          <h1 className="h1">Builds</h1>
          <div className="sub">Each build is one customer's vehicle, parts list, renders and quote.</div>
        </div>
        <div className="row">
          {templates.length > 0 && (
            <select className="input" style={{ width: 'auto' }} value="" aria-label="New build from a template" onChange={(e) => e.target.value && create(e.target.value)}>
              <option value="">Start from a template…</option>
              {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          )}
          <button type="button" className="btn primary new-build" disabled={busy} onClick={() => create()}>{busy ? 'STARTING…' : '+ NEW BUILD'}</button>
        </div>
      </div>
      {!cloud && <div className="banner">Demo mode: builds and catalog changes are saved in this browser only, until the shop database is connected.</div>}
      {err && <div className="error">{err}</div>}
      {builds && builds.length === 0 && (
        <div className="card stack" style={{ alignItems: 'center', padding: 40 }}>
          <div className="h2">No builds yet</div>
          <div className="sub">Start one with the customer's vehicle and three photos.</div>
          <button type="button" className="btn primary" onClick={() => create()}>+ NEW BUILD</button>
        </div>
      )}
      {builds && builds.length > 0 && (
        <div className="list">
          {builds.map((b) => {
            const t = settings ? totals(lineItems(b, catalog), settings) : null
            const cover = coverImage(b)
            return (
              <div key={b.id} className="part build-row" style={{ cursor: 'pointer' }} onClick={() => go(`/build/${b.id}/vehicle`)}>
                <span className="thumb" style={{ width: 96, height: 72, background: '#000' }}>
                  {cover ? <img src={cover} alt="" style={{ objectFit: 'cover' }} /> : null}
                </span>
                <div className="info">
                  <div className="name">{b.customer.name || 'Unnamed customer'} <span className="tag">{statusLabel(statusOf(b))}</span></div>
                  <div className="meta">{vehicleLabel(b.vehicle) || 'No vehicle yet'}{b.ro ? ` · RO ${b.ro}` : ''} · {b.items.length + (b.custom?.length || 0)} items · updated {new Date(b.updatedAt).toLocaleDateString()}</div>
                </div>
                {t && <span className="price">{money(t.total)}</span>}
                <button type="button" className="btn small ghost danger" onClick={(e) => { e.stopPropagation(); remove(b) }}>Delete</button>
              </div>
            )
          })}
        </div>
      )}
    </main>
  )
}

function coverImage(b) {
  for (const angle of ['front34', 'side', 'rear34']) {
    if (b.renders?.[angle]?.approved && b.renders[angle].final) return b.renders[angle].final
  }
  return b.photos?.front34?.dataUrl || b.photos?.side?.dataUrl || b.photos?.rear34?.dataUrl || null
}
