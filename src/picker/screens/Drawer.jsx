import { CartBar, Icon, PartThumb, Stepper, TopBar } from '../components/ui'

export default function Drawer({ catalog, partsById, drawer, ro, lines, qtyOf, setQty, addKit, onBack, onReview }) {
  const parts = catalog.parts.filter((p) => p.active && p.drawer === drawer)
  const kits = catalog.kits.filter((k) => k.drawer === drawer && k.active !== false)

  return (
    <main className="screen">
      <TopBar title={drawer.toUpperCase()} sub={`RO #${ro}`} onBack={onBack} />

      {kits.length > 0 && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="label">Full sets</div>
          {kits.map((k) => (
            <button key={k.id} type="button" className="btn-primary" onClick={() => addKit(k.id)}
              style={{ justifyContent: 'space-between', textAlign: 'left', minHeight: 72, padding: '10px 16px' }}>
              <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span>ADD {k.short.toUpperCase()} SET</span>
                <span style={{ font: '500 13px Inter, sans-serif', letterSpacing: 0 }}>
                  {k.items.map((i) => `${i.qty > 1 ? `${i.qty}× ` : ''}${partsById[i.part_number]?.name || i.part_number}`).join(', ')}
                </span>
              </span>
              <Icon name="plus" color="#111" size={28} width={2.6} />
            </button>
          ))}
        </section>
      )}

      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {kits.length > 0 && <div className="label">Or pick pieces</div>}
        <div className="list">
          {parts.map((p) => (
            <div key={p.part_number} className="part-row">
              <PartThumb part={p} />
              <div className="info"><div className="name">{p.name}</div><div className="pn">{p.part_number}</div></div>
              <Stepper qty={qtyOf(p.part_number)} unit={p.unit} label={p.name} onChange={(n) => setQty(p.part_number, n)} />
            </div>
          ))}
        </div>
      </section>

      <div className="spacer" />
      <CartBar count={lines.length} onReview={onReview} />
    </main>
  )
}
