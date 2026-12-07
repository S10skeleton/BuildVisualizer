import { useRef, useState } from 'react'
import { ANGLES, buildPassPrompt } from '../../shared/pipeline'
import { getGeminiModel, getModel } from '../../shared/models'
import { NoKeyError, demoVariant, refsLimit, renderVariant } from '../lib/render'
import { angleState, keyOf, passKey } from '../lib/renderState'
import { go } from '../App'
import Compare from '../Compare'
import TireMark from './TireMark'
import { stanceMath, stockTireIn } from '../../shared/stance'
import { stanceGuide } from '../lib/stanceGuide'

export default function StepRender({ build, mutate, getLatest, lines, settings, catalog }) {
  const [, force] = useState(0)
  const running = useRef(new Set())
  const [demoReason, setDemoReason] = useState('')
  const [zoom, setZoom] = useState(null)
  const [showPrompt, setShowPrompt] = useState(null)
  const [marking, setMarking] = useState(null)

  const renderParts = lines.filter((l) => !l.custom)
  const falLabel = getModel(settings.modelId).label
  const gemLabel = `Google ${getGeminiModel(settings.geminiModel).label}`
  const modelLabel = settings.provider === 'fal' ? `fal.ai ${falLabel}`
    : settings.provider === 'gemini' ? gemLabel : `${gemLabel} (fal.ai if no Google key)`
  const anglesWithPhotos = ANGLES.filter((a) => build.photos?.[a.id])

  const setPass = (angle, passId, fn) => mutate((b) => {
    const r = b.renders?.[angle] || {}
    const prev = r.passes?.[passId] || {}
    return { ...b, renders: { ...b.renders, [angle]: { ...r, passes: { ...r.passes, [passId]: fn(prev) } } } }
  })

  // Render one pass on one angle: N versions in parallel from the current base image.
  const runPass = async (angle, passId) => {
    const live = currentParts(getLatest(), catalog)
    const state = angleState(getLatest(), angle, live, running.current)
    const entry = state?.passes.find((p) => p.pass.id === passId)
    if (!entry || entry.blocked) return false
    const key = `${angle}:${passId}`
    running.current.add(key); force((n) => n + 1)
    const vehicle = getLatest().vehicle
    const mark = getLatest().photos?.[angle]?.tireMark || null
    let guideImage = null
    if (passId === 'stance' && mark) {
      try { guideImage = await stanceGuide(entry.base, mark, stanceMath({ vehicle, parts: entry.parts, mark })) } catch { guideImage = null }
    }
    const { prompt, images } = buildPassPrompt({
      vehicle, angle, passId, parts: entry.parts, baseImage: entry.base, maxRefs: refsLimit(settings), mark, guideImage,
    })
    setPass(angle, passId, () => ({
      status: 'running', variants: [], picked: 0, error: '', prompt,
      baseKey: keyOf(entry.base), partsKey: passKey(entry.parts, passId, mark), startedAt: Date.now(),
    }))
    const n = Math.max(1, Math.min(3, Number(settings.variants) || 1))
    const errors = []
    await Promise.all(Array.from({ length: n }, async (_, i) => {
      let v
      try {
        v = await renderVariant({ settings, prompt, images })
      } catch (e) {
        if (e instanceof NoKeyError) {
          setDemoReason(e.message)
          v = await demoVariant({ baseImage: entry.base, passId, parts: entry.parts, variantIndex: i })
        } else {
          errors.push(e.message)
          return
        }
      }
      setPass(angle, passId, (p) => ({ ...p, variants: [...(p.variants || []), v] }))
    }))
    setPass(angle, passId, (p) => ({
      ...p,
      status: p.variants?.length ? 'done' : 'error',
      error: errors.length ? [...new Set(errors)].join(' · ') : '',
    }))
    running.current.delete(key); force((x) => x + 1)
    return errors.length < n
  }

  const runAll = async (angle) => {
    for (;;) {
      const live = currentParts(getLatest(), catalog)
      const st = angleState(getLatest(), angle, live, running.current)
      const next = st?.passes.find((p) => !p.done)
      if (!next || next.running) return
      const ok = await runPass(angle, next.pass.id)
      if (!ok) return
    }
  }

  // A photo taken from the wrong spot gets the wrong parts. Move it to the slot it belongs in
  // (swapping with whatever is there) and start that angle's renders over.
  const movePhoto = (from, to) => mutate((b) => {
    const photos = { ...b.photos }
    const renders = { ...b.renders }
    const a = photos[from]
    const z = photos[to]
    if (z) photos[from] = z; else delete photos[from]
    photos[to] = a
    delete renders[from]; delete renders[to]
    return { ...b, photos, renders }
  })

  const saveMark = (angle, tireMark) => mutate((b) => ({ ...b, photos: { ...b.photos, [angle]: { ...b.photos[angle], tireMark } } }))

  const pick = (angle, passId, i) => setPass(angle, passId, (p) => ({ ...p, picked: i }))
  const approve = (angle, final, yes) => mutate((b) => ({
    ...b, renders: { ...b.renders, [angle]: { ...b.renders[angle], approvedKey: yes ? keyOf(final) : '', final: yes ? final : null } },
  }))

  if (anglesWithPhotos.length === 0) {
    return <div className="card stack"><div className="h2">Add at least one photo first.</div><button type="button" className="btn" onClick={() => go(`/build/${build.id}/photos`)}>Go to photos</button></div>
  }
  if (renderParts.length === 0) {
    return <div className="card stack"><div className="h2">Add parts to render.</div><button type="button" className="btn" onClick={() => go(`/build/${build.id}/parts`)}>Go to parts</button></div>
  }
  const noPhoto = renderParts.filter((p) => !p.image)

  return (
    <div className="stack">
      <div className="card stack">
        <div className="row spread">
          <div>
            <h2 className="h2">Render the build</h2>
            <div className="sub">Each angle renders in passes, one zone at a time. Pick the best version of each pass; the next pass builds on your pick. Approve each finished angle to put it on the quote.</div>
          </div>
          <div className="row">
            <span className="tag">Model: {modelLabel}</span>
            <span className="tag">{settings.variants} version{settings.variants > 1 ? 's' : ''} per pass</span>
            <button type="button" className="btn primary" disabled={running.current.size > 0}
              onClick={async () => { for (const a of anglesWithPhotos) await runAll(a.id) }}>RENDER EVERYTHING</button>
          </div>
        </div>
        {demoReason && <div className="banner"><strong>Demo renders.</strong> {demoReason}. These are stamped copies of the photo so you can walk through the flow; add GEMINI_API_KEY (or FAL_KEY) in Netlify for real renders.</div>}
        {noPhoto.length > 0 && <div className="sub"><span className="tag warn">Heads up</span> {noPhoto.length} part{noPhoto.length > 1 ? 's have' : ' has'} no product photo, so the AI works from the name only: {noPhoto.map((p) => p.name).join(', ')}. Add photos in Catalog for accurate renders.</div>}
      </div>

      {anglesWithPhotos.map((a) => {
        const st = angleState(build, a.id, renderParts, running.current)
        if (!st) return null
        const busy = st.passes.some((p) => p.running)
        return (
          <section key={a.id} className="card stack">
            <div className="row spread">
              <div className="row" style={{ gap: 10 }}>
                <h3 className="h2">{ANGLES.findIndex((o) => o.id === a.id) + 1}. {a.label}</h3>
                <select className="input" style={{ width: 'auto', padding: '4px 8px', fontSize: 13 }} value="" disabled={busy}
                  aria-label={`Move this photo to another angle`}
                  onChange={(e) => e.target.value && movePhoto(a.id, e.target.value)}>
                  <option value="">Wrong angle? Move to…</option>
                  {ANGLES.filter((o) => o.id !== a.id).map((o) => <option key={o.id} value={o.id}>{o.label}{build.photos?.[o.id] ? ' (swap)' : ''}</option>)}
                </select>
              </div>
              <div className="row">
                {st.final && (st.approved
                  ? <><span className="tag ok">✓ Approved for quote</span><button type="button" className="btn small ghost" onClick={() => approve(a.id, st.final, false)}>Un-approve</button></>
                  : <button type="button" className="btn small" style={{ borderColor: 'var(--ok)', color: 'var(--ok)' }} onClick={() => approve(a.id, st.final, true)}>✓ Approve for quote</button>)}
                <button type="button" className="btn small" disabled={busy || !!st.final} onClick={() => runAll(a.id)}>Render all passes</button>
              </div>
            </div>
            {st.passes.some((p) => p.pass.id === 'stance') && (
              <div className="row sub">
                {st.photo.tireMark
                  ? <><span className="tag ok">Scale set</span> A tire is marked on this photo, so the stance pass asks for the real height change ({stanceMath({ vehicle: build.vehicle, parts: st.passes.find((p) => p.pass.id === 'stance').parts }).bodyRise} in taller).</>
                  : <><span className="tag">Tip</span> Mark one tire on this photo so the lift renders at its real height.</>}
                <button type="button" className="btn small ghost" onClick={() => setMarking(a.id)}>{st.photo.tireMark ? 'Re-mark tire' : 'Mark a tire'}</button>
              </div>
            )}
            {st.final && <Compare before={st.photo.dataUrl} after={st.final} beforeLabel="Today" afterLabel="Build" onEnlarge={setZoom} />}
            <div className="render-row">
              <div className="stack" style={{ gap: 6 }}>
                <div className="label">Original</div>
                <button type="button" className="variant" onClick={() => setZoom(st.photo.dataUrl)}><img src={st.photo.dataUrl} alt={`${a.label} original`} /></button>
                {st.final && <>
                  <div className="label" style={{ marginTop: 8 }}>Result</div>
                  <button type="button" className={`variant ${st.approved ? 'on' : ''}`} onClick={() => setZoom(st.final)}><img src={st.final} alt={`${a.label} result`} /></button>
                </>}
              </div>
              <div className="passes">
                {st.passes.map((p, i) => (
                  <div key={p.pass.id} className="pass">
                    <div className="row spread">
                      <strong>{i + 1}. {p.pass.label}</strong>
                      {p.running ? <span className="row sub"><span className="spinner" /> Rendering…</span>
                        : p.done ? <span className="tag ok">Done</span>
                        : p.stale ? <span className="tag warn">Out of date</span>
                        : p.interrupted ? <span className="tag warn">Interrupted</span>
                        : p.st?.status === 'error' ? <span className="tag err">Failed</span>
                        : <span className="tag">Waiting</span>}
                    </div>
                    <div className="sub">{p.parts.map((x) => `${x.brand} ${x.name}`).join(' · ')}</div>
                    {p.stale && <div className="sub">The parts, the tire mark or an earlier pick changed since this ran.</div>}
                    {p.st?.error && <div className="error">{p.st.error}</div>}
                    {p.st?.variants?.length > 0 && (
                      <div className="variants">
                        {p.st.variants.map((v, vi) => (
                          <div key={vi} className="stack" style={{ gap: 4 }}>
                            <button type="button" className={`variant ${(p.st.picked ?? 0) === vi ? 'on' : ''}`} onClick={() => setZoom(v.url)} aria-label={`View version ${vi + 1}`}>
                              <img src={v.url} alt="" />
                            </button>
                            <button type="button" className={`btn small ${(p.st.picked ?? 0) === vi ? 'primary' : ''}`} style={{ fontSize: 13 }} onClick={() => pick(a.id, p.pass.id, vi)}>
                              {(p.st.picked ?? 0) === vi ? 'Picked' : `Pick v${vi + 1}`}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="row">
                      <button type="button" className="btn small" disabled={p.blocked || p.running}
                        onClick={() => runPass(a.id, p.pass.id)}>
                        {p.st?.variants?.length ? 'Re-render' : 'Render'}
                      </button>
                      {p.blocked && !p.running && <span className="sub">Finish pass {i} first</span>}
                      {p.st?.prompt && <button type="button" className="btn small ghost" onClick={() => setShowPrompt(p.st.prompt)}>Prompt</button>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )
      })}

      {marking && build.photos?.[marking] && (
        <TireMark photo={build.photos[marking].dataUrl} stockTire={stockTireIn(build.vehicle).inches}
          onSave={(m) => { saveMark(marking, m); setMarking(null) }} onClose={() => setMarking(null)} />
      )}
      {zoom && <div className="lightbox" role="dialog" aria-label="Image preview" onClick={() => setZoom(null)}><img src={zoom} alt="" /></div>}
      {showPrompt && (
        <div className="modal-back" onClick={() => setShowPrompt(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="h2">Prompt sent to the model</div>
            <pre style={{ whiteSpace: 'pre-wrap', fontSize: 13, margin: 0 }}>{showPrompt}</pre>
            <button type="button" className="btn" onClick={() => setShowPrompt(null)}>Close</button>
          </div>
        </div>
      )}
    </div>
  )
}

function currentParts(build, catalog) {
  const byId = new Map(catalog.map((p) => [p.id, p]))
  return build.items.map((it) => ({ ...byId.get(it.partId), qty: it.qty })).filter((p) => p.id)
}
