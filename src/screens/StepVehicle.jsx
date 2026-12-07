import { Field } from '../ui'
import { PLATFORMS } from '../data/seedCatalog'

export default function StepVehicle({ build, mutate }) {
  const setC = (k, v) => mutate((b) => ({ ...b, customer: { ...b.customer, [k]: v } }))
  const setV = (k, v) => mutate((b) => ({ ...b, vehicle: { ...b.vehicle, [k]: v } }))
  const c = build.customer
  const v = build.vehicle
  return (
    <div className="grid2">
      <section className="card stack">
        <h2 className="h2">Customer</h2>
        <Field label="Name"><input className="input" value={c.name} onChange={(e) => setC('name', e.target.value)} placeholder="Customer name" /></Field>
        <Field label="Phone"><input className="input" value={c.phone} onChange={(e) => setC('phone', e.target.value)} inputMode="tel" /></Field>
        <Field label="Email"><input className="input" value={c.email} onChange={(e) => setC('email', e.target.value)} inputMode="email" /></Field>
        <Field label="Notes for the quote (optional)">
          <textarea className="input" value={build.notes} onChange={(e) => mutate((b) => ({ ...b, notes: e.target.value }))} placeholder="e.g. Customer wants a winch-ready front end, keeps factory spare." />
        </Field>
      </section>
      <section className="card stack">
        <h2 className="h2">Vehicle</h2>
        <Field label="Platform (filters the parts that fit)">
          <select className="input" value={v.platform} onChange={(e) => setV('platform', e.target.value)}>
            {PLATFORMS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </Field>
        <div className="grid2" style={{ gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <Field label="Year"><input className="input" value={v.year} onChange={(e) => setV('year', e.target.value)} inputMode="numeric" placeholder="2024" /></Field>
          <Field label="Make"><input className="input" value={v.make} onChange={(e) => setV('make', e.target.value)} placeholder="Jeep" /></Field>
          <Field label="Model"><input className="input" value={v.model} onChange={(e) => setV('model', e.target.value)} placeholder="Wrangler Unlimited" /></Field>
          <Field label="Trim"><input className="input" value={v.trim} onChange={(e) => setV('trim', e.target.value)} placeholder="Rubicon" /></Field>
        </div>
        <Field label="Paint color (helps the AI keep it right)"><input className="input" value={v.color} onChange={(e) => setV('color', e.target.value)} placeholder="Granite Crystal gray" /></Field>
      </section>
    </div>
  )
}
