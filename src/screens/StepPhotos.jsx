import { useState } from 'react'
import { ANGLES } from '../../shared/pipeline'
import { cloud } from '../lib/db'
import { fileToJpeg } from '../lib/image'
import AngleIcon from '../AngleIcon'

// Built for the phone in the shop lot: tap a slot, the camera opens, the photo saves to the
// build right away. Open the same build on the computer and the photos are already there.
export default function StepPhotos({ build, mutate, saveNow }) {
  const [status, setStatus] = useState({}) // angle -> 'reading' | 'saving' | 'saved' | 'failed'
  const [err, setErr] = useState('')

  const upload = async (angle, file) => {
    if (!file) return
    setErr('')
    setStatus((s) => ({ ...s, [angle]: 'reading' }))
    let img
    try {
      img = await fileToJpeg(file)
    } catch {
      setStatus((s) => ({ ...s, [angle]: undefined }))
      setErr("Couldn't read that photo. Use a JPG or PNG (on an iPhone, set Camera > Formats to Most Compatible, or take it with the button here).")
      return
    }
    if (Math.min(img.width, img.height) < 600) setErr('That photo is small; renders will look soft. Use the full-size original if you can.')
    mutate((b) => ({ ...b, photos: { ...b.photos, [angle]: img }, renders: { ...b.renders, [angle]: undefined } }))
    setStatus((s) => ({ ...s, [angle]: 'saving' }))
    // A failure also shows in the editor's "Not saved" line, and the next change retries it.
    const ok = await saveNow()
    setStatus((s) => ({ ...s, [angle]: ok ? 'saved' : 'failed' }))
  }
  const clear = (angle) => {
    mutate((b) => {
      const photos = { ...b.photos }; delete photos[angle]
      const renders = { ...b.renders }; delete renders[angle]
      return { ...b, photos, renders }
    })
    setStatus((s) => ({ ...s, [angle]: undefined }))
  }

  const have = ANGLES.filter((a) => build.photos?.[a.id]).length

  return (
    <div className="stack">
      <div className="card stack">
        <div className="row spread">
          <h2 className="h2">Three photos of the customer's vehicle</h2>
          <span className={`tag ${have === ANGLES.length ? 'ok' : ''}`}>{have} of {ANGLES.length}</span>
        </div>
        {cloud && <div className="banner">Each photo saves to this build as soon as you take it. Start the build on your phone, then open it on the computer: the photos will be there.</div>}
        <div className="sub">Outdoors, level ground, whole vehicle in frame, overcast or open shade, nothing in front of the wheels. One angle is enough to start; all three make the best printout. Replacing a photo clears that angle's renders.</div>
        {err && <div className="error">{err}</div>}
      </div>
      <div className="grid3">
        {ANGLES.map((a, ai) => {
          const photo = build.photos?.[a.id]
          const st = status[a.id]
          const busy = st === 'reading' || st === 'saving'
          return (
            <div key={a.id} className="card stack">
              <div className="row spread">
                <strong style={{ fontSize: 18 }}>{ai + 1}. {a.label}</strong>
                {busy ? <span className="tag orange"><span className="spinner" style={{ width: 12, height: 12, borderWidth: 2 }} />{st === 'reading' ? 'Processing' : 'Saving'}</span>
                  : st === 'failed' ? <span className="tag err">Not saved yet</span>
                  : photo ? <span className="tag ok">{st === 'saved' ? 'Saved ✓' : `${photo.width}×${photo.height}`}</span>
                  : <span className="tag">Needed</span>}
              </div>
              <label className="photo-slot" style={{ cursor: 'pointer' }}>
                {photo ? <img src={photo.dataUrl} alt={`${a.label} photo`} /> : (
                  <span className="stack" style={{ alignItems: 'center' }}>
                    <AngleIcon angle={a.id} size={180} />
                    <span className="sub">{busy ? 'Saving…' : `Tap to take the ${a.label} photo`}</span>
                  </span>
                )}
                <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={busy}
                  onChange={(e) => { upload(a.id, e.target.files?.[0]); e.target.value = '' }} />
              </label>
              <div className="sub">{a.guide}</div>
              <div className="row photo-actions">
                <label className={`btn${photo ? '' : ' primary'} grow`} aria-disabled={busy}>
                  {photo ? 'Retake' : 'TAKE PHOTO'}
                  <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={busy}
                    onChange={(e) => { upload(a.id, e.target.files?.[0]); e.target.value = '' }} />
                </label>
                <label className="btn grow" aria-disabled={busy}>
                  From library
                  <input type="file" accept="image/*" className="sr-only" disabled={busy}
                    onChange={(e) => { upload(a.id, e.target.files?.[0]); e.target.value = '' }} />
                </label>
                {st === 'failed' && <button type="button" className="btn" onClick={async () => {
                  setStatus((s) => ({ ...s, [a.id]: 'saving' }))
                  const ok = await saveNow()
                  setStatus((s) => ({ ...s, [a.id]: ok ? 'saved' : 'failed' }))
                }}>Save again</button>}
                {photo && <button type="button" className="btn ghost danger" onClick={() => clear(a.id)}>Remove</button>}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
