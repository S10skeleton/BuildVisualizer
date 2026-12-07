import { useMemo, useState } from 'react'
import { CartBar, Icon, PartThumb, Stepper, TopBar } from '../components/ui'
import { swatch } from '../lib/colors'

function searchParts(parts, q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  return parts
    .filter((p) => p.active)
    .filter((p) => {
      const hay = `${p.part_number} ${p.name} ${p.description} ${p.keywords} ${p.drawer}`.toLowerCase()
      return words.every((w) => hay.includes(w))
    })
    .slice(0, 30)
}

export default function Picker({ catalog, partsById, ro, tech, lines, recents, qtyOf, setQty, onDrawer, onVoice, onReview, onExit }) {
  const [q, setQ] = useState('')
  const results = useMemo(() => searchParts(catalog.parts, q), [catalog.parts, q])
  const counts = useMemo(() => {
    const c = {}
    for (const p of catalog.parts) if (p.active) c[p.drawer] = (c[p.drawer] || 0) + 1
    return c
  }, [catalog.parts])
  // Order is fixed while this screen is open, so a row never slides out from under a gloved thumb.
  const [recentOrder] = useState(recents)
  const recentParts = recentOrder.map((pn) => partsById[pn]).filter((p) => p?.active)

  return (
    <main className="screen">
      <TopBar title={`RO #${ro}`} sub={tech}
        right={<button type="button" className="icon-btn" aria-label="Change RO or tech" onClick={onExit} style={{ width: 'auto', padding: '0 12px', fontSize: 13 }}>Change</button>} />

      <div className="row">
        <div className="input row" style={{ gap: 10 }}>
          <Icon name="search" color="var(--muted)" size={20} />
          <label className="sr-only" htmlFor="q">Search parts</label>
          <input id="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search part # or name"
            autoComplete="off" style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', outline: 'none', fontSize: 16 }} />
          {q && <button type="button" aria-label="Clear search" onClick={() => setQ('')} style={{ border: 0, background: 'none', padding: 4 }}><Icon name="close" size={18} /></button>}
        </div>
        <button type="button" className="icon-btn orange" style={{ width: 54, height: 54 }} aria-label="Add parts by voice" onClick={onVoice}>
          <Icon name="mic" color="#111" size={26} />
        </button>
      </div>

      {q ? (
        results.length ? (
          <div className="list">
            {results.map((p) => (
              <div key={p.part_number} className="part-row">
                <PartThumb part={p} />
                <div className="info"><div className="name">{p.name}</div><div className="pn">{p.part_number} · {p.drawer}</div></div>
                <Stepper qty={qtyOf(p.part_number)} unit={p.unit} label={p.name} onChange={(n) => setQty(p.part_number, n)} />
              </div>
            ))}
          </div>
        ) : (
          <div className="sub">No parts match “{q}”. Try the part # or a simpler word.</div>
        )
      ) : (
        <>
          {recentParts.length > 0 && (
            <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="label">Recent parts</div>
              <div className="list">
                {recentParts.slice(0, 6).map((p) => (
                  <div key={p.part_number} className="part-row recent-row">
                    <span className="dot" style={{ background: swatch(p.color) }} />
                    <div className="info"><div className="name">{p.name}</div><div className="pn">{p.part_number} · {p.drawer}</div></div>
                    <Stepper qty={qtyOf(p.part_number)} unit={p.unit} label={p.name} onChange={(n) => setQty(p.part_number, n)} />
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="label">Drawers</div>
          <div className="grid3">
            {catalog.drawers.filter((d) => counts[d]).map((d) => (
              <button key={d} type="button" className="tile" onClick={() => onDrawer(d)}>
                <span className="name">{d}</span>
                <span className="count">{counts[d]} parts</span>
              </button>
            ))}
          </div>
        </>
      )}

      <div className="spacer" />
      <CartBar count={lines.length} onReview={onReview} />
    </main>
  )
}
