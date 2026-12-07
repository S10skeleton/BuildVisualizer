import { useState } from 'react'
import { ANGLES } from '../../shared/pipeline'
import { fileToJpeg } from '../lib/image'
import { CameraIcon } from '../ui'

export default function StepPhotos({ build, mutate }) {
  const [busy, setBusy] = useState(null)
  const [err, setErr] = useState('')

  const upload = async (angle, file) => {
    if (!file) return
    setBusy(angle); setErr('')
    try {
      const img = await fileToJpeg(file)
      if (Math.min(img.width, img.height) < 600) setErr('That photo is small; renders will look soft. Use the full-size original if you can.')
      mutate((b) => ({ ...b, photos: { ...b.photos, [angle]: img }, renders: { ...b.renders, [angle]: undefined } }))
    } catch {
      setErr("Couldn't read that file. Use a JPG or PNG (iPhone HEIC photos: export as JPG first).")
    } finally {
      setBusy(null)
    }
  }
  const clear = (angle) => mutate((b) => {
    const photos = { ...b.photos }; delete photos[angle]
    const renders = { ...b.renders }; delete renders[angle]
    return { ...b, photos, renders }
  })

  return (
    <div className="stack">
      <div className="card stack">
        <h2 className="h2">Three photos of the customer's vehicle</h2>
        <div className="sub">The photos set the quality of every render. Outdoors, level ground, whole vehicle in frame, overcast or open shade (no harsh shadows), nothing in front of the wheels. One angle is enough to start; all three make the best printout. Replacing a photo clears that angle's renders.</div>
        {err && <div className="error">{err}</div>}
      </div>
      <div className="grid3">
        {ANGLES.map((a) => {
          const photo = build.photos?.[a.id]
          return (
            <div key={a.id} className="card stack">
              <div className="row spread">
                <strong>{a.label}</strong>
                {photo ? <span className="tag ok">{photo.width}×{photo.height}</span> : <span className="tag">Needed</span>}
              </div>
              <label className="photo-slot" style={{ cursor: 'pointer' }}>
                {photo ? <img src={photo.dataUrl} alt={`${a.label} photo`} /> : (
                  <span className="stack" style={{ alignItems: 'center' }}>
                    <CameraIcon />
                    <span className="sub">{busy === a.id ? 'Loading…' : 'Tap to add or take a photo'}</span>
                  </span>
                )}
                <input type="file" accept="image/*" capture="environment" className="sr-only" style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }}
                  onChange={(e) => { upload(a.id, e.target.files?.[0]); e.target.value = '' }} />
              </label>
              <div className="sub">{a.guide}</div>
              {photo && <button type="button" className="btn small ghost danger" onClick={() => clear(a.id)}>Remove photo</button>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
