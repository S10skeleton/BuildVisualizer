import { useCallback, useEffect, useRef, useState } from 'react'
import { getBuild, getSettings, listCatalog, listShares, saveBuild, uid } from '../lib/db'
import { latestByBuild, statusOf } from '../lib/share'
import { lineItems, money, totals } from '../lib/quote'
import { vehicleLabel } from '../../shared/pipeline'
import { go } from '../App'
import StepVehicle from './StepVehicle'
import StepPhotos from './StepPhotos'
import StepParts from './StepParts'
import StepRender from './StepRender'
import StepQuote from './StepQuote'
import JobBar from './JobBar'

const STEPS = [
  { id: 'vehicle', label: 'Customer & vehicle', short: 'Vehicle' },
  { id: 'photos', label: 'Photos', short: 'Photos' },
  { id: 'parts', label: 'Parts', short: 'Parts' },
  { id: 'render', label: 'Render', short: 'Render' },
  { id: 'quote', label: 'Quote', short: 'Quote' },
]

export default function BuildEditor({ id, step }) {
  const [build, setBuild] = useState(null)
  const [catalog, setCatalog] = useState([])
  const [settings, setSettings] = useState(null)
  const [missing, setMissing] = useState(false)
  const ref = useRef(null)
  const saveQueue = useRef(Promise.resolve())
  const timer = useRef(null)
  const [saveErr, setSaveErr] = useState('')
  const [loadErr, setLoadErr] = useState('')
  const [share, setShare] = useState(null)  // newest customer link for this build
  // Every save gets a random revision id. A revision this screen didn't write or load came from
  // another device. (Not timestamps: a phone's clock can be behind the computer's.)
  const seenRevs = useRef(new Set())
  const saving = useRef(0)

  useEffect(() => {
    Promise.all([getBuild(id), listCatalog(), getSettings()]).then(([b, c, s]) => {
      if (!b) { setMissing(true); return }
      ref.current = b
      seenRevs.current.add(b.rev)
      setBuild(b); setCatalog(c); setSettings(s)
    }).catch((e) => setLoadErr(e.message))
  }, [id])

  const flush = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = null
    if (!ref.current) return saveQueue.current
    const snapshot = { ...ref.current, rev: uid() }
    seenRevs.current.add(snapshot.rev)
    saving.current += 1
    saveQueue.current = saveQueue.current
      .then(() => saveBuild(snapshot))
      .then(() => { setSaveErr(''); return true })
      .catch((e) => { setSaveErr(e.message); return false })
      .finally(() => { saving.current -= 1 })
    return saveQueue.current
  }, [])

  // Phone takes the photos, computer shows them: when this screen comes back into view (and
  // every 15 s while it is open), pick up changes saved on another device, unless there are
  // edits here that haven't saved yet.
  useEffect(() => {
    let busy = false
    const check = async () => {
      if (busy || document.hidden || timer.current || saving.current || !ref.current) return
      busy = true
      const before = ref.current
      try {
        const remote = await getBuild(id)
        if (remote?.rev && !seenRevs.current.has(remote.rev) && ref.current === before && !timer.current && !saving.current) {
          seenRevs.current.add(remote.rev)
          ref.current = remote
          setBuild(remote)
        }
      } catch { /* offline: try again next time */ }
      busy = false
    }
    const iv = setInterval(check, 15000)
    const onShow = () => { if (!document.hidden) check() }
    window.addEventListener('focus', onShow)
    document.addEventListener('visibilitychange', onShow)
    return () => { clearInterval(iv); window.removeEventListener('focus', onShow); document.removeEventListener('visibilitychange', onShow) }
  }, [id])

  useEffect(() => {
    const onLeave = (e) => { if (timer.current) { flush(); e.preventDefault() } }
    window.addEventListener('beforeunload', onLeave)
    return () => { window.removeEventListener('beforeunload', onLeave); if (timer.current) flush() }
  }, [flush])

  // Apply a change to the latest copy of the build; save shortly after the last change.
  const mutate = useCallback((fn) => {
    const next = typeof fn === 'function' ? fn(ref.current) : { ...ref.current, ...fn }
    ref.current = next
    setBuild(next)
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, 700)
  }, [flush])
  const getLatest = useCallback(() => ref.current, [])

  const reloadShares = useCallback(async () => {
    const latest = latestByBuild(await listShares({ buildId: id })).get(id) || null
    setShare(latest)
    // The customer approved online: move the job along, once.
    if (latest?.status === 'approved' && ref.current && statusOf(ref.current) === 'quoting') {
      mutate((b) => ({ ...b, status: 'approved' }))
    }
  }, [id, mutate])
  const loaded = !!build
  useEffect(() => { if (loaded) reloadShares().catch(() => {}) }, [reloadShares, loaded])

  if (loadErr) return <main className="page"><div className="error">{loadErr}</div><a href="#/">Back to builds</a></main>
  if (missing) return <main className="page"><div className="h2">That build doesn't exist anymore.</div><a href="#/">Back to builds</a></main>
  if (!build || !settings) return <main className="page"><div className="spinner" /></main>

  const lines = lineItems(build, catalog)
  const t = totals(lines, settings)
  const idx = STEPS.findIndex((s) => s.id === step)
  const saveNow = flush
  const props = { build, mutate, getLatest, saveNow, catalog, settings, lines, totals: t, share, reloadShares, flush }

  return (
    <main className="page">
      <div className="row spread no-print build-head">
        <div className="grow">
          <a href="#/" className="sub">← All builds</a>
          <h1 className="h1">{build.customer.name || 'New build'}</h1>
          <div className="sub">{vehicleLabel(build.vehicle) || 'Vehicle not entered yet'}</div>
        </div>
        <div className="build-total">
          <div className="label">Estimate</div>
          <div className="price" style={{ fontSize: 28, color: 'var(--orange)' }}>{money(t.total)}</div>
          <div className="sub">{lines.length} items · {t.hours.toFixed(1)} labor hrs</div>
        </div>
      </div>
      {saveErr && <div className="error no-print">Not saved: {saveErr}. Your changes are still on screen; it will retry on the next change.</div>}
      <JobBar build={build} mutate={mutate} share={share} />
      <div className="steps no-print" role="tablist">
        {STEPS.map((s, i) => (
          <button key={s.id} type="button" role="tab" aria-selected={s.id === step}
            className={s.id === step ? 'on' : i < idx ? 'done' : ''} onClick={() => go(`/build/${id}/${s.id}`)}>
            <span className="n">{i + 1}</span><span className="long">{s.label}</span><span className="short">{s.short}</span>
          </button>
        ))}
      </div>
      {step === 'vehicle' && <StepVehicle {...props} />}
      {step === 'photos' && <StepPhotos {...props} />}
      {step === 'parts' && <StepParts {...props} />}
      {step === 'render' && <StepRender {...props} />}
      {step === 'quote' && <StepQuote {...props} />}
      {idx >= 0 && idx < STEPS.length - 1 && (
        <div className="row no-print next-bar">
          <button type="button" className="btn primary" onClick={() => go(`/build/${id}/${STEPS[idx + 1].id}`)}>
            NEXT: {STEPS[idx + 1].label.toUpperCase()} →
          </button>
        </div>
      )}
    </main>
  )
}
