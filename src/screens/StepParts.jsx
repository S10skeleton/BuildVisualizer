import { useEffect, useState } from 'react'
import { CATEGORIES } from '../../shared/pipeline'
import { partFits, platformLabel } from '../../shared/vehicles'
import { money } from '../lib/quote'
import { listTemplates, saveTemplate, uid } from '../lib/db'
import { applyTemplate, templateFromBuild, templateTotal } from '../lib/templates'
import { Field, Qty, Thumb } from '../ui'
import FitmentCheck, { buildIssues } from './FitmentCheck'

// Parts this device added lately, newest first, so repeat favorites sit at the top.
const RECENT_KEY = 'bv.recentParts'
const loadRecent = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]') } catch { return [] } }
const pushRecent = (id) => {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...loadRecent().filter((x) => x !== id)].slice(0, 8))) } catch { /* storage off */ }
}

export default function StepParts({ build, mutate, catalog, lines, totals: t, settings }) {
  const [q, setQ] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [recent, setRecent] = useState(loadRecent)
  const fits = (p) => showAll || partFits(p, build.vehicle)
  const issues = buildIssues(build, lines)
  const flagged = new Map()
  for (const i of issues) for (const id of i.partIds) if (!flagged.has(id) || i.level === 'error') flagged.set(id, i.level)
  const needle = q.trim().toLowerCase()
  const visible = catalog.filter((p) => p.active !== false && fits(p) &&
    (!needle || `${p.brand} ${p.name} ${p.sku}`.toLowerCase().includes(needle)))

  const qtyOf = (id) => build.items.find((i) => i.partId === id)?.qty || 0
  const setQty = (part, qty) => mutate((b) => {
    const items = b.items.filter((i) => i.partId !== part.id)
    if (qty > 0) items.push({ partId: part.id, qty })
    return { ...b, items }
  })
  const add = (part) => {
    setQty(part, part.qty || 1)
    pushRecent(part.id)
    setRecent(loadRecent())
  }

  const byId = Object.fromEntries(visible.map((p) => [p.id, p]))
  const recentParts = needle ? [] : recent.map((rid) => byId[rid]).filter(Boolean)
  const groups = [
    ...(recentParts.length ? [{ cat: 'recent', label: 'Recently used', parts: recentParts }] : []),
    ...Object.keys(CATEGORIES)
      .map((cat) => ({ cat, label: CATEGORIES[cat].label, parts: visible.filter((p) => p.category === cat) }))
      .filter((g) => g.parts.length),
  ]

  return (
    <div className="parts-layout">
      <section className="stack">
        <div className="row parts-search">
          <input className="input grow" type="search" placeholder="Search brand, part or part number" value={q} onChange={(e) => setQ(e.target.value)} />
          <label className="row sub" style={{ gap: 6 }}>
            <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> Show parts for other vehicles
          </label>
        </div>
        <div className="sub">{build.vehicle.platform === 'any' ? 'Showing universal parts only, because this vehicle isn\'t on the platform list.' : `Showing parts for a ${build.vehicle.year ? `${build.vehicle.year} ` : ''}${platformLabel(build.vehicle.platform)}.`}</div>
        {groups.length === 0 && <div className="card sub">No parts match. Add parts in Catalog, or tick "Show parts for other vehicles".</div>}
        {groups.map((g) => (
          <div key={g.cat} className="stack" style={{ gap: 6 }}>
            <div className="label">{g.label}</div>
            <div className="list">
              {g.parts.map((p) => {
                const qty = qtyOf(p.id)
                return (
                  <div key={p.id} className="part part-pick">
                    <Thumb src={p.image} label={p.brand} />
                    <div className="info">
                      <div className="name">{p.brand} {p.name}</div>
                      <div className="meta">
                        #{p.sku} · {money(p.price)} ea · {p.laborHrs} hr labor ea
                        {!p.image && CATEGORIES[p.category]?.pass && <> · <span className="tag warn">No product photo: AI will guess</span></>}
                      </div>
                    </div>
                    {qty > 0
                      ? <Qty value={qty} label={p.name} onChange={(n) => setQty(p, Math.max(0, n))} />
                      : <button type="button" className="btn add-btn" onClick={() => add(p)}>Add{p.qty > 1 ? ` ×${p.qty}` : ''}</button>}
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </section>
      <aside className="stack parts-aside">
        <div className="card stack">
          <h2 className="h2">This build</h2>
          {lines.length === 0 && <div className="sub">No parts yet.</div>}
          {lines.map((l) => (
            <div key={l.id} className="row" style={{ alignItems: 'flex-start' }}>
              <div className="grow">
                <div style={{ fontWeight: 600 }}>{l.qty}× {l.custom ? l.desc : `${l.brand} ${l.name}`}</div>
                <div className="sub">{l.custom ? 'Custom line' : `#${l.sku}`}
                  {flagged.get(l.id) === 'error' && <> · <span className="tag err">Won't fit</span></>}
                  {flagged.get(l.id) === 'warn' && <> · <span className="tag warn">Check fit</span></>}
                </div>
              </div>
              <span>{money(l.price * l.qty)}</span>
              {l.custom && <button type="button" className="btn small ghost danger" aria-label="Remove line" onClick={() => mutate((b) => ({ ...b, custom: b.custom.filter((c) => c.id !== l.id) }))}>✕</button>}
            </div>
          ))}
          <hr style={{ border: 0, borderTop: '1px solid var(--line)', width: '100%' }} />
          <div className="totals">
            <span>Parts</span><span>{money(t.parts)}</span>
            <span>Labor ({t.hours.toFixed(1)} hrs × {money(settings.laborRate)})</span><span>{money(t.labor)}</span>
            {t.tax > 0 && <><span>Tax</span><span>{money(t.tax)}</span></>}
            <strong>Total</strong><span className="grand">{money(t.total)}</span>
          </div>
        </div>
        <FitmentCheck issues={issues} />
        <Templates build={build} mutate={mutate} catalog={catalog} settings={settings} />
        <CustomLine onAdd={(c) => mutate((b) => ({ ...b, custom: [...(b.custom || []), c] }))} />
      </aside>
    </div>
  )
}

function CustomLine({ onAdd }) {
  const [desc, setDesc] = useState('')
  const [price, setPrice] = useState('')
  const [hrs, setHrs] = useState('')
  const add = () => {
    if (!desc.trim()) return
    onAdd({ id: uid(), desc: desc.trim(), price: Number(price) || 0, laborHrs: Number(hrs) || 0, qty: 1 })
    setDesc(''); setPrice(''); setHrs('')
  }
  return (
    <div className="card stack">
      <strong>Add a custom line</strong>
      <div className="sub">Fab work, paint, alignment, anything not in the catalog. Custom lines show on the quote but aren't rendered.</div>
      <Field label="Description"><input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Custom rear tire carrier fab" /></Field>
      <div className="row">
        <Field label="Parts $"><input className="input" value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" /></Field>
        <Field label="Labor hrs"><input className="input" value={hrs} onChange={(e) => setHrs(e.target.value)} inputMode="decimal" /></Field>
      </div>
      <button type="button" className="btn" onClick={add} disabled={!desc.trim()}>Add line</button>
    </div>
  )
}

function Templates({ build, mutate, catalog, settings }) {
  const [list, setList] = useState(null)
  const [pick, setPick] = useState('')
  const [name, setName] = useState('')
  const [msg, setMsg] = useState('')
  const load = () => listTemplates().then(setList).catch((e) => setMsg(e.message))
  useEffect(() => { load() }, [])

  const platform = build.vehicle.platform
  const shown = (list || []).filter((t) => !t.platforms?.length || t.platforms.includes(platform) || t.platforms.includes('any'))
  const apply = () => {
    const t = shown.find((x) => x.id === pick)
    if (!t) return
    let skipped = []
    mutate((b) => { const r = applyTemplate(b, t, catalog); skipped = r.skipped; return r.build })
    setMsg(skipped.length ? `Added "${t.name}". ${skipped.length} part(s) in it are no longer in the catalog and were skipped.` : `Added "${t.name}". Adjust quantities or remove anything the customer doesn't want.`)
  }
  const save = async () => {
    if (!name.trim() || build.items.length === 0) return
    try {
      await saveTemplate(templateFromBuild(build, name))
      setName(''); setMsg(`Saved "${name.trim()}" as a template.`); load()
    } catch (e) { setMsg(e.message) }
  }

  return (
    <div className="card stack">
      <strong>Templates</strong>
      <div className="sub">Start from a saved package, or save this build's parts as one.</div>
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <select className="input grow" value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Template">
          <option value="">{list === null ? 'Loading…' : shown.length ? 'Choose a template' : 'No templates for this vehicle'}</option>
          {shown.map((t) => <option key={t.id} value={t.id}>{t.name} · {money(templateTotal(t, catalog, settings.laborRate))}</option>)}
        </select>
        <button type="button" className="btn" disabled={!pick} onClick={apply}>Add to build</button>
      </div>
      {pick && <div className="sub">{shown.find((t) => t.id === pick)?.description}</div>}
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <input className="input grow" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name, e.g. 35-inch daily driver" aria-label="New template name" />
        <button type="button" className="btn" disabled={!name.trim() || build.items.length === 0} onClick={save}>Save</button>
      </div>
      {msg && <div className="sub">{msg}</div>}
    </div>
  )
}
