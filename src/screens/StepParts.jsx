import { useState } from 'react'
import { CATEGORIES } from '../../shared/pipeline'
import { money } from '../lib/quote'
import { uid } from '../lib/db'
import { Field, Qty, Thumb } from '../ui'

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
  const platform = build.vehicle.platform
  const fits = (p) => showAll || platform === 'any' || p.fitment?.includes(platform) || p.fitment?.includes('any')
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
                <div className="sub">{l.custom ? 'Custom line' : `#${l.sku}`}</div>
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
