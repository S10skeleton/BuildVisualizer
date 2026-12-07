import { useCallback, useEffect, useRef, useState } from 'react'
import { getBuild, getSettings, listCatalog, saveBuild } from '../lib/db'
import { lineItems, money, totals } from '../lib/quote'
import { vehicleText } from '../../shared/pipeline'
import { go } from '../App'
import StepVehicle from './StepVehicle'
import StepPhotos from './StepPhotos'
import StepParts from './StepParts'
import StepRender from './StepRender'
import StepQuote from './StepQuote'

const STEPS = [
  { id: 'vehicle', label: 'Customer & vehicle' },
  { id: 'photos', label: 'Photos' },
  { id: 'parts', label: 'Parts' },
  { id: 'render', label: 'Render' },
  { id: 'quote', label: 'Quote' },
]

export default function BuildEditor({ id, step }) {
  const [build, setBuild] = useState(null)
  const [catalog, setCatalog] = useState([])
  const [settings, setSettings] = useState(null)
  const [missing, setMissing] = useState(false)
  const ref = useRef(null)
  const saveQueue = useRef(Promise.resolve())

  useEffect(() => {
    Promise.all([getBuild(id), listCatalog(), getSettings()]).then(([b, c, s]) => {
      if (!b) { setMissing(true); return }
      ref.current = b
      setBuild(b); setCatalog(c); setSettings(s)
    })
  }, [id])

  // Apply a change to the latest copy of the build and persist it in order.
  const mutate = useCallback((fn) => {
    const next = typeof fn === 'function' ? fn(ref.current) : { ...ref.current, ...fn }
    ref.current = next
    setBuild(next)
    saveQueue.current = saveQueue.current.then(() => saveBuild(next)).catch((e) => console.error('save failed', e))
  }, [])
  const getLatest = useCallback(() => ref.current, [])

  if (missing) return <main className="page"><div className="h2">That build isn't in this browser.</div><a href="#/">Back to builds</a></main>
  if (!build || !settings) return <main className="page"><div className="spinner" /></main>

  const lines = lineItems(build, catalog)
  const t = totals(lines, settings)
  const idx = STEPS.findIndex((s) => s.id === step)
  const props = { build, mutate, getLatest, catalog, settings, lines, totals: t }

  return (
    <main className="page">
      <div className="row spread no-print">
        <div>
          <a href="#/" className="sub">← All builds</a>
          <h1 className="h1">{build.customer.name || 'New build'}</h1>
          <div className="sub">{vehicleText(build.vehicle)}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="label">Estimate</div>
          <div className="price" style={{ fontSize: 28, color: 'var(--orange)' }}>{money(t.total)}</div>
          <div className="sub">{lines.length} items · {t.hours.toFixed(1)} labor hrs</div>
        </div>
      </div>
      <div className="steps no-print" role="tablist">
        {STEPS.map((s, i) => (
          <button key={s.id} type="button" role="tab" aria-selected={s.id === step}
            className={s.id === step ? 'on' : i < idx ? 'done' : ''} onClick={() => go(`/build/${id}/${s.id}`)}>
            <span className="n">{i + 1}</span>{s.label}
          </button>
        ))}
      </div>
      {step === 'vehicle' && <StepVehicle {...props} />}
      {step === 'photos' && <StepPhotos {...props} />}
      {step === 'parts' && <StepParts {...props} />}
      {step === 'render' && <StepRender {...props} />}
      {step === 'quote' && <StepQuote {...props} />}
      {idx >= 0 && idx < STEPS.length - 1 && (
        <div className="row no-print" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn primary" onClick={() => go(`/build/${id}/${STEPS[idx + 1].id}`)}>
            NEXT: {STEPS[idx + 1].label.toUpperCase()} →
          </button>
        </div>
      )}
    </main>
  )
}
